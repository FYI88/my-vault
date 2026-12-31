import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, readFile, readdir, rm, copyFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serializeVault, parseVault } from '../src/container.mjs';
import { createVaultStore } from '../vault-store.js';

const MiB = 1024 ** 2;
const record = (id, size) => ({ id, kind: 'doc', itemKey: `wrapped-key-of-${id}`, photoLen: size, photo: new Uint8Array(randomBytes(size)) });
const lazy = ({ photo, ...metadata }) => ({ metadata });
const fresh = ({ photo, ...metadata }) => ({ metadata, photo });
const plain = (items) => items.map(({ photo, ...rest }) => ({ ...rest, photo: Buffer.from(photo ?? []).toString('base64') }));

// secret | big | note | big2 | journal — small records sit before and after large ones.
async function fixture(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'vault-in-place-'));
  const file = path.join(dir, 'test.cvault');
  const manifest = { tamperIdx: 10, prefs: {} };
  const items = [record('secret', 300), record('big', 2 * MiB), record('note', 500), record('big2', 2 * MiB), record('journal', 4000)];
  await writeFile(file, serializeVault(manifest, items));
  const store = createVaultStore();
  try { await run({ dir, file, manifest, items, store, token: (await store.open(file)).token }); }
  finally { await rm(dir, { recursive: true, force: true }); }
}

// Watch (and optionally sabotage) every disk operation the store performs.
async function withDisk(hook, run) {
  const { open, rename, unlink } = fs.promises;
  const act = (name, fn) => async (...args) => { const r = await hook(name, args, fn); return r === undefined ? fn(...args) : r; };
  fs.promises.open = async (...args) => {
    const handle = await open.apply(fs.promises, args);
    for (const name of ['write', 'truncate', 'sync']) handle[name] = act(name, handle[name].bind(handle));
    return handle;
  };
  fs.promises.rename = act('rename', rename.bind(fs.promises));
  fs.promises.unlink = act('unlink', unlink.bind(fs.promises));
  try { return await run(); } finally { Object.assign(fs.promises, { open, rename, unlink }); }
}
async function bytesWritten(run) {
  let total = 0;
  await withDisk((name, args) => { if (name === 'write') total += args[2] ?? args[0].length; }, run);
  return total;
}

async function expectVault(file, manifest, items) {
  // The unchanged CVLT v1 parser must agree with the store about every byte.
  const parsed = parseVault(await readFile(file));
  assert.deepEqual(parsed.manifest, manifest);
  assert.deepEqual(plain(parsed.items), plain(items));
  const store = createVaultStore();
  const index = await store.open(file);
  for (const item of items) {
    if (item.photoLen) assert(Buffer.from(await store.read(index.token, item.id, 0)).equals(Buffer.from(item.photo)), item.id);
  }
}

const edits = {
  'cursor only': ({ manifest, items }) => [{ ...manifest, tamperIdx: 13 }, items.map(lazy), items],
  'shorter header': ({ manifest, items }) => [{ ...manifest, tamperIdx: 1 }, items.map(lazy), items],
  append: ({ manifest, items }) => { const n = record('new', 9000); return [manifest, [...items.map(lazy), fresh(n)], [...items, n]]; },
  'replace first': ({ manifest, items }) => { const n = record('new', 900); return [manifest, [...items.slice(1).map(lazy), fresh(n)], [...items.slice(1), n]]; },
  'replace middle and cursor': ({ manifest, items }) => {
    const n = record('new', 90); const kept = items.filter((r) => r.id !== 'note');
    return [{ ...manifest, tamperIdx: 16 }, [...kept.map(lazy), fresh(n)], [...kept, n]];
  },
  'replace last, longer': ({ manifest, items }) => { const n = record('new', 6000); return [manifest, [...items.slice(0, -1).map(lazy), fresh(n)], [...items.slice(0, -1), n]]; },
  'replace last, shorter': ({ manifest, items }) => { const n = record('new', 20); return [manifest, [...items.slice(0, -1).map(lazy), fresh(n)], [...items.slice(0, -1), n]]; },
  'delete middle': ({ manifest, items }) => { const kept = items.filter((r) => r.id !== 'note'); return [manifest, kept.map(lazy), kept]; },
  'delete last': ({ manifest, items }) => [manifest, items.slice(0, -1).map(lazy), items.slice(0, -1)],
};

