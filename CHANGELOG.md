# Changelog

All notable changes to My Vault are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project follows [Semantic Versioning](https://semver.org/).

## [0.3.2] - 2026-12-31

### Added

- **Check a backup** in Settings opens a backup with its own passphrase or
  recovery words and reads every item in it, without changing it or your vault.
- Large imports show the disk space they need first, and stop if it isn't there.
- When some files can't be imported, a list shows what happened to each one and why.
- Vault tells you when a save that never finished left a copy beside your vault.
- A **check for updates** button that opens the download page in your browser.
- An automatic test that builds the real `.exe` and drives it.

### Fixed

- If saving failed during an import, the unsaved files stayed in the list as if
  they were in the vault. They are now taken out and reported.

## [0.3.1] - 2026-12-31

### Added

- [Privacy](PRIVACY.md) and [disclaimer](DISCLAIMER.md) pages, a short notice in
  Settings, and full license notices inside the app package.
- A plain photo grid as the second gallery style.

### Changed

- The spellchecker is off, because it could download dictionaries.

### Removed

- The drift gallery, a port whose license does not allow redistribution here.
  Vaults that used it open with the grid.

## [0.3.0] - 2026-12-31

### Added

- Phantom v5, an endless curved photo wall, replaces the older Phantom galleries.
- Moving 3D ASCII scenes: Summit, Tide, Galaxy, Orbit and Metropolis.
- Dark theme, including the lock screen, and a star field behind the open vault.
- Journal: autosave, a map of the year, and search and #tags across every year.
- Secrets: offline 2FA codes, and warnings for weak and reused passwords.
- Audio playback inside the vault.
- A command palette, a secret generator and file browser controls.
- A [backup guide](docs/BACKUP.md).

### Changed

- Everyday saves to vaults over 1 MiB change only the affected bytes. A temporary
  `<vault>-journal` file undoes an interrupted save the next time you open the vault.
- The import limit is now 20 GiB in Electron. Older versions that read the whole
  file cannot open vaults over 2 GiB.
- The photo, video, PDF and text viewers are rebuilt so controls no longer cover
  the file. PDFs scroll through all pages.
- Building from source needs Node 24.

### Fixed

- Closing the app during a save could lose that save.
- An armed Delete button stayed armed after moving to another file.
- Damaged secret records are shown instead of hidden.

### Security

- Updated `tar`, used by the build tools, to clear a known vulnerability.

### Known issues

- Editing a secret in an older version of the app removes its 2FA key.

## [0.2.0] - 2026-12-09

### Added

- Index-only vault opening: Electron reads bounded metadata and streams record
  ciphertext on demand instead of loading the whole vault into the renderer.
- Ordered, streamed saves with stale-write protection and atomic manifest
  replacement.
- Session-scoped guards that discard late decryptions, thumbnails, and viewer
  work after lock or navigation.
- Encrypted secrets vault with 30-second clipboard expiry in Electron.
- Encrypted daily journal with streaks, search, "On This Day", and a life-in-weeks
  view.
- Windows CI test workflow, UML documentation, and refreshed architecture docs.
- Open-source project files: MIT license, code of conduct, issue templates,
  Dependabot, CodeQL, and contributor guide.

### Changed

- Large videos (> 32 MiB) skip automatic preview generation and use a placeholder
  until opened.
- Full-size viewer media is released on navigation or close.
- Passphrase and recovery errors are clearer, and unlock reports real stages.
- The mono theme and font picker now use JetBrains Mono.

### Removed

- The commercial GC Beluga Mono Demo font.
- Unused bundled font files.
- Internal development notes moved to `docs/internal/` and local paths redacted.

## [0.1.0] - 2026-08-31

### Added

- Initial Windows desktop vault built with Electron, with an optional Tauri v2
  shell.
- PBKDF2-SHA-256 (600,000 iterations), AES-256-GCM, non-extractable WebCrypto
  keys, and BIP-39 12-word recovery.
- Encrypted photos, videos, documents, PDFs, and journal entries in one
  `.cvault` file.
- Media viewer, masonry grid, search, auto-lock, and EXIF stripping.
- Android companion pre-release.

[0.3.2]: https://github.com/FYI88/my-vault/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/FYI88/my-vault/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/FYI88/my-vault/compare/v0.2.1...v0.3.0
[0.2.0]: https://github.com/FYI88/my-vault/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/FYI88/my-vault/releases/tag/android-0.1.0
