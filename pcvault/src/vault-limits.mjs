export const MAX_VAULT_BYTES = Math.floor(1.9 * 1024 ** 3);
export const WARN_VAULT_BYTES = Math.floor(1.7 * 1024 ** 3);
// The limits above are for bridges that read the vault as one buffer. Indexed
// sessions never do, so their ceiling is only what a full rewrite can reasonably copy.
export const INDEXED_MAX_VAULT_BYTES = 20 * 1024 ** 3;
export const INDEXED_WARN_VAULT_BYTES = 18 * 1024 ** 3;
export const READ_FILE_LIMIT = 2 ** 31 - 1;
const encoder = new TextEncoder();
// Imports at least this big show the space they need first.
export const LARGE_IMPORT_BYTES = 256 * 1024 ** 2;
const SAVE_MARGIN_BYTES = 16 * 1024 ** 2; // undo file, metadata and encryption overhead

// New files are normally appended. A save that has to rewrite the vault also needs
// room for a second copy, so `peak` is the most an import can use while it runs.
export function importSpace(currentBytes, addBytes, freeBytes) {
  const needed = addBytes + SAVE_MARGIN_BYTES;
  const peak = currentBytes + needed;
  const fits = freeBytes >= needed;
  return { needed, peak, fits, tight: freeBytes < peak, ask: !fits || addBytes >= LARGE_IMPORT_BYTES };
}

export function recordByteLength({ photo, ...metadata }) {
  return 4 + encoder.encode(JSON.stringify(metadata)).length + (photo?.length ?? metadata.photoLen ?? 0);
}

// Count the serialized size without allocating a second vault-sized buffer.
export function vaultByteLength(manifest, items) {
  let size = 12 + encoder.encode(JSON.stringify(manifest)).length;
  for (const record of items) size += recordByteLength(record);
  return size;
}

// Preflight is conservative; the encrypted record is checked exactly afterward.
export function importFits(currentBytes, fileBytes, name = '', maxBytes = MAX_VAULT_BYTES) {
  return Number.isSafeInteger(fileBytes) && fileBytes >= 0 &&
    currentBytes + fileBytes + encoder.encode(name).length * 4 + 4096 <= maxBytes;
}
