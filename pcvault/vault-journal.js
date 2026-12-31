'use strict';

// Rollback journal for in-place vault saves. Before any byte of the vault is
// overwritten, the old bytes are flushed to `<vault>-journal`. If the app or the
// machine dies mid-save, the next open puts them back, so a save either happens
// completely or not at all. The journal only ever holds bytes that were already
// in the vault file (ciphertext, wrapped keys, record metadata).
//
//   'CVJL' + u32 LE head length + head JSON + old bytes + SHA-256 of all of it
const fs = require('fs').promises;
const { createHash } = require('crypto');
const MAGIC = 'CVJL';
const DIGEST_BYTES = 32;
const MAX_JOURNAL_BYTES = 128 * 1024 * 1024;
const journalPath = (filePath) => `${filePath}-journal`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest();

async function readFully(handle, length, position) {
  const bytes = Buffer.allocUnsafeSlow(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await handle.read(bytes, offset, length - offset, position + offset);
    if (!bytesRead) return null;
    offset += bytesRead;
  }
  return bytes;
}

async function writeFully(handle, bytes, position) {
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.length - offset, position + offset);
    if (!bytesWritten) throw new Error('vault write made no progress');
    offset += bytesWritten;
  }
}

function encode(size, anchors, segments) {
  const head = Buffer.from(JSON.stringify({ size, anchors,
    segments: segments.map(({ at, bytes }) => ({ at, length: bytes.length })) }));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(head.length);
  const body = Buffer.concat([Buffer.from(MAGIC), length, head, ...segments.map((s) => s.bytes)]);
  return Buffer.concat([body, sha256(body)]);
}

// null means the journal never finished being written, so the vault was not touched.
function decode(bytes) {
  if (bytes.length < 8 + DIGEST_BYTES || bytes.toString('latin1', 0, 4) !== MAGIC) return null;
  const body = bytes.subarray(0, bytes.length - DIGEST_BYTES);
  if (!sha256(body).equals(bytes.subarray(body.length))) return null;
  let at = 8 + body.readUInt32LE(4);
  const { size, anchors, segments } = JSON.parse(body.toString('utf8', 8, at));
  return { size, anchors, segments: segments.map((s) => {
    const old = body.subarray(at, at + s.length);
    at += s.length;
    return { at: s.at, bytes: old };
  }) };
}

// Flush the old bytes to disk. Returns the open handle; the save is committed by
// commitJournal() emptying it, which needs no delete permission or free space.
async function writeJournal(filePath, size, anchors, segments) {
  const handle = await fs.open(journalPath(filePath), 'w');
  try {
    await writeFully(handle, encode(size, anchors, segments), 0);
    await handle.sync();
    return handle;
  } catch (error) {
    await handle.close().catch(() => {});
    await discardJournal(filePath).catch(() => {});
    throw error;
  }
}

async function commitJournal(filePath, handle) {
  await handle.truncate(0);
  await handle.sync();
  await handle.close().catch(() => {});
  // An empty journal is inert, so a briefly locked file is harmless here.
  await fs.unlink(journalPath(filePath)).catch(() => {});
}

async function discardJournal(filePath) {
  try { await fs.unlink(journalPath(filePath)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function restore(handle, { size, segments }) {
  for (const { at, bytes } of segments) await writeFully(handle, bytes, at);
  await handle.truncate(size);
  await handle.sync();
}

// Undo an interrupted save. Anchors are payload samples the save never touches:
// if they do not match, the vault was replaced since (a restored backup, say)
// and the journal must not be applied to it.
async function recover(filePath) {
  let journal;
  try {
    if ((await fs.stat(journalPath(filePath))).size > MAX_JOURNAL_BYTES) return false;
    journal = decode(await fs.readFile(journalPath(filePath)));
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  if (!journal) { await discardJournal(filePath).catch(() => {}); return false; }
  const handle = await fs.open(filePath, 'r+');
  try {
    for (const { at, hex } of journal.anchors) {
      const bytes = await readFully(handle, hex.length / 2, at);
      if (!bytes || bytes.toString('hex') !== hex) return false;
    }
    await restore(handle, journal);
  } finally { await handle.close(); }
  await discardJournal(filePath);
  return true;
}

module.exports = { MAX_JOURNAL_BYTES, writeJournal, commitJournal, discardJournal, restore, recover };
