# Privacy

Last updated: 31 December 2026. This covers the My Vault desktop app for Windows and its website.

**The app collects nothing.** It has no accounts, analytics, ads, crash reports or update checks, and it does not send your files anywhere. The maintainer cannot see your vault, your passphrase or your recovery words.

The **check for updates** button in Settings opens the download page on GitHub in your browser. The app itself stays offline.

## What the app keeps on your computer

| What | Where | Encrypted? |
| --- | --- | --- |
| Files, file names, journal text and secrets | Your `.cvault` file | Yes |
| Each item's type, size and date added, the year of each journal record, and gallery settings | Your `.cvault` file | **No** |
| The location of your last vault | The app's settings folder | **No** |
| Display and lock settings, and the names of leftover save files you asked not to be told about again | The app's settings folder | **No** |
| A photo or video you choose as a lock screen background | A copy in the app's settings folder | **No** |

Someone who gets your vault file cannot read its contents without your passphrase or recovery words. They can see how many items it holds and the unencrypted details above.

Two actions create unencrypted copies outside the vault:

- **Exporting** a file saves a normal, readable copy where you choose.
- **Copying a secret** puts it on the Windows clipboard. The app tries to clear it after 30 seconds. Clipboard history or other programs may keep it longer.

Importing a file does not remove the original unless you choose that.

## The website

The website has no analytics or tracking cookies. Your browser remembers your light or dark choice. Text you type into the encryption demo or the sample vault stays in the page and is not sent.

The company hosting the website, and GitHub when you download the app, may log technical details such as your IP address under their own privacy policies.

## Deleting your data

Delete your `.cvault` file, any `-journal` file beside it and any backups. Then delete the app's settings folder in `%APPDATA%`. The maintainer holds no copy to delete.

## Issues and contact

Anything you post on GitHub is public, so never post a vault, passphrase, recovery words or private files. For security problems, use the private route in [SECURITY.md](SECURITY.md). For other questions, [open an issue](https://github.com/FYI88/my-vault/issues).

If this page changes, the date at the top changes too, and earlier versions stay in the repository history.