for (const [name, edit] of Object.entries(edits)) {
  test(`in-place ${name}: tiny write, same vault, removed keys destroyed`, () => fixture(async (f) => {
    const [manifest, parts, items] = edit(f);
    const total = await bytesWritten(() => f.store.save(f.token, manifest, parts));
    assert(total < 64 * 1024, `wrote ${total} bytes`);
    assert.deepEqual(await readdir(f.dir), ['test.cvault']);
    await expectVault(f.file, manifest, items);
    const bytes = await readFile(f.file);
    for (const gone of f.items.filter((r) => !items.some((i) => i.id === r.id))) assert.equal(bytes.includes(gone.itemKey), false);
    // The same session keeps working with its refreshed offsets.
    const more = record('later', 700);
    await f.store.save(f.token, manifest, [...items.map(lazy), fresh(more)]);
    await expectVault(f.file, manifest, [...items, more]);
  }));

  test(`in-place ${name}: a crash at any disk operation leaves the old or the new vault`, () => fixture(async (f) => {
    const [manifest, parts, items] = edit(f);
    const pristine = path.join(f.dir, 'pristine');
    await copyFile(f.file, pristine);
    const outcomes = new Set();
    let finished = false;
    for (let crashAt = 0; !finished; crashAt++) {
      assert(crashAt < 60);
      await copyFile(pristine, f.file);
      const store = createVaultStore();
      const { token } = await store.open(f.file);
      let step = 0;
      let dead = false;
      await withDisk(async (op, args, real) => {
        if (dead) throw new Error('power lost');
        if (step++ < crashAt) return undefined;
        dead = true;
        // Half of the interrupted write still reaches the disk.
        if (op === 'write') {
          const [bytes, offset = 0, length = bytes.length, position] = args;
          if (length > 1) await real(bytes, offset, length >> 1, position);
        }
        throw new Error('power lost');
      }, () => store.save(token, manifest, parts).catch(() => {}));
      finished = !dead;
      await createVaultStore().open(f.file);
      const after = parseVault(await readFile(f.file));
      const isNew = JSON.stringify([after?.manifest, plain(after?.items ?? [])]) === JSON.stringify([manifest, plain(items)]);
      if (!isNew) await expectVault(f.file, f.manifest, f.items);
      outcomes.add(isNew ? 'new' : 'old');
    }
    assert(outcomes.has('new'));
  }));
}

test('a failed in-place save is undone at once and the session can retry', () => fixture(async (f) => {
  const before = await readFile(f.file);
  const [manifest, parts, items] = edits['replace first'](f);
  let writes = 0;
  await withDisk((op) => { if (op === 'write' && ++writes === 3) throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); },
    () => assert.rejects(f.store.save(f.token, manifest, parts), /disk full/));
  assert(before.equals(await readFile(f.file)));
  assert.deepEqual(await readdir(f.dir), ['test.cvault']);
  assert.equal((await f.store.read(f.token, 'secret', 0)).length, 300);
  await f.store.save(f.token, manifest, parts);
  await expectVault(f.file, manifest, items);
}));

test('a large vault edited elsewhere is refused every time, not just once', () => fixture(async (f) => {
  const other = serializeVault({ tamperIdx: 99 }, f.items);
  await writeFile(f.file, other);
  for (let i = 0; i < 2; i++) await assert.rejects(f.store.save(f.token, f.manifest, f.items.map(lazy)), /VAULT_CHANGED/);
  assert(Buffer.from(other).equals(await readFile(f.file)));
}));

test('a leftover journal is never applied to a vault that was replaced', () => fixture(async (f) => {
  const [manifest, parts] = edits['replace first'](f);
  let writes = 0;
  await withDisk((op) => { if (op === 'write' && ++writes >= 3) throw new Error('power lost'); if (writes >= 3) throw new Error('power lost'); },
    () => f.store.save(f.token, manifest, parts).catch(() => {}));
  assert((await readdir(f.dir)).includes('test.cvault-journal'));
  const restored = [record('other', 3 * MiB), record('other2', 2 * MiB)];
  await writeFile(f.file, serializeVault({ tamperIdx: 0 }, restored));
  await expectVault(f.file, { tamperIdx: 0 }, restored);
}));

