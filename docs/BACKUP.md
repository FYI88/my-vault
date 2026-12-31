# Backing up your vault

Your vault is one encrypted file, ending in `.cvault`. If that file is lost, everything in it is lost. Keep at least one copy somewhere else.

## Make a backup

1. Open **Settings** and click **back up a copy…**.
2. Choose where to save it. The app writes an encrypted copy of the `.cvault` file.

## What opens a copy

- Your **passphrase** or your **12 recovery words** open a copy.
- The recovery words alone restore nothing. They need the vault file itself.
- Changing your passphrase or recovery words does not update older backup copies. Those still open with the old passphrase or words.

## Test a backup

1. Open **Settings**, find **check a backup** and choose your copy.
2. Enter the passphrase or 12 recovery words that belong to that copy.
3. Wait for the result. Every item is read, so a large backup takes a while, and the check stops if the vault auto-locks.

The check only reads. It does not change the backup or the vault you have open.

## If Vault says a save never finished

A file named `<vault>.tmp-…` is a copy from a save that was interrupted. It may hold items your vault is missing. Keep it until you have checked that everything is in your vault.

## Keep the journal file with the vault

A file named `<vault>-journal` can sit beside your vault. If a save was interrupted, that file repairs the vault the next time it opens.

- Keep the `-journal` file together with the vault.
- Before you copy the vault by hand, open it once in the app so any interrupted save is repaired first.

## Keep one copy on another device

Store at least one backup on a different device, such as a USB drive or another computer. A copy on the same disk does not protect you if that disk fails.
