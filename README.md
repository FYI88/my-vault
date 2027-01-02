<div align="center">

# Vault

**An offline encrypted vault for photos, videos, documents, journal entries, and secrets.**

Vault stores your content in one local `.cvault` file and runs without an account or a cloud service. The portable app supports Windows 10 and 11.

[Website and interactive demo](https://my-vault-two-brown.vercel.app/) · [Download for Windows](https://github.com/FYI88/my-vault/releases/latest) · [Changelog](CHANGELOG.md)

<br/>

[![Windows release](https://img.shields.io/github/v/release/FYI88/my-vault?style=for-the-badge&color=242424)](https://github.com/FYI88/my-vault/releases/latest)
![Offline](https://img.shields.io/badge/Offline-No%20network-107c41?style=for-the-badge)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078d4?style=for-the-badge&logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-43.0-47848f?style=for-the-badge&logo=electron&logoColor=white)
![Security](https://img.shields.io/badge/Security-AES--256--GCM-107c41?style=for-the-badge&logo=shield&logoColor=white)
![Tests](https://github.com/FYI88/my-vault/actions/workflows/test.yml/badge.svg?branch=master&style=for-the-badge)
[![License](https://img.shields.io/badge/License-MIT-1f6feb?style=for-the-badge)](LICENSE)

</div>

---

## Windows App Showcase

These screenshots show the released Windows app (v0.3.2) with a fictional sample vault. [Try the interactive browser demo](https://my-vault-two-brown.vercel.app/#sample).

![Vault desktop library showing photos and documents](docs/images/desktop-library.jpg)

**File library.** Browse and search your photos, videos, and documents from the same vault.

| Journal | Secrets |
| --- | --- |
| ![Vault desktop journal with a calendar and entry](docs/images/desktop-journal.jpg) | ![Vault desktop secrets list and masked login details](docs/images/desktop-secrets.jpg) |
| Write entries and revisit them by day, tag, or search. | Keep logins, notes, and two-factor codes in the vault. |

## Who Is This For

Anyone who wants private, offline-first storage for personal photos, journals, and secrets — no accounts, no cloud, one encrypted file.

## Security Architecture

```text
Passphrase ──→ PBKDF2-SHA-256 (600,000 iterations) ──→ KEK ──┐
                                                             ├──→ wraps DEK (32-byte AES-256-GCM key)
Recovery Seed ──→ BIP-39 (12 words) ──→ PBKDF2 ──→ Seed KEK ──┘

DEK ──→ wraps each file's unique 256-bit item key
              │
              ├── Photo: re-encoded through canvas (EXIF stripped)
              ├── Video: stored byte-for-byte
              ├── Document: stored byte-for-byte
              └── PDF: stored byte-for-byte
```

## Download for Windows

No installer and no Node.js needed. Use the portable app:

1. Open the [latest release](https://github.com/FYI88/my-vault/releases/latest).
2. Download `vault-portable.exe`. Optionally download `vault-portable.exe.sha256` to check the file.
3. Run `vault-portable.exe`.

Before you rely on the vault, read [how to back it up](docs/BACKUP.md).

## What's New in v0.3.2

- **Verify a backup** in Settings using that copy's passphrase or recovery words. Vault checks every item without modifying the backup.
- **Import with clearer feedback.** Large imports show their disk-space requirements up front. The results list failed files and why they were skipped or could not be saved.
- **Spot interrupted saves.** Vault warns when it finds a leftover save next to your vault.
- **Check for updates** from Settings. The button opens GitHub in your browser and the desktop app stays offline.

This release also adds an automated smoke test for the portable Windows executable. See the full [changelog](CHANGELOG.md).

## Build from Source (developers)

Only needed if you want to run or change the code. Requires Node.js 24.


```bash
git clone https://github.com/FYI88/my-vault.git
cd my-vault/pcvault
npm ci && npm start
```

## V2 Reliability & Performance Updates

- Opening is index-only: main reads bounded metadata, validates the file, and returns ciphertext chunks on demand. The renderer no longer receives a whole-vault buffer.
- Saves run in order and stream unchanged ciphertext through a bounded buffer, so older writes cannot overtake newer ones.
- Locking invalidates unfinished viewer, decryption, and thumbnail work, including after a quick unlock.
- File navigation excludes secrets, journal entries, and life records. Newly imported filenames are immediately searchable.
- Full-size viewer media is released on navigation/close; grid and gallery share a two-job thumbnail budget.
- Electron clears copied secrets after 30 seconds, on lock, or on normal quit when clipboard text still matches. Different newer text is preserved; OS clipboard history is not erased.
- Background preferences survive changes to the selected vault path.
- Videos larger than 32 MiB skip automatic previews; each keeps a clickable placeholder and still opens for full playback.

**Validation:** 174 automated tests pass (41 crypto/container/journal plus 133 `node:test` checks). Renderer/main-process tests use simulated DOM, crypto delays, and Electron APIs; they do not replace live desktop testing. Synthetic 1.7 GiB runs reach the password screen in under a second at roughly 72-80 MiB renderer memory; unlock with a 264 MiB record takes about 20 seconds and peaks around 1.35-1.48 GiB including integrity workers. These are single synthetic runs, not a real-vault guarantee.

**Large-vault limits:** In Electron, everyday saves (unlock cursor, journal, secrets, imports, small deletions) change only the affected bytes of vaults over 1 MiB, protected by a temporary `<vault>-journal` file that undoes an interrupted save at the next open. Keep that file with the vault if you find one. Reordering files and deleting large ones still rewrite the whole file through a temporary copy, so keep free space for it. The legacy whole-file path used by older bridges and the Tauri shell still buffers the entire vault; Electron's whole-file reader is capped at 2 GiB, and Tauri's base64 bridge is more limited. The import guard is 20 GiB for indexed sessions and 1.9 GiB for whole-file bridges; vaults over 2 GiB cannot be opened by older whole-file versions. Full playback or export of one large record still decrypts that record in memory, and metadata safety caps can reject unusually large metadata.

**Shell support:** index-only opening, streamed saves, integrity workers, and clipboard expiry are Electron-specific. Tauri retains the full-file fallback and lacks the clipboard handlers; shared UI fixes apply to both shells.

---

## Key Features (TL;DR)

- Zero-knowledge vault: single encrypted container for media, journals, and secrets.
- Local-first desktop app: portable Electron build, with a Tauri shell available in source.
- Strong crypto defaults: PBKDF2 (600k), AES-256-GCM, BIP-39 recovery.
- UX features: media viewer, photo grid, encrypted journal, secrets vault, and Phantom 3D gallery.
- Keyboard-first: full shortcut map (`Ctrl+?`), tab cycling, `Esc` back-stack.
- Honest extras: delete-originals after verified import, motion toggle, screenshot shield.

---

## Planned Features

- A movable, resizable quick-access panel for Windows.
- Opt-in Windows Hello quick unlock after a passphrase unlock in the current app session.

See `FUTURE_USES.md` for the roadmap note and security model.

---

## System Capabilities

| Feature Module | Technical Specification |
|----------------|-------------------------|
| **Immersive Media Viewer** | Full-stage viewer with scroll-wheel zooming, double-click focus, drag-to-pan, `←`/`→` arrow key navigation, `F` key fullscreen, video play overlay, item counter (`1 of N`), and auto-hiding glassmorphic controls. |
| **Encrypted Daily Journal** | Saves as you write. A year map, search and #tags across every year, `[ ]` to-dos collected from your entries, the same day in other years, files added that day, and an encrypted life-in-weeks view. |
| **Secrets Vault** | Individually encrypted logins, API keys, SSH keys, phones, cards, and notes, with offline 2FA codes, a generator, and warnings for weak or reused passwords. Shown values hide and copied values clear after 30 s; everything is wiped on lock. |
| **Keyboard Shortcuts** | Full map under `Ctrl+?`: `Ctrl+1/2/3` tabs, `Ctrl+Tab` cycling, `Ctrl+,` settings, `Ctrl+L` lock, `Esc` back-stack, viewer `←/→/F`, journal save and year hop. |
| **Originals Cleanup** | Optional delete-after-verified-import: the vault re-reads itself from disk and trial-decrypts every new record before offering to unlink originals, with a per-file report. |
| **Motion & Privacy** | Reduced-motion toggle (System/Full/Reduced), sliding tab pill, staggered entrances, plus an optional screenshot shield that blinds capture tools. |
| **Interactive Themes** | Toggle between **Constellation Particles** (mouse-interactive particle gravity) and **Dynamic Canvas Wormhole** background rendering with settings customization. |
| **Phantom Gallery** | An endless photo dome drawn in one WebGL2 call. Drag to turn, hold to step back, or use the arrow keys. Press `G` to toggle. |
| **In-App Document Engine** | Native offline **pdf.js** rendering with page controls and zoom + rich in-app plaintext editor for `.txt`, `.md`, `.json`, `.csv`, `.js`, `.css`, and `.html`. |
| **Zero-Knowledge Security** | PBKDF2 (600,000 iterations), WebCrypto non-extractable AES-256-GCM keys, BIP-39 12-word recovery seeds, cryptographic single-item deletion, EXIF metadata stripping, tamper detection, and zero network calls. |
| **Desktop Shells** | The Windows download uses Electron 43. A Tauri v2 shell is available in source. |
| **Masonry Grid & Search** | Responsive column layout (2–5 columns), drag-and-drop file import, drag reordering, and instant zero-disk filename search. |
| **Auto-Lock & Hardening** | Inactivity auto-lock (1 / 5 / 15 min), manual lock shortcut, background lock on minimize/close, and sample tamper checks on unlock. |
---

## Security Architecture

```text
Passphrase ──→ PBKDF2-SHA-256 (600,000 iterations) ──→ KEK ──┐
                                                             ├──→ wraps DEK (32-byte AES-256-GCM key)
Recovery Seed ──→ BIP-39 (12 words) ──→ PBKDF2 ──→ Seed KEK ──┘

DEK (Data Encryption Key)
  │
  ├── File Records (Photos, Videos, PDFs, Docs)
  │     └─ Wrapped in unique per-item 256-bit AES-GCM keys
  │     └─ Photos re-encoded through canvas to strip EXIF & GPS metadata
  │
  └── Journal Records (Yearly Blobs)
  │     └─ Wrapped in per-year AES-256-GCM keys
  │     └─ Decrypted in-memory only; never written to disk unencrypted
  │
  └── Secret Records (Secrets + Life DOB)
        └─ One encrypted record per secret; masked UI, wiped on lock
```

- **Non-extractable WebCrypto keys**: All keys are held in `SubtleCrypto` memory contexts and never exposed to JavaScript scope or disk.
- **Tamper Detection**: Deterministic round-robin sampling checks up to three records on unlock; it is not a complete vault scan on every unlock.
- **In-memory previews**: Full-size viewer Blob URLs are revoked on navigation/close or lock; thumbnail URLs remain in memory until lock.
- **Cryptographic Deletion**: Deleting a record destroys its unique AES key.

---

## Desktop Runtime Comparison

The vault includes two desktop backends sharing the renderer and crypto engine (`src/`). Feature parity is incomplete; see the V2 shell-support note above. The figures below are historical measurements, not current large-vault benchmarks.

| Benchmark Metric | **Electron 43 Shell** | **Tauri v2 (Rust) Shell** |
|------------------|----------------------|---------------------------|
| **Executable Size** | 87 MB | **5.4 MB** *(16× smaller)* |
| **Installer Size** | Portable EXE | **3.3 MB** NSIS / **3.9 MB** MSI |
| **Idle RAM Usage** | ~280 MB | **~29 MB** *(10× lighter)* |
| **Runtime** | Bundled Chromium + Node.js | System WebView2 (Windows 10/11) |
| **Backend Language** | JavaScript (Node.js) | Rust |
| **Startup Speed** | ~1.2s | **< 0.2s** |

---

## Development & Build Guide

### Prerequisites
- [Node.js](https://nodejs.org/) v24 (supported development version; CI runs Node 24)
- (Optional for Tauri builds) [Rust toolchain](https://www.rust-lang.org/) & C++ Build Tools

### 1. Repository Setup
```bash
git clone https://github.com/FYI88/my-vault.git
cd my-vault/pcvault
npm ci
```

### 2. Launch Development Shell
```bash
npm start
```

### 3. Browser Preview Server
```bash
npm run dev
# → Local preview available at http://localhost:8779/
```

### 4. Production Build Pipeline
```bash
# Build Portable Electron EXE (dist/vault-portable.exe)
npm run dist

# Build Lightweight Tauri Setup (src-tauri/target/release/bundle/nsis/)
npx tauri build
```

### 5. Test Suite Verification
```bash
npm test
# → 174 tests: 41 crypto/container/journal + 133 node checks

# Build the real .exe and drive it with a disposable vault
npm run dist && npm run smoke
```

### Landing page

From `landing/`, run `npm ci`, `npm run build:site`, and `npm test`. The generated `landing/dist/` folder is the static site deployed to Vercel and includes the interactive demo's assets.

---

## Repository Structure

```text
pcvault/
├── main.js                  # Electron main process (secure app:// protocol, trusted IPC)
├── preload.js               # Electron contextBridge (window.vaultAPI)
├── vault-header.js          # Atomic streamed manifest replacement
├── vault-safety.js          # Disk space, leftover saves, backup picking (read-only)
├── server.mjs               # Dev server with CSP & security headers
├── package.json             # Build targets & scripts
├── build/                   # App icons (SVG, PNG, ICO)
├── src/
│   ├── index.html           # Core HTML layout & viewer stage (shared by both shells)
│   ├── styles.css           # Design tokens, media viewer HUD, & theme styling
│   ├── renderer.js          # Main application lifecycle, viewer HUD, & event wiring
│   ├── save-writer.mjs       # Ordered save queue
│   ├── thumbnail-queue.mjs   # Shared thumbnail concurrency budget
│   ├── vault-crypto.mjs     # WebCrypto engine (PBKDF2, AES-GCM, BIP-39)
│   ├── container.mjs        # .cvault container format encoder/decoder
│   ├── journal.mjs          # Encrypted daily journal & streak manager
│   ├── otp.mjs              # Offline 2FA codes (RFC 6238)
│   ├── viewer.mjs           # Photo, player and PDF views
│   ├── sky.mjs              # Star field behind the vault and the website
│   ├── phantom-gallery.mjs  # Phantom v5, the endless photo dome (WebGL2)
│   ├── photo-grid.mjs       # Plain scrolling photo grid
│   ├── particles.mjs        # Interactive constellation particle engine
│   ├── wormhole.mjs         # Dynamic canvas wormhole background renderer
│   ├── tauri-bridge.js      # Maps window.vaultAPI → Tauri invoke commands
│   ├── bip39-words.mjs      # 2,048 BIP-39 wordlist
│   ├── fonts/               # Offline bundled Google Fonts
│   └── vendor/pdfjs/        # Vendored pdf.js rendering engine
├── src-tauri/               # Tauri v2 Rust backend
│   ├── src/lib.rs           # 13 Rust IPC commands (atomic writes, dialogs, settings)
│   ├── tauri.conf.json      # Tauri app configuration & security capabilities
│   └── capabilities/        # Tauri permissions manifest
└── test/
    ├── crypto.test.mjs      # 18 cryptography unit tests
    ├── container.test.mjs   # 9 vault format unit tests
    └── journal.test.mjs     # 14 journal logic unit tests
```

---

## Internal Security Review

This table records the August 2026 internal review. Vault has had no independent security audit. The [privacy policy](PRIVACY.md) lists the metadata visible in a locked vault.

| Audit Reference | Vulnerability Assessment | Status | Resolution Detail |
|-----------------|--------------------------|--------|-------------------|
| **SEC-001** | Trusted IPC paths | Resolved | Main process enforces dialog-minted path authorization. |
| **SEC-002** | WebCrypto protocol origin | Resolved | Custom `app://` scheme guarantees secure WebCrypto context. |
| **SEC-003** | Content Security Policy | Resolved | Strict CSP headers without `unsafe-eval` or inline scripts. |
| **SEC-004** | Path confidentiality | Resolved | Raw file paths remain isolated in main process. |
| **SEC-005** | Media EXIF retention | Accepted | Photos EXIF-stripped via canvas; raw videos kept intact. |
| **SEC-006** | Large file import guard | Resolved | Skips files > 2 GB to prevent memory exhaustion. |
| **SEC-007** | Memory cleanup | Resolved | Plaintext buffers zeroed immediately after tamper check. |
| **SEC-008** | Interrupted saves | Addressed | v0.3.2 detects leftover `.tmp-*` saves and alerts the user. |
| **SEC-009** | Dev server security headers | Resolved | Added strict security headers to local dev server. |
| **SEC-010** | Record count validation | Resolved | Enforced record upper-bound limits on vault parsing. |

---

## Contributing

Vault is open source under the MIT license. Contributions are welcome.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.
- By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
- Report security issues privately as described in [SECURITY.md](SECURITY.md).
- Good first issues are labelled [`good first issue`](https://github.com/FYI88/my-vault/labels/good%20first%20issue).

## License

This project is released under the **MIT License**. You may use, modify,
distribute, and sell copies of the software, provided the copyright notice and
license text are included. The license includes a warranty disclaimer and a limitation of liability.

The separate [brand policy](BRAND.md) explains how to refer to Vault and distinguish independent builds from official releases.

See [LICENSE](LICENSE) for the full terms, [DISCLAIMER](DISCLAIMER.md) for the limits
in plain words, and [PRIVACY](PRIVACY.md) for what the app stores. Third-party components and assets are
listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
