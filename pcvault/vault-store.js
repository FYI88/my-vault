'use strict';

// CVLT v1 stays unchanged. Only metadata enters memory at open; payloads are
// read in bounded chunks. Everyday saves touch only the bytes that changed
// (see planInPlace); the rest stream unchanged ciphertext into a new file.
const fs = require('fs').promises;
const { randomUUID } = require('crypto');
const journal = require('./vault-journal');
const CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_RECORDS = 100000;
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const MAX_INDEX_BYTES = 128 * 1024 * 1024;
// Below this a full atomic rewrite is already instant, so keep it that simple.
const IN_PLACE_MIN_BYTES = 1024 * 1024;
const HEADER_SLACK_BYTES = 1024;            // room for the header to grow in place
const MAX_ROOM_BYTES = 4 * 1024 * 1024;     // largest hole one record's JSON may absorb
const MAX_SLACK_BYTES = 16 * 1024 * 1024;   // past this in total, rewrite and reclaim it
const MAX_TAIL_BYTES = 8 * 1024 * 1024;     // largest replaced tail worth journaling
const ANCHORS = 16;
const ANCHOR_BYTES = 64;
const invalid = () => new Error('VAULT_INVALID: invalid or truncated vault');
const changed = () => new Error('VAULT_CHANGED: vault changed on disk; reopen it before continuing');
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const fingerprint = (s) => [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join(':');
const u32 = (value) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); return b; };

async function readExactly(handle, length, position) {
  // A returned chunk must own its backing store. Small pooled Buffers would
  // otherwise transfer unrelated pool bytes along with the requested record.
  const bytes = Buffer.allocUnsafeSlow(length);
  let offset = 0;
  while (offset < length) {
    const result = await handle.read(bytes, offset, length - offset, position + offset);
    if (!result.bytesRead) throw invalid();
    offset += result.bytesRead;
  }
  return bytes;
}

async function writeAll(handle, bytes, position) {
  let offset = 0;
  while (offset < bytes.length) {
    const result = await handle.write(bytes, offset, bytes.length - offset, position + offset);
    if (!result.bytesWritten) throw new Error('vault write made no progress');
    offset += result.bytesWritten;
  }
  return position + offset;
}

function jsonBytes(value) {
  const bytes = Buffer.from(JSON.stringify(value));
  if (!bytes.length || bytes.length > MAX_JSON_BYTES) throw invalid();
  return bytes;
}

// JSON ignores trailing whitespace, so every CVLT v1 reader accepts padding.
const padded = (json, length) => Buffer.concat([json, Buffer.alloc(length - json.length, 0x20)]);

function recordLength(record) {
  const length = record.photoLen === undefined ? 0 : record.photoLen;
  if (!isObject(record) || typeof record.id !== 'string' || !record.id ||
      !Number.isSafeInteger(length) || length < 0) throw invalid();
  return length;
}

async function checkFile(entry, handle) {
  const opened = await handle.stat({ bigint: true });
  const current = await fs.stat(entry.path, { bigint: true });
  if (fingerprint(opened) !== entry.fingerprint || fingerprint(current) !== entry.fingerprint) throw changed();
}

