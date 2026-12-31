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

1. Start the app and choose **Open a vault file**.
2. Pick your backup copy and unlock it.
3. Open your original vault the same way and check that it still unlocks.

## Keep the journal file with the vault

A file named `<vault>-journal` can sit beside your vault. If a save was interrupted, that file repairs the vault the next time it opens.

- Keep the `-journal` file together with the vault.
- Before you copy the vault by hand, open it once in the app so any interrupted save is repaired first.

## Keep one copy on another device

Store at least one backup on a different device, such as a USB drive or another computer. A copy on the same disk does not protect you if that disk fails.
