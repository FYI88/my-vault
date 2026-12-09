# Changelog

All notable changes to My Vault are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project follows [Semantic Versioning](https://semver.org/).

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

[0.2.0]: https://github.com/FYI88/my-vault/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/FYI88/my-vault/releases/tag/android-0.1.0