async function indexFile(filePath) {
  await journal.recover(filePath);
  const handle = await fs.open(filePath, 'r');
  try {
    const stat = await handle.stat({ bigint: true });
    const size = Number(stat.size);
    if (!Number.isSafeInteger(size) || size < 12 || !stat.isFile()) throw invalid();
    const prefix = await readExactly(handle, 12, 0);
    if (prefix.toString('ascii', 0, 4) !== 'CVLT' || prefix.readUInt32LE(4) !== 1) throw invalid();
    const headerLength = prefix.readUInt32LE(8);
    if (headerLength > MAX_JSON_BYTES || headerLength > size - 12) throw invalid();
    const manifest = JSON.parse((await readExactly(handle, headerLength, 12)).toString('utf8'));
    if (!isObject(manifest)) throw invalid();
    let offset = 12 + headerLength;
    let indexBytes = headerLength;
    const records = new Map();
    while (offset < size) {
      if (size - offset < 4 || records.size >= MAX_RECORDS) throw invalid();
      const length = (await readExactly(handle, 4, offset)).readUInt32LE();
      offset += 4;
      indexBytes += length;
      if (length > MAX_JSON_BYTES || indexBytes > MAX_INDEX_BYTES || length > size - offset) throw invalid();
      const metadata = JSON.parse((await readExactly(handle, length, offset)).toString('utf8'));
      // Payload bytes belong after the JSON, never inside attacker-controlled JSON.
      if (!isObject(metadata) || Object.hasOwn(metadata, 'photo')) throw invalid();
      const payloadLength = recordLength(metadata);
      offset += length;
      if (payloadLength > size - offset || records.has(metadata.id)) throw invalid();
      records.set(metadata.id, { metadata, start: offset - length - 4, offset, length: payloadLength });
      offset += payloadLength;
    }
    const entry = { path: filePath, manifest, headerLength, records, size, fingerprint: fingerprint(stat) };
    await checkFile(entry, handle);
    return entry;
  } catch (error) {
    if (error instanceof SyntaxError) throw invalid();
    throw error;
  } finally { await handle.close(); }
}

// Work out how to save without moving any payload that stays. Kept records must
// still be in file order with new ones after them. The space of a removed record
// is overwritten with the next kept record's padded JSON, which also destroys the
// removed record's wrapped key. null means "do a full rewrite instead".
function planInPlace(entry, header, next, indexBytes) {
  if (entry.size < IN_PLACE_MIN_BYTES || header.length > entry.headerLength) return null;
  const records = [...next.values()];
  const firstNew = records.findIndex((r) => r.photo !== undefined);
  const kept = firstNew < 0 ? records : records.slice(0, firstNew);
  const added = firstNew < 0 ? [] : records.slice(firstNew);
  if (added.some((r) => r.photo === undefined)) return null;
  const samples = kept.filter((r) => r.length >= ANCHOR_BYTES);
  if (!samples.length) return null;

  const writes = [];
  let end = 12 + entry.headerLength;
  let slack = entry.headerLength - header.length;
  for (const record of kept) {
    const { previous } = record;
    const room = previous.offset - end - 4;
    if (previous.start < end || record.json.length > room || room > MAX_ROOM_BYTES) return null;
    slack += room - record.json.length;
    if (previous.start !== end || JSON.stringify(previous.metadata) !== record.json.toString()) {
      writes.push({ at: end, bytes: Buffer.concat([u32(room), padded(record.json, room)]) });
    }
    record.start = end;
    record.offset = previous.offset;
    end = record.offset + record.length;
  }
  if (slack > Math.min(MAX_SLACK_BYTES, entry.size / 8) || indexBytes + slack > MAX_INDEX_BYTES) return null;

  const tailAt = end;
  for (const record of added) {
    record.start = end;
    record.offset = end + 4 + record.json.length;
    end = record.offset + record.length;
  }
  if (entry.size - tailAt > MAX_TAIL_BYTES && (writes.length || added.length)) return null;
  const step = Math.max(1, Math.ceil(samples.length / ANCHORS));
  const anchors = samples.filter((_, i) => (samples.length - 1 - i) % step === 0)
    .map((r) => r.offset + r.length - ANCHOR_BYTES);
  return { header: padded(header, entry.headerLength), writes, added, anchors, tailAt, size: end };
}

