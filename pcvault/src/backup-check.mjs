// Proves a backup opens: its own key has to decrypt every item in it. Reads only.

// A passphrase can be any text, so twelve words are tried as recovery words too.
export async function openBackupKey(manifest, typed, { unlockWithPass, unlockWithSeed }) {
  const raw = await unlockWithPass(manifest, typed);
  if (raw) return raw;
  const words = typed.trim().toLowerCase().split(/\s+/);
  return words.length === 12 ? unlockWithSeed(manifest, words.join(' ')) : null;
}

// Returns { total, failed }, or null when the check was stopped.
export async function checkBackupItems(items, verify, valid = () => true, progress = () => {}) {
  let failed = 0;
  for (let i = 0; i < items.length; i++) {
    if (!valid()) return null;
    progress(i, items.length);
    try {
      if ((await verify(items[i])).tampered) failed++;
    } catch {
      if (!valid()) return null;
      failed++; // unreadable is as bad as damaged when this copy is all that is left
    }
  }
  return valid() ? { total: items.length, failed } : null;
}

export function describeBackup({ total, failed }) {
  if (!total) return 'this backup opens, but it is empty.';
  if (!failed) return `this backup opens. ${total === 1 ? 'its one item was' : `all ${total} items were`} read and checked.`;
  return `this backup opens, but ${failed} of ${total} item${total === 1 ? '' : 's'} couldn't be read. make a new backup.`;
}