test('reordering and large deletions fall back to a full rewrite and reclaim space', () => fixture(async (f) => {
  const swapped = [f.items[1], f.items[0], ...f.items.slice(2)];
  await f.store.save(f.token, f.manifest, swapped.map(lazy));
  await expectVault(f.file, f.manifest, swapped);
  const added = record('huge', 6 * MiB);
  const end = record('end', 100);
  await f.store.save(f.token, f.manifest, [...swapped.map(lazy), fresh(added), fresh(end)]);
  const before = (await stat(f.file)).size;
  await f.store.save(f.token, f.manifest, [...swapped, end].map(lazy));
  assert(before - (await stat(f.file)).size > 5 * MiB);
  await expectVault(f.file, f.manifest, [...swapped, end]);
}));

test('header growth settles after one rewrite, and slack stays bounded over many edits', () => fixture(async (f) => {
  const grown = { ...f.manifest, tamperIdx: 1000000 };
  await f.store.save(f.token, grown, f.items.map(lazy));
  assert(await bytesWritten(() => f.store.save(f.token, { ...grown, prefs: { galleryStyle: 'phantom-v2' } }, f.items.map(lazy))) < 64 * 1024);
  let items = f.items;
  for (let i = 0; i < 150; i++) {
    // Always remove the oldest small record, leaving holes between large ones.
    const small = items.find((r) => r.photoLen < MiB);
    const next = record(`edit-${i}`, 1000 + i * 40);
    items = [...items.filter((r) => r !== small), next];
    await f.store.save(f.token, grown, [...items.slice(0, -1).map(lazy), fresh(next)]);
  }
  await expectVault(f.file, grown, items);
  const ideal = serializeVault(grown, items).length;
  assert((await stat(f.file)).size < ideal * 1.2);
}));

test('backups wait for a running save', () => fixture(async (f) => {
  const [manifest, parts, items] = edits['replace first'](f);
  const copy = path.join(f.dir, 'backup.cvault');
  await Promise.all([f.store.save(f.token, manifest, parts), f.store.exclusive(() => copyFile(f.file, copy))]);
  await expectVault(copy, manifest, items);
}));

test('the store reports work in progress until it has settled', () => fixture(async (f) => {
  assert.equal(f.store.busy, false);
  const save = f.store.save(f.token, { ...f.manifest, tamperIdx: 11 }, f.items.map(lazy));
  assert.equal(f.store.busy, true);
  await f.store.exclusive(() => {});
  await save;
  assert.equal(f.store.busy, false);
}));

// Issue #28: a real process, really killed, at an arbitrary moment.
const SAVER = `
  const { createVaultStore } = require(process.argv[1]);
  (async () => {
    const store = createVaultStore();
    const index = await store.open(process.argv[2]);
    let items = index.items;
    for (let i = 1; ; i++) {
      const size = 1024 * 1024 + i;
      const metadata = { id: 'n' + i, kind: 'doc', photoLen: size };
      items = [...items.filter((r) => !/^n[0-9]/.test(r.id)), metadata];
      await store.save(index.token, { tamperIdx: i }, items.map((r) => r === metadata
        ? { metadata, photo: new Uint8Array(size).fill(i) } : { metadata: r }));
      process.stdout.write(i + '\\n');
    }
  })();`;
test('killing the process mid-save never loses a confirmed save', { timeout: 60000 }, () => fixture(async (f) => {
  const script = fileURLToPath(new URL('../vault-store.js', import.meta.url));
  for (let round = 0; round < 8; round++) {
    await writeFile(f.file, serializeVault(f.manifest, f.items));
    const child = spawn(process.execPath, ['-e', SAVER, script, f.file], { stdio: ['ignore', 'pipe', 'inherit'] });
    let output = '';
    const closed = new Promise((resolve) => child.once('close', resolve));
    await new Promise((resolve) => child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.split('\n').length > 2) resolve();
    }));
    await new Promise((resolve) => setTimeout(resolve, round * 3));
    child.kill('SIGKILL');
    await closed;
    const confirmed = Number(output.trim().split('\n').at(-1));
    const store = createVaultStore();
    const index = await store.open(f.file);
    const saved = index.manifest.tamperIdx;
    assert(saved === confirmed || saved === confirmed + 1, `confirmed ${confirmed}, found ${saved}`);
    const last = parseVault(await readFile(f.file)).items.at(-1);
    assert.equal(last.id, 'n' + saved);
    assert(last.photo.every((byte) => byte === saved % 256));
    for (const item of f.items) assert(Buffer.from(await store.read(index.token, item.id, 0)).equals(Buffer.from(item.photo)));
  }
}));