// Returns false, with nothing written, when only a full rewrite is safe.
async function saveInPlace(entry, { header, writes, added, anchors, tailAt, size }) {
  const handle = await fs.open(entry.path, 'r+');
  let log = null;
  let undo = null;
  let failure = null;
  let settled = false; // the file is known to match either the new or the old state
  try {
    await checkFile(entry, handle);
    if (!(await readExactly(handle, header.length, 12)).equals(header)) writes.unshift({ at: 12, bytes: header });
    const tail = entry.size - tailAt;
    if (!writes.length && !added.length) {
      // Removing the last records is one atomic truncation; nothing to journal.
      if (tail) { await handle.truncate(tailAt); await handle.sync(); }
    } else {
      if (tail > MAX_TAIL_BYTES) return false;
      const segments = [];
      for (const { at, bytes } of writes) segments.push({ at, bytes: await readExactly(handle, bytes.length, at) });
      if (tail) segments.push({ at: tailAt, bytes: await readExactly(handle, tail, tailAt) });
      const samples = [];
      for (const at of anchors) samples.push({ at, hex: (await readExactly(handle, ANCHOR_BYTES, at)).toString('hex') });
      log = await journal.writeJournal(entry.path, entry.size, samples, segments);
      undo = { size: entry.size, segments };
      for (const { at, bytes } of writes) await writeAll(handle, bytes, at);
      for (const { start, json, photo } of added) {
        const at = await writeAll(handle, Buffer.concat([u32(json.length), json]), start);
        await writeAll(handle, Buffer.from(photo.buffer, photo.byteOffset, photo.byteLength), at);
      }
      if (size < entry.size) await handle.truncate(size);
      await handle.sync();
      await journal.commitJournal(entry.path, log);
    }
    settled = true;
  } catch (error) {
    failure = error;
    // If undoing fails too, the journal stays behind for the next open, and the
    // changed fingerprint blocks this session from using the file until then.
    if (undo) {
      try {
        await journal.restore(handle, undo);
        await journal.commitJournal(entry.path, log);
        settled = true;
      } catch { await log.close().catch(() => {}); }
    }
  } finally { await handle.close().catch(() => {}); }
  // Never adopt a fingerprint we did not produce: it may be someone else's edit.
  if (settled) entry.fingerprint = fingerprint(await fs.stat(entry.path, { bigint: true }));
  if (failure) throw failure;
  return true;
}

