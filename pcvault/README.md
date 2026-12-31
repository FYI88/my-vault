<div align="center">

# Vault

**Zero-knowledge, offline encrypted photo & document vault with an encrypted journal, secrets vault, and dual Electron + Tauri desktop shells.**

One encrypted file holds everything — photos, videos, documents, PDFs, encrypted journals, and secrets.  
*Nothing ever leaves your PC. No cloud. No network. Just you and your vault.*

<br/>

![Status](https://img.shields.io/badge/Status-V2%20in%20testing-d99b26?style=for-the-badge)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078d4?style=for-the-badge&logo=windows&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-v2%20(Rust)-24c8db?style=for-the-badge&logo=tauri&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-43.0-47848f?style=for-the-badge&logo=electron&logoColor=white)
![Security](https://img.shields.io/badge/Security-AES--256--GCM-107c41?style=for-the-badge&logo=shield&logoColor=white)
![Tests](https://github.com/FYI88/my-vault/actions/workflows/test.yml/badge.svg?branch=updatingtoV2&style=for-the-badge)

</div>

---

## System Capabilities

### Current branch: `updatingtoV2`

V2 opens vaults by index instead of loading the whole file into the renderer, streams saves in order, cancels stale viewer/decryption/thumbnail work on lock, keeps file-only viewer navigation, makes imported filenames immediately searchable, releases viewer media on close, and shares a two-job thumbnail budget. Electron also clears copied secrets on expiry/lock/normal quit, persists background settings, verifies sampled records in a short-lived worker, and skips automatic video previews above 32 MiB.

Run `npm test` for **158 automated tests**, then `npm start` to try the desktop app. Fully quit an older instance before restarting. Real-vault unlock is still unverified; synthetic 1.7 GiB runs reach the password screen in under a second at roughly 72-80 MiB renderer memory.

In Electron, everyday saves (unlock cursor, journal, secrets, imports, small deletions) change only the affected bytes of vaults over 1 MiB, protected by a temporary `<vault>-journal` file that undoes an interrupted save at the next open. Keep that file with the vault if you find one. Reordering files and deleting large ones still rewrite the whole file through a temporary copy, so keep free space for it. Older bridges and Tauri still buffer the whole vault; Electron's whole-file reader caps at 2 GiB, and Tauri's base64 bridge is more limited. The import guard is 20 GiB for indexed sessions and 1.9 GiB for whole-file bridges; vaults over 2 GiB cannot be opened by older whole-file versions. Full playback or export of one large record still decrypts it in memory. Indexed-store, integrity-worker, and clipboard handlers are Electron-only; Tauri keeps the full-save fallback.

See the [root README](../README.md#v2-reliability--performance-updates) for validation details and limitations.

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
| **Zero-Knowledge Security** | PBKDF2 (600,000 iterations), WebCrypto non-extractable AES-256-GCM keys, BIP-39 12-word recovery seeds, cryptographic single-item deletion, EXIF metadata stripping, tamper-proofing, and zero network calls. |
| **Dual Desktop Shells** | Native support for both **Electron 43** (portable EXE) and **Tauri v2** (Rust backend with 5.4 MB EXE & 29 MB RAM footprint). |
| **Masonry Grid & Search** | Responsive column layout (2–5 columns), drag-and-drop file import, drag reordering, and instant zero-disk filename search. |
| **Auto-Lock & Hardening** | Inactivity auto-lock (1 / 5 / 15 min), manual lock shortcut, background lock on minimize/close, and sample tamper checks on unlock. |

---

## Security Architecture

```text
DEK ──→ wraps each file's unique 256-bit item key
              │
              ├── Photo: re-encoded through canvas (EXIF stripped)
              ├── Video: stored byte-for-byte
              ├── Document: stored byte-for-byte
              └── PDF: stored byte-for-byte
```

- **Non-extractable WebCrypto keys**: All keys are held in `SubtleCrypto` memory contexts and never exposed to JavaScript scope or disk.
- **Tamper Detection**: Round-robin sampling checks up to three records on unlock, not the complete vault each time.
- **In-memory previews**: Full-size viewer URLs are revoked on navigation/close or lock; thumbnail URLs remain until lock.
- **Cryptographic Deletion**: Deleting a record destroys its unique AES key.

---

## Desktop Runtime Comparison

Two desktop backends share the renderer and crypto engine (`src/`); feature parity is incomplete. These historical measurements are not current large-vault benchmarks.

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
# → 158 tests: 41 crypto/container/journal + 117 node checks
```

---

## Repository Structure

```text
pcvault/
├── main.js                  # Electron main process (secure app:// protocol, trusted IPC)
├── preload.js               # Electron contextBridge (window.vaultAPI)
├── vault-header.js          # Atomic streamed manifest replacement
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
│   ├── drift-wall.mjs       # Drifting gallery wall variant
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

## Security Audit Report

All 10 security audit findings from August 2026 are **fully resolved**:

| Audit Reference | Vulnerability Assessment | Status | Resolution Detail |
|-----------------|--------------------------|--------|-------------------|
| **SEC-001** | Trusted IPC paths | Resolved | Main process enforces dialog-minted path authorization. |
| **SEC-002** | WebCrypto protocol origin | Resolved | Custom `app://` scheme guarantees secure WebCrypto context. |
| **SEC-003** | Content Security Policy | Resolved | Strict CSP headers without `unsafe-eval` or inline scripts. |
| **SEC-004** | Path confidentiality | Resolved | Raw file paths remain isolated in main process. |
| **SEC-005** | Media EXIF retention | Accepted | Photos EXIF-stripped via canvas; raw videos kept intact. |
| **SEC-006** | Large file import guard | Resolved | Skips files > 2 GB to prevent memory exhaustion. |
| **SEC-007** | Memory cleanup | Resolved | Plaintext buffers zeroed immediately after tamper check. |
| **SEC-008** | Atomic rename cleanup | Resolved | Orphaned `.tmp-*` files auto-purged on failure. |
| **SEC-009** | Dev server security headers | Resolved | Added strict security headers to local dev server. |
| **SEC-010** | Record count validation | Resolved | Enforced record upper-bound limits on vault parsing. |

---

## License

MIT License. See [LICENSE](../LICENSE) for terms. Third-party components and
assets are listed in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
