'use strict';

// Read-only questions about the files around a vault. Nothing here writes.
const fs = require('fs').promises;
const path = require('path');

// Bytes this user can still write on the drive that holds the vault.
async function freeSpace(filePath) {
  const dir = path.dirname(path.resolve(filePath));
  const { bavail, bsize } = await fs.statfs(dir);
  return { free: bavail * bsize, drive: path.parse(dir).root };
}

// A full save writes `<vault>.tmp-<id>` and then renames it over the vault. One
// that is still there was left by a save that never finished, and it can hold
// items the vault does not.
async function findLeftovers(filePath) {
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}.tmp-`.toLowerCase();
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.toLowerCase().startsWith(prefix)) continue;
    try {
      const { size, mtimeMs } = await fs.stat(path.join(dir, entry.name));
      if (size) found.push({ name: entry.name, size, modified: mtimeMs });
    } catch { /* it went away while we looked */ }
  }
  return found.sort((a, b) => b.modified - a.modified);
}

// Same file on disk, however the two paths are spelled.
async function isSameFile(a, b) {
  if (!a || !b) return false;
  try {
    const [x, y] = await Promise.all([a, b].map((p) => fs.stat(p, { bigint: true })));
    return x.dev === y.dev && x.ino === y.ino;
  } catch { return false; }
}

// Opening a file with a pending journal repairs it, which a check must not do.
async function hasPendingJournal(filePath) {
  try { return (await fs.stat(`${filePath}-journal`)).size > 0; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

module.exports = { freeSpace, findLeftovers, isSameFile, hasPendingJournal };
