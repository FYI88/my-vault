// Manual benchmark, NOT part of npm test: times everyday saves on a synthetic
// vault and counts the bytes each one writes. No real vault is ever touched.
//   node test/bench-store.mjs [MiB=1700] [path to another vault-store.js]
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';

const mib = Number(process.argv[2] || 1700);
if (!Number.isInteger(mib) || mib < 16 || mib > 8000) throw new Error('Choose 16–8000 MiB');
const { createVaultStore } = createRequire(import.meta.url)(path.resolve(process.argv[3] || 'vault-store.js'));
const dir = await mkdtemp(path.join(tmpdir(), 'vault-bench-'));
const file = path.join(dir, 'bench.cvault');
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const meta = (id, kind, photoLen) => ({ id, kind, createdAt: 1, nameIv: 'n'.repeat(16), name: 'x'.repeat(64),
  iv: 'i'.repeat(16), itemKey: 'k'.repeat(64), photoIv: 'p'.repeat(16), photoLen });

let written = 0;
const realOpen = fs.promises.open;
fs.promises.open = async (...args) => {
  const handle = await realOpen.apply(fs.promises, args);
  const write = handle.write.bind(handle);
  handle.write = async (...values) => { const r = await write(...values); written += r.bytesWritten; return r; };
  return handle;
};

try {
  const manifest = { v: 1, tamperIdx: 10, prefs: { galleryStyle: 'phantom' } };
  const out = await open(file, 'wx');
  const header = Buffer.from(JSON.stringify(manifest));
  await out.write(Buffer.concat([Buffer.from('CVLT'), u32(1), u32(header.length), header]));
  const add = async (record, payload) => {
    const json = Buffer.from(JSON.stringify(record));
    await out.write(Buffer.concat([u32(json.length), json]));
    await out.write(payload);
  };
  await add(meta('secret-old', 'secret', 300), randomBytes(300));
  const payload = randomBytes(4 * 1024 ** 2);
  for (let i = 0; i < mib / 4; i++) await add(meta(`file-${i}`, 'photo', payload.length), payload);
  await out.sync();
  await out.close();

  const store = createVaultStore();
  const index = await store.open(file);
  let items = index.items;
  const save = (extra = []) => store.save(index.token, manifest, [...items.map((metadata) => ({ metadata })), ...extra]);
  const append = async (record) => { await save([{ metadata: record, photo: randomBytes(record.photoLen) }]); items = [...items, record]; };
  const steps = {
    'unlock cursor': async () => { manifest.tamperIdx += 3; await save(); },
    'edit old secret': async () => { items = items.filter((r) => r.id !== 'secret-old'); await append(meta('secret-new', 'secret', 320)); },
    'journal entry': async () => append(meta('journal-1', 'journal', 20000)),
    'journal re-save': async () => { items = items.filter((r) => r.id !== 'journal-1'); await append(meta('journal-2', 'journal', 20100)); },
    'add 4 MiB photo': async () => append(meta('photo-new', 'photo', 4 * 1024 ** 2)),
  };
  // One untimed save first, so both versions are measured in their steady state.
  await save();
  const rows = {};
  for (const [name, step] of Object.entries(steps)) {
    written = 0;
    const start = performance.now();
    await step();
    rows[name] = { ms: Math.round((performance.now() - start) * 10) / 10, 'KiB written': Math.round(written / 1024) };
  }
  console.table(rows);
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
