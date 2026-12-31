import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, readFile, readdir, rm, mkdir, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { freeSpace, findLeftovers, isSameFile, hasPendingJournal } from '../vault-safety.js';
import { createVaultStore } from '../vault-store.js';
import { serializeVault } from '../src/container.mjs';
import { openBackupKey, checkBackupItems, describeBackup } from '../src/backup-check.mjs';
import { readRecordBytes } from '../src/record-access.mjs';
import { LARGE_IMPORT_BYTES, importSpace } from '../src/vault-limits.mjs';
import {
  createVault, unlockWithPass, unlockWithSeed, bip39Generate, vaultImportAESKey, wrapItemKey, encText, encBytes, tamperSample,
} from '../src/vault-crypto.mjs';

const GB = 1024 ** 3;
async function folder(run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'vault-safety-'));
  try { await run(dir, path.join(dir, 'my.cvault')); }
  finally { await rm(dir, { recursive: true, force: true }); }
}

test('free space is reported for the drive that holds the vault', () => folder(async (dir, file) => {
  const { free, drive } = await freeSpace(file);
  assert(Number.isSafeInteger(free) && free > 0);
  assert.equal(drive, path.parse(path.resolve(dir)).root);
}));

test('leftover saves of this vault are found, newest first, and nothing else is', () => folder(async (dir, file) => {
  for (const name of ['my.cvault', 'my.cvault-journal', 'other.cvault.tmp-1', 'my.cvault.tmp-old', 'my.cvault.tmp-new']) {
    await writeFile(path.join(dir, name), 'x');
  }
  await writeFile(path.join(dir, 'my.cvault.tmp-empty'), '');
  await mkdir(path.join(dir, 'my.cvault.tmp-folder'));
  await utimes(path.join(dir, 'my.cvault.tmp-old'), 1000, 1000);
  assert.deepEqual((await findLeftovers(file)).map((f) => f.name), ['my.cvault.tmp-new', 'my.cvault.tmp-old']);
}));

test('the open vault is recognised however its path is written', () => folder(async (dir, file) => {
  await writeFile(file, 'x');
  await writeFile(path.join(dir, 'copy.cvault'), 'x');
  assert.equal(await isSameFile(file, `${dir}${path.sep}.${path.sep}my.cvault`), true);
  assert.equal(await isSameFile(file, path.join(dir, 'copy.cvault')), false);
  assert.equal(await isSameFile(file, null), false);
}));

test('only a journal with something in it counts as pending', () => folder(async (dir, file) => {
  assert.equal(await hasPendingJournal(file), false);
  await writeFile(`${file}-journal`, '');
  assert.equal(await hasPendingJournal(file), false);
  await writeFile(`${file}-journal`, 'x');
  assert.equal(await hasPendingJournal(file), true);
}));

test('import space blocks what cannot fit and asks before a large import', () => {
  const small = importSpace(10 * GB, 1024, 1 * GB);
  assert.deepEqual([small.fits, small.ask], [true, false], 'a small import never nags');
  const large = importSpace(1 * GB, LARGE_IMPORT_BYTES, 50 * GB);
  assert.deepEqual([large.fits, large.ask, large.tight], [true, true, false]);
  assert(large.peak > 1 * GB + LARGE_IMPORT_BYTES);
  const tight = importSpace(10 * GB, LARGE_IMPORT_BYTES, 2 * GB);
  assert.deepEqual([tight.fits, tight.ask, tight.tight], [true, true, true]);
  const full = importSpace(1 * GB, 2 * GB, 1 * GB);
  assert.deepEqual([full.fits, full.ask], [false, true]);
});

// A real disposable backup, checked the way the app does it.
async function backup(file) {
  const phrase = await bip39Generate();
  const { manifest, dekRaw } = await createVault('Disposable-test-pass-91!', phrase);
  const dek = await vaultImportAESKey(dekRaw);
  const items = [];
  for (const id of ['a', 'b', 'c']) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const key = await vaultImportAESKey(raw);
    const wrap = await wrapItemKey(dek, raw);
    const name = await encText(key, `${id}.txt`);
    const enc = await encBytes(key, new Uint8Array(500).fill(7));
    items.push({ id, kind: 'doc', createdAt: 0, size: 500, nameIv: name.iv, name: name.data,
      iv: wrap.iv, itemKey: wrap.key, photoIv: enc.iv, photoLen: enc.data.length, photo: enc.data });
  }
  await writeFile(file, serializeVault(manifest, items));
  return phrase;
}
async function check(file, typed) {
  const store = createVaultStore();
  const opened = await store.open(file);
  const raw = await openBackupKey(opened.manifest, typed, { unlockWithPass, unlockWithSeed });
  if (!raw) return null;
  const dek = await vaultImportAESKey(raw);
  return checkBackupItems(opened.items, async (rec) => {
    const photo = await readRecordBytes(rec, (offset, length) => store.read(opened.token, rec.id, offset, length));
    return tamperSample({ tamperIdx: 0 }, dek, [{ ...rec, photo }]);
  });
}

test('a good backup opens with its passphrase or its words, and is not modified', () => folder(async (dir, file) => {
  const phrase = await backup(file);
  const before = await readFile(file);
  assert.deepEqual(await check(file, 'Disposable-test-pass-91!'), { total: 3, failed: 0 });
  assert.deepEqual(await check(file, `  ${phrase.toUpperCase()} `), { total: 3, failed: 0 });
  assert.equal(await check(file, 'wrong passphrase'), null);
  assert.deepEqual(await readFile(file), before);
  assert.deepEqual(await readdir(dir), ['my.cvault']);
}));

test('one damaged byte is found, and a cut-off backup is refused', () => folder(async (dir, file) => {
  await backup(file);
  const bytes = await readFile(file);
  bytes[bytes.length - 20] ^= 1;
  await writeFile(file, bytes);
  assert.deepEqual(await check(file, 'Disposable-test-pass-91!'), { total: 3, failed: 1 });
  await writeFile(file, bytes.subarray(0, bytes.length - 20));
  await assert.rejects(check(file, 'Disposable-test-pass-91!'), /VAULT_INVALID/);
}));

test('a stopped check reports nothing, and an unreadable item is never called fine', async () => {
  let on = true;
  assert.equal(await checkBackupItems([{}, {}], async () => { on = false; return { tampered: false }; }, () => on), null);
  assert.deepEqual(await checkBackupItems([{}, {}], async () => { throw new Error('drive removed'); }), { total: 2, failed: 2 });
  assert.match(describeBackup({ total: 2, failed: 0 }), /all 2 items/);
  assert.match(describeBackup({ total: 2, failed: 1 }), /1 of 2 items couldn't be read/);
  assert.match(describeBackup({ total: 0, failed: 0 }), /empty/);
});