function createVaultStore() {
  let active = null;
  let tail = Promise.resolve();
  let pending = 0;
  const enqueue = (operation) => {
    pending++;
    const result = tail.then(operation).finally(() => { pending--; });
    tail = result.catch(() => {});
    return result;
  };
  function session(token) {
    if (!active || token !== active.token) throw new Error('invalid vault session');
    return active;
  }
  const describe = (entry) => ({ token: entry.token, manifest: entry.manifest,
    items: [...entry.records.values()].map((r) => r.metadata), byteLength: entry.size });

  return {
    open: (filePath) => enqueue(async () => {
      active = null;
      const entry = await indexFile(filePath);
      entry.token = randomUUID();
      active = entry;
      return describe(entry);
    }),
    path: (token) => session(token).path,
    // Run between saves: an in-place save must never be copied half-written.
    exclusive: (operation) => enqueue(operation),
    get busy() { return pending > 0; },
    read: (token, id, offset, length = CHUNK_BYTES) => enqueue(async () => {
      const entry = session(token);
      const record = entry.records.get(id);
      if (!record) throw new Error('unknown vault record');
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > record.length ||
          !Number.isSafeInteger(length) || length < 1 || length > CHUNK_BYTES) throw new Error('invalid payload range');
      const handle = await fs.open(entry.path, 'r');
      try {
        await checkFile(entry, handle);
        const bytes = await readExactly(handle, Math.min(length, record.length - offset), record.offset + offset);
        await checkFile(entry, handle);
        return bytes;
      } finally { await handle.close(); }
    }),
    save: (token, manifest, parts) => enqueue(async () => {
      const entry = session(token);
      if (!isObject(manifest) || !Array.isArray(parts) || parts.length > MAX_RECORDS) throw invalid();
      const header = jsonBytes(manifest);
      const next = new Map();
      let indexBytes = header.length;
      for (const part of parts) {
        if (!isObject(part) || !isObject(part.metadata)) throw invalid();
        const { metadata, photo } = part;
        if (Object.hasOwn(metadata, 'photo') || next.has(metadata.id)) throw invalid();
        const length = recordLength(metadata);
        const json = jsonBytes(metadata);
        indexBytes += json.length;
        if (indexBytes > MAX_INDEX_BYTES) throw invalid();
        const previous = entry.records.get(metadata.id);
        if (photo !== undefined) {
          if (!ArrayBuffer.isView(photo) || photo.BYTES_PER_ELEMENT !== 1 || photo.byteLength !== length) throw invalid();
        } else if (!previous || previous.length !== length) throw new Error('unknown or changed vault record');
        next.set(metadata.id, { metadata, json, photo, previous, length });
      }
      const commit = (byteLength, headerLength) => {
        entry.manifest = manifest;
        entry.size = byteLength;
        entry.headerLength = headerLength;
        entry.records = new Map([...next].map(([id, { metadata, start, offset, length }]) => [id, { metadata, start, offset, length }]));
        return { byteLength };
      };
      const plan = planInPlace(entry, header, next, indexBytes);
      if (plan && await saveInPlace(entry, plan)) return commit(plan.size, entry.headerLength);

      let total = 12 + header.length;
      for (const record of next.values()) total += 4 + record.json.length + record.length;
      const fileHeader = total < IN_PLACE_MIN_BYTES ? header
        : padded(header, Math.min(MAX_JSON_BYTES, header.length + HEADER_SLACK_BYTES));
      const tmp = `${entry.path}.tmp-${randomUUID()}`;
      const source = await fs.open(entry.path, 'r');
      let destination;
      let created = false;
      try {
        await checkFile(entry, source);
        destination = await fs.open(tmp, 'wx');
        created = true;
        // Reuse one buffer for the entire copy instead of creating/collecting
        // hundreds of multi-MB allocations on every manifest/content save.
        const copyBuffer = Buffer.allocUnsafe(CHUNK_BYTES);
        let position = await writeAll(destination, Buffer.concat([Buffer.from('CVLT'), u32(1), u32(fileHeader.length), fileHeader]), 0);
        for (const record of next.values()) {
          record.start = position;
          position = await writeAll(destination, u32(record.json.length), position);
          position = await writeAll(destination, record.json, position);
          record.offset = position;
          if (record.photo !== undefined) {
            const bytes = Buffer.from(record.photo.buffer, record.photo.byteOffset, record.photo.byteLength);
            position = await writeAll(destination, bytes, position);
          } else {
            for (let at = 0; at < record.length; at += CHUNK_BYTES) {
              const length = Math.min(CHUNK_BYTES, record.length - at);
              let read = 0;
              while (read < length) {
                const result = await source.read(copyBuffer, read, length - read, record.previous.offset + at + read);
                if (!result.bytesRead) throw invalid();
                read += result.bytesRead;
              }
              position = await writeAll(destination, copyBuffer.subarray(0, length), position);
            }
          }
        }
        await destination.sync();
        await checkFile(entry, source);
        await destination.close(); destination = null;
        await source.close();
        // Detect replacement of the path before committing our new snapshot.
        if (fingerprint(await fs.stat(entry.path, { bigint: true })) !== entry.fingerprint) throw changed();
        // A leftover journal describes the file being replaced, never the new one.
        await journal.discardJournal(entry.path);
        await fs.rename(tmp, entry.path);
        entry.fingerprint = fingerprint(await fs.stat(entry.path, { bigint: true }));
        return commit(position, fileHeader.length);
      } catch (error) {
        if (destination) await destination.close().catch(() => {});
        await source.close().catch(() => {});
        if (created) await fs.unlink(tmp).catch(() => {});
        throw error;
      }
    }),
  };
}

module.exports = { createVaultStore, CHUNK_BYTES };
