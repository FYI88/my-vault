# My Vault — UML Model & Cahier de Charge

> **Status:** model and specification only. No diagrams, images, Mermaid, or PlantUML are generated in this file.
> **Purpose:** give a diagram author everything needed to draw every UML 2.5 diagram type for My Vault: elements, attributes, operations, relationships, multiplicities, flows, states, messages, constraints, and source evidence.
> **Scope:** current shipped behavior. Planned/roadmap features are marked future and listed in §21 so they cannot be confused with the as-is model.
> **Primary sources:** `pcvault/` source code, root `README.md`, `pcvault/README.md`, `AGENTS.md`, `docs/internal/HANDOFF.md`, `docs/internal/HANDOFF-FABLE.md`, `FUTURE_USES.md`, `docs/internal/PLAN.md`.

---

## Table of contents

- [0. Document control](#0-document-control)
- [1. System context](#1-system-context)
- [2. Cahier de charge — requirements](#2-cahier-de-charge--requirements)
- [3. Actors and stakeholders](#3-actors-and-stakeholders)
- [4. Use case model](#4-use-case-model)
- [5. Class model — domain](#5-class-model--domain)
- [6. Class model — modules and interfaces](#6-class-model--modules-and-interfaces)
- [7. Object diagram model](#7-object-diagram-model)
- [8. Component diagram model](#8-component-diagram-model)
- [9. Composite structure model](#9-composite-structure-model)
- [10. Package diagram model](#10-package-diagram-model)
- [11. Deployment diagram model](#11-deployment-diagram-model)
- [12. Profile diagram model](#12-profile-diagram-model)
- [13. Activity diagram models](#13-activity-diagram-models)
- [14. State machine models](#14-state-machine-models)
- [15. Sequence diagram models](#15-sequence-diagram-models)
- [16. Communication diagram models](#16-communication-diagram-models)
- [17. Interaction overview models](#17-interaction-overview-models)
- [18. Timing diagram models](#18-timing-diagram-models)
- [19. Cross-cutting model](#19-cross-cutting-model)
- [20. Traceability matrix](#20-traceability-matrix)
- [21. Gaps, assumptions, and open questions](#21-gaps-assumptions-and-open-questions)
- [22. Appendix](#22-appendix)

---

## 0. Document control

### 0.1 How to use this document

1. Read §1–§4 for the problem space: actors, requirements, use cases.
2. Read §5–§12 for the structural model: classes, objects, components, packages, deployment, profile.
3. Read §13–§18 for the behavioral model: activities, states, sequences, communications, interactions, timing.
4. Read §19–§21 for the rules that cut across every diagram: security, session lifecycle, limits, gaps.
5. Use §20 to trace every requirement to a use case, component, source file, and test.

Every element carries an ID so a diagram tool can use stable names:

| Prefix | Meaning | Example |
|---|---|---|
| `FR-*` | Functional requirement | `FR-VLT-03` |
| `NFR-*` | Non-functional requirement | `NFR-SEC-01` |
| `UC-*` | Use case | `UC-03` |
| `ACT-*` | Actor | `ACT-01` |
| `CLS-*` | Class | `CLS-04` |
| `OBJ-*` | Object | `OBJ-01` |
| `CMP-*` | Component | `CMP-02` |
| `PKG-*` | Package | `PKG-03` |
| `NODE-*` | Deployment node | `NODE-02` |
| `SM-*` | State machine | `SM-02` |
| `AD-*` | Activity diagram | `AD-03` |
| `SEQ-*` | Sequence diagram | `SEQ-03` |
| `COM-*` | Communication diagram | `COM-01` |
| `IOD-*` | Interaction overview | `IOD-01` |
| `TD-*` | Timing diagram | `TD-01` |

### 0.2 Sources read

| Source | Size | What it contributes |
|---|---:|---|
| `README.md` (root) | 267 lines | Product statement, security architecture, feature table, build, audit report |
| `pcvault/README.md` | 188 lines | Near-duplicate product summary and V2 branch notes |
| `pcvault/AGENTS.md` | — | Contributor rules, invariants, test expectations |
| `docs/internal/HANDOFF.md` | — | Shipped feature history, security model, known limits |
| `docs/internal/HANDOFF-FABLE.md` | — | UI map, invariants, gallery/journal/secrets details |
| `FUTURE_USES.md` | 43 lines | Planned Windows Hello quick unlock |
| `docs/internal/PLAN.md` | — | Roadmap: albums, notes, trash, quick unlock |
| `pcvault/src/renderer.js` | 3,961 lines | All UI behavior, session state, viewer, journal, secrets, settings |
| `pcvault/src/index.html` | 588 lines | Screens, tabs, overlays, settings markup |
| `pcvault/src/styles.css` | 1,585 lines | Themes, motion, layout (not modeled in detail) |
| `pcvault/src/vault-crypto.mjs` | 309 lines | Crypto core |
| `pcvault/src/container.mjs` | 92 lines | `.cvault` format |
| `pcvault/src/journal.mjs` | 188 lines | Journal domain model |
| `pcvault/src/record-access.mjs` | 45 lines | Chunked record reads, indexed integrity |
| `pcvault/src/save-writer.mjs` | 10 lines | Ordered save queue |
| `pcvault/src/thumbnail-queue.mjs` | 18 lines | Shared thumbnail budget |
| `pcvault/src/integrity-client.mjs` | 37 lines | Worker orchestration |
| `pcvault/src/integrity-worker.mjs` | 21 lines | Worker-side verification |
| `pcvault/src/vault-limits.mjs` | 20 lines | Size guards |
| `pcvault/src/tauri-bridge.js` | 46 lines | Tauri `window.vaultAPI` adapter |
| `pcvault/main.js` | 525 lines | Electron main process, 31 IPC handlers |
| `pcvault/preload.js` | 49 lines | Electron `contextBridge` |
| `pcvault/vault-store.js` | 211 lines | Metadata index, chunk reads, streamed atomic saves |
| `pcvault/vault-header.js` | 39 lines | Streamed manifest replacement |
| `pcvault/server.mjs` | 56 lines | Local dev server, CSP headers |
| `pcvault/src-tauri/src/lib.rs` | 328 lines | Rust backend, 13 commands |
| `pcvault/src-tauri/tauri.conf.json` | 44 lines | Tauri window, CSP, bundle |
| `pcvault/test/*` | 72 `node:test` cases + 41 legacy assertions | Behavioral evidence |

### 0.3 Notation and conventions

- UML 2.5 terminology.
- `«module»` = a JavaScript ES module or CommonJS module treated as a class-like element.
- `«data»` = a plain data object with no behavior.
- `«record»` = a persisted vault record.
- `«interface»` = a contract, not an implementation.
- `«shell»` = a desktop host process.
- `«worker»` = a Web Worker.
- `«UI screen»` = a top-level screen in `index.html`.
- `«controller»` = a stateful UI or rendering controller.
- `1 — 1`, `1 — *`, `0..1 — 1` are multiplicities.
- `◆` composition, `◇` aggregation, `→` dependency, `△` generalization, `◁` realization.
- “PII” means personally identifiable information: filenames, journal text, secret values, date of birth.

### 0.4 As-is vs planned

| Area | As-is (modeled in §1–§19) | Planned (roadmap only; §21) |
|---|---|---|
| Desktop shells | Electron 43 + Tauri v2, shared renderer | Full Tauri feature parity |
| Unlock | Passphrase + 12-word BIP-39 seed | Windows Hello session quick unlock |
| Files | Photos, videos, docs, PDFs, text | Notes/captions, albums/tags |
| Deletion | Immediate cryptographic delete | Recently deleted / trash grace period |
| Journal | Year blobs, moods, streaks, life weeks | — |
| Secrets | Per-row encrypted records | — |
| Gallery | Phantom, Phantom V2, Drift | — |
| Backup | Save-as copy | Backup reminder, move vault, `--verify` CLI |

---

## 1. System context

### 1.1 Product summary

**My Vault** is a local-first, zero-knowledge, offline encrypted vault for Windows 10/11. A single `.cvault` file contains all user data:

- photos (EXIF-stripped, re-encoded JPEG),
- videos (byte-for-byte),
- documents and PDFs (byte-for-byte),
- encrypted journal years,
- encrypted secrets,
- one encrypted life-data record (date of birth + life expectancy).

The renderer runs all cryptography through WebCrypto. The shell moves bytes to and from disk. There is no account, no cloud, no telemetry, and no network call in the shipped app.

### 1.2 Goals

| ID | Goal |
|---|---|
| G-01 | Keep all user data inside one encrypted file on the user’s PC. |
| G-02 | Make the vault usable without any network connection. |
| G-03 | Protect confidentiality with a passphrase and a recoverable 12-word seed. |
| G-04 | Make deletion cryptographic: deleting a record destroys its unique key. |
| G-05 | Provide a calm, keyboard-first desktop experience for media, journaling, and secrets. |
| G-06 | Ship the same renderer on Electron and Tauri without duplicating UI logic. |
| G-07 | Detect tampering on unlock without scanning the whole vault every time. |
| G-08 | Keep large vaults usable through metadata-only indexing and chunked reads. |

### 1.3 Non-goals

| ID | Non-goal |
|---|---|
| NG-01 | Cloud sync, accounts, collaboration, or remote backup. |
| NG-02 | Mobile app (the crypto core is ported from a phone vault, but this repo is desktop). |
| NG-03 | Plausible deniability, decoy passphrases, or hidden volumes. |
| NG-04 | Full-disk encryption replacement. |
| NG-05 | Video transcoding, photo editing, or document editing beyond plaintext preview. |
| NG-06 | Multi-user access control. |
| NG-07 | Server-side anything. |

### 1.4 Constraints

| ID | Constraint | Evidence |
|---|---|---|
| C-01 | Windows 10/11 only. | README badges, `package.json` win target, Tauri Windows bundle |
| C-02 | No network calls. | CSP `connect-src 'self'`; no fetch/XHR in app code; `AGENTS.md` |
| C-03 | Strict CSP: no `eval`, no inline scripts, no inline `style=` attributes, no CDN. | `main.js` `CSP_HEADER`; `tauri.conf.json`; `AGENTS.md` |
| C-04 | Renderer is sandboxed: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. | `main.js` `webPreferences` |
| C-05 | Renderer cannot read or write arbitrary paths; every path is dialog-minted or derived by the shell. | `main.js` trusted-path model; `preload.js` |
| C-06 | Crypto keys are non-extractable WebCrypto `CryptoKey` objects. | `vault-crypto.mjs` |
| C-07 | Photos are re-encoded through canvas before encryption. | `stripExif` in `renderer.js` |
| C-08 | Videos and documents are stored byte-for-byte. | `handleFiles` in `renderer.js` |
| C-09 | One encrypted file holds the whole vault. | `container.mjs`, README |
| C-10 | Vault file reader limit is 2 GiB; vault hard limit is 20 GiB for indexed sessions and 1.9 GiB otherwise. | `vault-limits.mjs`, `main.js` |
| C-11 | Maximum 100,000 records. | `container.mjs`, `vault-store.js` |
| C-12 | No new dependencies for the renderer; pdf.js is vendored. | `AGENTS.md`, `src/vendor/pdfjs/` |

### 1.5 Context actors

| Actor ID | Actor | Type | Responsibility |
|---|---|---|---|
| `ACT-01` | Vault Owner | Primary human | Creates, unlocks, imports, views, edits, exports, locks |
| `ACT-02` | Desktop Shell | Supporting system | Electron or Tauri host process |
| `ACT-03` | File System | Supporting system | Stores `.cvault`, settings, background copy |
| `ACT-04` | Dialog Service | Supporting system | Folder/file/save/message dialogs |
| `ACT-05` | WebCrypto | Supporting system | PBKDF2, AES-GCM, SHA-256, random values |
| `ACT-06` | PDF.js | Supporting system | Offline PDF rendering |
| `ACT-07` | Integrity Worker | Supporting system | Short-lived record verification off the UI thread |
| `ACT-08` | Clipboard | Supporting system | Copy secrets with timed clear |
| `ACT-09` | Display / GPU | Supporting system | Canvas backgrounds, galleries, PDF canvas |
| `ACT-10` | Windows Hello | Future actor | Session quick unlock (not shipped) |

### 1.6 Trust boundaries

```text
┌───────────────────────────── Untrusted renderer ─────────────────────────────┐
│ src/index.html + src/renderer.js + WebCrypto + Web Worker + pdf.js           │
│ - holds DEK only while unlocked                                               │
│ - holds plaintext caches only while unlocked                                  │
│ - cannot read arbitrary disk paths                                            │
│ - talks to the shell only through window.vaultAPI                              │
└───────────────────────────────────┬───────────────────────────────────────────┘
                                    │ window.vaultAPI
┌───────────────────────────────────▼───────────────────────────────────────────┐
│ Trusted shell: Electron main (main.js) or Tauri Rust backend (lib.rs)         │
│ - owns the one authorized vault path                                          │
│ - mints paths only through dialogs                                            │
│ - performs atomic writes, chunk reads, clipboard expiry, content protection   │
└───────────────────────────────────┬───────────────────────────────────────────┘
                                    │ fs
┌───────────────────────────────────▼───────────────────────────────────────────┐
│ Local disk: myvault.cvault + userData/settings.json + userData/background/*    │
│ No network interface is used by the shipped app.                               │
└───────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Cahier de charge — requirements

### 2.1 Priority definitions

| Priority | Meaning |
|---|---|
| P0 | Security or data-integrity requirement; must not regress. |
| P1 | Core product behavior; required for a usable release. |
| P2 | Important UX or convenience behavior. |
| P3 | Nice-to-have or roadmap. |

### 2.2 Functional requirements

#### 2.2.1 Vault lifecycle

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-VLT-01` | Create a vault | P1 | User picks a folder; passphrase score ≥ 3; confirmation matches; 12-word seed shown once; empty `.cvault` written. | `handleCreate`, `createVault`, `bip39Generate` |
| `FR-VLT-02` | Open an existing vault | P1 | File dialog filters `.cvault`; path remembered; metadata loaded; locked screen shown. | `vault:pickVaultFile`, `tryLoad` |
| `FR-VLT-03` | Unlock with passphrase | P0 | PBKDF2-SHA-256 600k; DEK unwrapped; tamper sample run; cursor persisted; unlocked screen shown. | `handleUnlock`, `unlockWithPass`, `enterWithDek` |
| `FR-VLT-04` | Recover with 12-word seed | P0 | BIP-39 checksum validated; DEK unwrapped via seed KEK; same integrity gate. | `handleSeedRecovery`, `unlockWithSeed` |
| `FR-VLT-05` | Lock the vault | P0 | DEK dropped; plaintext caches, object URLs, viewer media, clipboard secret, pending originals wiped; locked screen shown. | `lock()` |
| `FR-VLT-06` | Auto-lock after inactivity | P1 | Off / 1 / 5 / 15 min; default 5; timer resets on activity. | `idleMin`, `resetIdle` |
| `FR-VLT-07` | Change passphrase | P0 | Current passphrase verified; seed validated; DEK re-wrapped under fresh salt; old passphrase stops working; seed survives. | `changePass`, `handleChangePass` |
| `FR-VLT-08` | Rotate recovery seed | P0 | Current passphrase verified; fresh 12 words generated; DEK re-wrapped; old words die on save. | `rotateSeed`, `handleRotate` |
| `FR-VLT-09` | Back up the vault | P1 | Save-as dialog; copy `.cvault` to chosen destination; no plaintext. | `vault:saveCopyAs`, `vault:copyFile`, `backupBtn` |
| `FR-VLT-10` | Reveal or forget vault path | P2 | “Show in folder” reveals file; “forget” clears remembered path in shell settings. | `vault:reveal`, `vault:forgetPath` |
| `FR-VLT-11` | Open settings | P1 | Settings screen groups appearance, protection, vault/recovery. | `screen-settings`, `openSettings` |
| `FR-VLT-12` | Window controls | P2 | Frameless window; minimize, maximize/restore, close; focus state reflected in traffic lights. | `initWindowControls`, `win:*` IPC |

#### 2.2.2 Files and media

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-FIL-01` | Import files via dialog | P1 | Multi-select; real paths; size preflight; bytes read; encrypted; saved; originals offer possible. | `addFilesViaDialog`, `vault:pickFiles` |
| `FR-FIL-02` | Import files via drag-and-drop | P1 | Drop anywhere on window; files import; no source path, so no originals offer. | `wireWindowDrop`, `handleFiles` |
| `FR-FIL-03` | Strip photo metadata | P0 | Photos re-encoded through canvas to JPEG; EXIF/GPS removed; full resolution kept. | `stripExif` |
| `FR-FIL-04` | Encrypt and store a file | P0 | Fresh 256-bit item key; name and payload AES-256-GCM; item key wrapped by DEK; record appended; vault saved. | `encryptFile`, `wrapItemKey` |
| `FR-FIL-05` | Search by filename | P1 | Decrypted names indexed in memory; case-insensitive substring; count shown; clear state. | `ensureNames`, `filteredItems` |
| `FR-FIL-06` | Reorder items | P2 | Drag before/after a cell; array order persists in the container. | `wireReorder`, `reorderItems` |
| `FR-FIL-07` | Open the media viewer | P1 | Photo/video/PDF/text/doc info; item counter; auto-hiding chrome. | `openItem`, `itemOverlay` |
| `FR-FIL-08` | Navigate items | P1 | `←`/`→` wrap; internal records excluded. | `viewerNav`, `vaultItems` |
| `FR-FIL-09` | Zoom, pan, fullscreen | P2 | 1×–5× wheel zoom; drag-to-pan; `F` fullscreen; `0` reset. | `setViewerZoom`, `toggleFullscreen` |
| `FR-FIL-10` | Play video | P1 | Blob URL; play/pause; Space toggles; URL released on navigation/close/lock. | `openItem`, `releaseViewerUrl` |
| `FR-FIL-11` | Render PDF offline | P1 | pdf.js canvas; page prev/next; zoom; no network. | `ensurePdfjs`, `renderPdfPage` |
| `FR-FIL-12` | View text documents | P2 | First 200 KiB; `textContent` only; truncation notice. | `MAX_TEXT_PREVIEW`, `openItem` |
| `FR-FIL-13` | Export a decrypted copy | P1 | Explicit save dialog; decrypt; write plaintext; only explicit plaintext-to-disk path. | `handleExport`, `vault:saveFileAs` |
| `FR-FIL-14` | Delete an item | P0 | Two-step armed button (4 s auto-disarm), no dialog; record and wrapped key removed; vault saved; cryptographic delete. | `handleDelete` |
| `FR-FIL-15` | Verify imported records | P1 | Re-read from disk; trial-decrypt every new record; name failures; no deletion before pass. | `verifyRecordsFromDisk` |
| `FR-FIL-16` | Delete originals after verified import | P2 | Opt-in; confirm dialog lists files; single-use grant; refuses vault file; per-file report. | `maybeOfferOriginalsDelete`, `vault:confirmDeleteOriginals` |
| `FR-FIL-17` | Guard import size | P0 | Skip files > 2 GiB; preflight vault capacity; keep originals when refused. | `MAX_IMPORT_BYTES`, `importFits` |

#### 2.2.3 Journal and life data

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-JRN-01` | Browse a journal year | P1 | Encrypted annual blob; calendar grid; entry list; streak; On This Day. | `journalForYear`, `renderJournal` |
| `FR-JRN-02` | Save a journal entry | P1 | Text + mood; empty entry deletes the day; year record replaced wholesale; encrypt before swap. | `saveJournalEntry` |
| `FR-JRN-03` | Search the journal | P2 | Text or mood substring; debounced; matches highlighted in calendar/list. | `searchYear`, `applyJournalSearch` |
| `FR-JRN-04` | View year progress | P2 | 53-week dot grid; passed/remaining/total; current year percentage. | `renderYearProgress`, `yearProgress` |
| `FR-JRN-05` | View life in weeks | P2 | DOB + expectancy (1–130, default 90); weeks lived/remaining; decade ruler; one cell per week (`52 × expectancy`). | `lifeStats`, `renderYearProgress` |
| `FR-JRN-06` | Store life data encrypted | P0 | One `kind=life` record; payload `{dob, expectancy}`; plaintext cache wiped on lock. | `saveLifeData`, `getLifeData` |
| `FR-JRN-07` | Export a year as Markdown | P2 | Save dialog; year heading; day headings; mood; text. | `handleJournalExport`, `exportYearMarkdown` |

#### 2.2.4 Secrets

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-SEC-01` | Add or edit a secret | P1 | Label required; category; username; secret; URL; notes; one encrypted record per secret. | `saveSecret` |
| `FR-SEC-02` | Delete a secret | P0 | Remove record and wrapped key; save; list refresh. | `deleteSecret` |
| `FR-SEC-03` | Filter and search secrets | P2 | Category filter plus text query; masked list. | `renderSecrets`, `state.secretsFilter` |
| `FR-SEC-04` | Reveal a secret | P2 | Press-and-hold or keyboard toggle; returns to masked on release. | `secretsRevealBtn` handlers |
| `FR-SEC-05` | Copy a secret with expiry | P0 | Clipboard write; 30 s clear; lock/quit clear; only clears if clipboard still matches; retries on contention. | `copyWithClear`, `clip:copySecret` |

#### 2.2.5 Gallery

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-GAL-01` | Toggle full-screen gallery | P2 | `G` or `Ctrl+G`; `Esc` exits; grid hidden while active. | `toggleGallery` |
| `FR-GAL-02` | Choose a gallery style | P2 | Phantom, Phantom V2, Drift; stored in `manifest.prefs.galleryStyle`. | `galleryStyleChoice`, `makeGalleryController` |
| `FR-GAL-03` | Adjust Phantom V2 grid | P3 | Columns 1–16; rows 0–30 (0 = auto); scale 50–250%; stored in `manifest.prefs`. | `pgGridPrefs`, settings handlers |
| `FR-GAL-04` | Hydrate gallery thumbnails | P2 | 5-job pool; photos first; videos 6 s cap; progress pill; abort on lock/exit. | `populateGallery` |
| `FR-GAL-05` | Open an item from the gallery | P1 | Click tile; viewer opens; gallery remains until exit. | `onItemClick`, `openItem` |

#### 2.2.6 Appearance and accessibility

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-UX-01` | Theme selection | P2 | Cream (default) or mono; persisted in `localStorage`. | `applyTheme`, `LS_THEME` |
| `FR-UX-02` | Font selection | P3 | Theme default, Cormorant, DM Serif, JetBrains; local only. | `applyFont`, `LS_FONT` |
| `FR-UX-03` | Background selection | P2 | Wormhole, particles, custom image, custom video; custom copy stored in userData. | `mountBackground`, `vault:pickBackground` |
| `FR-UX-04` | Motion selection | P2 | System, full, reduced; honors `prefers-reduced-motion`; all rAF loops stop on lock/tab switch. | `applyMotion`, `reducedMotion` |
| `FR-UX-05` | Screenshot shield | P2 | Content protection on/off; Electron only; documented limits. | `shield:set`, `applyShield` |
| `FR-UX-06` | Keyboard shortcuts | P2 | Full map under `Ctrl+?`; tab cycling; viewer keys; journal/secrets keys. | `ensureHelpOverlay`, `wire` key handler |
| `FR-UX-07` | Accessible controls | P2 | Roles, labels, focus states, ARIA live regions, reduced motion, keyboard paths. | `index.html`, `styles.css` |

#### 2.2.7 Security and integrity

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-SEC-06` | Key hierarchy | P0 | Passphrase → KEK; seed → KEK; both wrap DEK; DEK wraps per-item keys. | `vault-crypto.mjs` |
| `FR-SEC-07` | Non-extractable keys | P0 | `extractable=false`; raw bytes wiped after import. | `deriveKey`, `vaultImportAESKey`, `vaultWipeRaw` |
| `FR-SEC-08` | Tamper detection | P0 | Deterministic round-robin sample of 3 records; full payload + name; cursor advances; tamper keeps vault locked. | `tamperSample`, `checkIndexedIntegrity` |
| `FR-SEC-09` | Wipe plaintext on lock | P0 | Keys, caches, object URLs, DOM plaintext, clipboard secret, pending originals. | `lock()` |
| `FR-SEC-10` | Trusted paths | P0 | Every renderer-supplied path must be dialog-minted or derived; otherwise `forbidden path`. | `main.js` path checks |
| `FR-SEC-11` | Size and record limits | P0 | 100k records; 8 MiB JSON; 128 MiB index; 20 GiB indexed vault, 1.9 GiB otherwise; 2 GiB reader. | `container.mjs`, `vault-store.js`, `vault-limits.mjs` |
| `FR-SEC-12` | Strict CSP and no network | P0 | No `eval`, no inline handlers, no CDN, no remote fetch; `app://` secure context. | `main.js`, `server.mjs`, `tauri.conf.json` |
| `FR-SEC-13` | Atomic writes | P0 | Temp file + rename; cleanup on failure; fingerprint check before commit. | `vault-store.js`, `vault-header.js`, `vault:writeFileAtomic` |
| `FR-SEC-14` | Clipboard expiry | P0 | 30 s; lock/quit; digest match; retry; never erase newer text. | `main.js` clipboard block |
| `FR-SEC-15` | Screenshot shield | P2 | `win.setContentProtection`; honest limitations. | `shield:set` |

#### 2.2.8 Shell and parity

| ID | Requirement | Priority | Acceptance criteria | Source |
|---|---|---|---|---|
| `FR-SHL-01` | Electron shell | P1 | Portable EXE; `app://` scheme; preload bridge; 31 IPC handlers. | `main.js`, `preload.js` |
| `FR-SHL-02` | Tauri shell | P1 | Rust backend; 13 commands; same `window.vaultAPI` contract; NSIS/MSI bundles. | `lib.rs`, `tauri-bridge.js` |
| `FR-SHL-03` | Shared renderer | P0 | Same `src/` UI and crypto in both shells. | `src/` |
| `FR-SHL-04` | Documented parity gaps | P2 | Tauri lacks indexed store, clipboard expiry, background, originals deletion, shield, window controls. | `tauri-bridge.js` vs `preload.js` |

### 2.3 Non-functional requirements

| ID | Requirement | Target / rule | Evidence |
|---|---|---|---|
| `NFR-SEC-01` | Confidentiality at rest | AES-256-GCM; no plaintext PII in `.cvault`; manifest `prefs` is UI-only. | `vault-crypto.mjs`, `container.mjs` |
| `NFR-SEC-02` | Key isolation | Non-extractable keys; raw key bytes zeroed. | `vault-crypto.mjs` |
| `NFR-SEC-03` | Tamper resistance | Any sampled decrypt failure keeps the vault locked. | `tamperSample` |
| `NFR-SEC-04` | Path confinement | Renderer cannot read/write arbitrary paths. | `main.js` |
| `NFR-SEC-05` | Offline | No network calls in shipped app. | CSP, code search |
| `NFR-PERF-01` | Unlock responsiveness | Indexed manifest-change save; worker integrity; metadata-only open. | `vault-store.js`, `integrity-client.mjs` |
| `NFR-PERF-02` | Large vaults | Chunked reads; Electron saves reuse unchanged ciphertext instead of copying the whole file; 4 MiB chunks. | `vault-store.js`, `record-access.mjs` |
| `NFR-PERF-03` | Thumbnail concurrency | 2 concurrent grid/gallery thumbnail jobs. | `thumbnail-queue.mjs` |
| `NFR-PERF-04` | Gallery hydration | 5-job pool; photos before videos; 6 s video cap. | `populateGallery` |
| `NFR-REL-01` | Save ordering | Saves complete in request order; failure does not block later saves. | `save-writer.mjs` |
| `NFR-REL-02` | Atomicity | Temp + rename; original preserved on failure. | `vault-store.js`, `vault-header.js` |
| `NFR-REL-03` | Stale-work cancellation | `sessionId` guards all async decrypts; lock invalidates. | `renderer.js` |
| `NFR-USE-01` | Keyboard-first | Full shortcut map; `Esc` back-stack; tab cycling. | `ensureHelpOverlay`, `wire` |
| `NFR-USE-02` | Honest security copy | Clipboard/shield/originals limits stated in UI. | README, settings copy |
| `NFR-A11Y-01` | Accessibility | Roles, labels, focus, live regions, reduced motion. | `index.html`, `styles.css` |
| `NFR-MNT-01` | Modularity | Crypto/container/journal are DOM-free; shell adapters isolate platform code. | module headers |
| `NFR-MNT-02` | Testability | Pure modules tested in Node; renderer tests use simulated DOM. | `test/` |
| `NFR-PORT-01` | Portability | Windows 10/11; Electron and Tauri. | README, configs |
| `NFR-DATA-01` | Forward compatibility | Versioned container; unknown fields tolerated. | `container.mjs` |

---

## 3. Actors and stakeholders

### 3.1 Actor catalogue

| ID | Actor | Stereotype | Description | Goals |
|---|---|---|---|---|
| `ACT-01` | Vault Owner | «actor» primary | The person using the desktop app. | Keep data private, find it quickly, journal, store secrets, back up |
| `ACT-02` | Desktop Shell | «system» | Electron main process or Tauri Rust backend. | Enforce path trust, perform I/O, manage window/clipboard |
| `ACT-02a` | Electron Shell | «system» specialization | `main.js` + `preload.js`; Chromium + Node. | `app://`, IPC, dialogs, atomic writes, clipboard, shield |
| `ACT-02b` | Tauri Shell | «system» specialization | `lib.rs` + `tauri-bridge.js`; WebView2 + Rust. | Dialog/opener plugins, atomic writes, settings |
| `ACT-03` | File System | «system» | Local NTFS volume. | Persist `.cvault`, settings, background copy |
| `ACT-04` | Dialog Service | «system» | Native open/save/message dialogs. | Mint trusted paths; confirm destructive actions |
| `ACT-05` | WebCrypto | «system» | `crypto.subtle`. | PBKDF2, AES-GCM, SHA-256, randomness |
| `ACT-06` | PDF.js | «system» | Vendored pdf.js. | Render PDF pages to canvas offline |
| `ACT-07` | Integrity Worker | «system» | Short-lived Web Worker. | Verify sampled records off the UI thread |
| `ACT-08` | Clipboard | «system» | OS clipboard. | Hold copied secret briefly; clear on expiry |
| `ACT-09` | Display / GPU | «system» | Screen, canvas, compositor. | Render UI, galleries, backgrounds, PDF |
| `ACT-10` | Windows Hello | «system» future | Planned biometric API. | Session quick unlock (not shipped) |

### 3.2 Actor generalizations

```text
ACT-02 Desktop Shell
  ├── ACT-02a Electron Shell
  └── ACT-02b Tauri Shell

ACT-03 File System
ACT-04 Dialog Service
  └── both are specializations of the operating-system boundary
```

### 3.3 Stakeholders

| Stakeholder | Interest |
|---|---|
| Vault Owner | Privacy, reliability, ease of use, recoverability |
| Maintainer | Security invariants, clean commits, test health |
| Contributor / agent | Clear module boundaries, hard rules, UI vocabulary |
| Security reviewer | Threat model, path trust, crypto correctness, audit findings |
| Future user | Portability, backup, Windows Hello convenience |

---

## 4. Use case model

### 4.1 System boundary and packages

System boundary: **My Vault desktop application**.

Use case packages:

| Package | Use cases |
|---|---|
| `PKG-UC-VAULT` Vault lifecycle | UC-01 … UC-12 |
| `PKG-UC-FILES` Files and media | UC-13 … UC-28 |
| `PKG-UC-JOURNAL` Journal and life | UC-29 … UC-39 |
| `PKG-UC-SECRETS` Secrets | UC-40 … UC-44 |
| `PKG-UC-GALLERY` Gallery | UC-45 … UC-48 |
| `PKG-UC-UX` Appearance and UX | UC-49 … UC-54 |
| `PKG-UC-SEC` Security services | UC-55 … UC-60 |

### 4.2 Use case catalogue

| ID | Use case | Primary actor | Goal | Includes / extends | Priority |
|---|---|---|---|---|---|
| `UC-01` | Create Vault | Owner | Start a new encrypted vault | Includes Generate Seed, Derive/Wrap, Write Empty Vault | P1 |
| `UC-02` | Open Vault | Owner | Load an existing `.cvault` | Includes UC-60 | P1 |
| `UC-03` | Unlock with Passphrase | Owner | Derive DEK and open the vault | Includes UC-55, Persist Cursor | P0 |
| `UC-04` | Recover with Seed | Owner | Unlock with the 12-word seed | Includes UC-55 | P0 |
| `UC-05` | Lock Vault | Owner | Drop keys and plaintext | Includes UC-56 | P0 |
| `UC-06` | Auto-Lock | Timer | Lock after inactivity | Extends UC-05 | P1 |
| `UC-07` | Change Passphrase | Owner | Re-wrap DEK under a new passphrase | Includes Verify Passphrase, Validate Seed, Re-wrap DEK | P0 |
| `UC-08` | Rotate Recovery Seed | Owner | Replace the 12-word seed | Includes Verify Passphrase, Generate Seed, Re-wrap DEK | P0 |
| `UC-09` | Back Up Vault | Owner | Copy the encrypted file | Includes UC-59 | P1 |
| `UC-10` | Reveal Vault File | Owner | Show the file in Explorer | — | P2 |
| `UC-11` | Forget Vault Path | Owner | Clear the remembered path | — | P2 |
| `UC-12` | Open Settings | Owner | Change app behavior | — | P1 |
| `UC-13` | Import Files via Dialog | Owner | Add files with source paths | Includes UC-15 (photos), UC-58, UC-59, Save; extended by UC-28 | P1 |
| `UC-14` | Import Files via Drag-and-Drop | Owner | Add dropped files | Includes UC-15 (photos), UC-58, Save | P1 |
| `UC-15` | Strip Photo EXIF | System | Remove metadata before encryption | — | P0 |
| `UC-16` | Search Files | Owner | Filter by decrypted filename | — | P1 |
| `UC-17` | Reorder Files | Owner | Change grid/file order | — | P2 |
| `UC-18` | Open Media Viewer | Owner | View an item | Includes UC-19, UC-20, UC-22, UC-23, UC-24 | P1 |
| `UC-19` | Navigate Viewer | Owner | Move to previous/next item | — | P1 |
| `UC-20` | Zoom/Pan Photo | Owner | Inspect a photo closely | — | P2 |
| `UC-21` | Toggle Fullscreen | Owner | Full-screen viewer | — | P2 |
| `UC-22` | Play/Pause Video | Owner | Watch a video | — | P1 |
| `UC-23` | Render PDF | System | Show PDF pages offline | — | P1 |
| `UC-24` | View Text Document | Owner | Read text files | — | P2 |
| `UC-25` | Export Decrypted Copy | Owner | Write a plaintext copy | Includes UC-59 | P1 |
| `UC-26` | Delete Item | Owner | Remove a record and its key | Includes Save | P0 |
| `UC-27` | Verify Imported Records | System | Prove the vault holds good copies | — | P1 |
| `UC-28` | Delete Originals | Owner | Remove source files after verified import | Includes UC-27, UC-59 | P2 |
| `UC-29` | Browse Journal Year | Owner | See a year of entries | Includes UC-34 | P1 |
| `UC-30` | Open Journal Day | Owner | Edit a day | — | P1 |
| `UC-31` | Save Journal Entry | Owner | Persist text and mood | Includes Encrypt, Save | P1 |
| `UC-32` | Set Mood | Owner | Mark a day’s mood | — | P2 |
| `UC-33` | Search Journal | Owner | Find text or mood | — | P2 |
| `UC-34` | View Streak | Owner | See consecutive journal days | — | P2 |
| `UC-35` | View Year Progress | Owner | See year percentage and weeks | — | P2 |
| `UC-36` | View Life in Weeks | Owner | See life calendar | — | P2 |
| `UC-37` | Set Life Data | Owner | Store DOB and expectancy | Includes Encrypt, Save | P1 |
| `UC-38` | Clear Life Data | Owner | Delete life record | Includes Save | P2 |
| `UC-39` | Export Journal Year | Owner | Write Markdown | Includes UC-59 | P2 |
| `UC-40` | Add/Edit Secret | Owner | Store a credential | Includes Encrypt, Save | P1 |
| `UC-41` | Delete Secret | Owner | Remove a credential | Includes Save | P0 |
| `UC-42` | Filter/Search Secrets | Owner | Narrow the secret list | — | P2 |
| `UC-43` | Reveal Secret | Owner | Peek at a masked value | — | P2 |
| `UC-44` | Copy Secret | Owner | Put a value on the clipboard | Includes UC-57 | P0 |
| `UC-45` | Toggle Gallery | Owner | Enter/exit full-screen gallery | — | P2 |
| `UC-46` | Choose Gallery Style | Owner | Pick phantom/phantom-v2/drift | — | P2 |
| `UC-47` | Adjust Gallery Grid | Owner | Set columns/rows/scale | — | P3 |
| `UC-48` | Open Item from Gallery | Owner | Jump from tile to viewer | Includes UC-18 | P1 |
| `UC-49` | Change Theme/Font | Owner | Change look | — | P2 |
| `UC-50` | Change Background | Owner | Pick animated/custom background | Includes UC-59 for custom file | P2 |
| `UC-51` | Change Motion | Owner | System/full/reduced motion | — | P2 |
| `UC-52` | Toggle Screenshot Shield | Owner | Blind capture tools | — | P2 |
| `UC-53` | Show Keyboard Shortcuts | Owner | See the shortcut map | — | P2 |
| `UC-54` | Window Controls | Owner | Minimize/maximize/close | — | P2 |
| `UC-55` | Tamper Check | System | Sample and verify records | Includes UC-56 on failure | P0 |
| `UC-56` | Wipe Plaintext on Lock | System | Remove keys/caches/DOM plaintext | — | P0 |
| `UC-57` | Clipboard Auto-Clear | System | Clear copied secrets after 30 s | — | P0 |
| `UC-58` | Enforce Size Limits | System | Refuse oversized imports/vaults | — | P0 |
| `UC-59` | Authorize Paths | System | Accept only dialog-minted paths | — | P0 |
| `UC-60` | Validate Vault Structure | System | Reject malformed/oversized containers | — | P0 |

### 4.3 Actor–use case associations

| Actor | Use cases |
|---|---|
| Vault Owner | UC-01 … UC-54 (all owner-facing) |
| Desktop Shell | UC-02, UC-09, UC-10, UC-11, UC-13, UC-25, UC-28, UC-44, UC-50, UC-52, UC-54, UC-57, UC-59 |
| File System | UC-01, UC-02, UC-09, UC-11, UC-13, UC-25, UC-28, UC-50, UC-60 |
| Dialog Service | UC-01, UC-02, UC-09, UC-13, UC-25, UC-28, UC-50 |
| WebCrypto | UC-01, UC-03, UC-04, UC-07, UC-08, UC-13, UC-14, UC-15, UC-25, UC-26, UC-31, UC-37, UC-40, UC-55 |
| PDF.js | UC-23 |
| Integrity Worker | UC-03, UC-04, UC-55 |
| Clipboard | UC-44, UC-57 |
| Display/GPU | UC-18, UC-20, UC-22, UC-23, UC-45, UC-46, UC-47, UC-50, UC-51 |
| Windows Hello (future) | Planned quick unlock |

### 4.4 Include, extend, and generalization relationships

#### Include

| Base use case | Included use case | Condition |
|---|---|---|
| UC-01 Create Vault | Generate 12-word seed | Always |
| UC-01 Create Vault | Derive KEK / wrap DEK | Always |
| UC-01 Create Vault | Write empty vault | Always |
| UC-02 Open Vault | Read manifest | Always |
| UC-02 Open Vault | UC-60 Validate Vault Structure | Always |
| UC-02 Open Vault | Index records (Electron) or parse full file (fallback) | Shell-dependent |
| UC-03 Unlock with Passphrase | Derive KEK / unwrap DEK | Always |
| UC-03 Unlock with Passphrase | UC-55 Tamper Check | Always |
| UC-03 Unlock with Passphrase | Persist integrity cursor | Always |
| UC-04 Recover with Seed | Validate BIP-39 checksum | Always |
| UC-04 Recover with Seed | UC-55 Tamper Check | Always |
| UC-05 Lock Vault | UC-56 Wipe Plaintext | Always |
| UC-07 Change Passphrase | Verify current passphrase | Always |
| UC-07 Change Passphrase | Validate seed | Always |
| UC-07 Change Passphrase | Re-wrap DEK | Always |
| UC-07 Change Passphrase | Save manifest | Always |
| UC-08 Rotate Recovery Seed | Verify passphrase | Always |
| UC-08 Rotate Recovery Seed | Generate seed | Always |
| UC-08 Rotate Recovery Seed | Re-wrap DEK | Always |
| UC-08 Rotate Recovery Seed | Save manifest after confirmation | Always |
| UC-09 Back Up Vault | UC-59 Authorize Paths | Always |
| UC-13 Import Files via Dialog | UC-15 Strip Photo EXIF | Photo MIME |
| UC-13 Import Files via Dialog | UC-58 Enforce Size Limits | Always |
| UC-13 Import Files via Dialog | UC-59 Authorize Paths | Always |
| UC-13 Import Files via Dialog | Save vault | After at least one record |
| UC-14 Import Files via Drag-and-Drop | UC-15 Strip Photo EXIF | Photo MIME |
| UC-14 Import Files via Drag-and-Drop | UC-58 Enforce Size Limits | Always |
| UC-14 Import Files via Drag-and-Drop | Save vault | After at least one record |
| UC-18 Open Media Viewer | UC-19 Navigate Viewer | Viewer open |
| UC-18 Open Media Viewer | UC-20 Zoom/Pan Photo | Photo kind |
| UC-18 Open Media Viewer | UC-22 Play/Pause Video | Video kind |
| UC-18 Open Media Viewer | UC-23 Render PDF | PDF MIME |
| UC-18 Open Media Viewer | UC-24 View Text Document | Text MIME |
| UC-25 Export Decrypted Copy | Decrypt item | Always |
| UC-25 Export Decrypted Copy | UC-59 Authorize Paths | Always |
| UC-26 Delete Item | Destroy wrapped item key | Always |
| UC-26 Delete Item | Save vault | Always |
| UC-27 Verify Imported Records | Re-read from disk | Always |
| UC-27 Verify Imported Records | Trial-decrypt every new record | Always |
| UC-28 Delete Originals | UC-27 Verify Imported Records | Always |
| UC-28 Delete Originals | UC-59 Authorize Paths | Always |
| UC-31 Save Journal Entry | Encrypt year blob | Always |
| UC-31 Save Journal Entry | Replace year record | Always |
| UC-31 Save Journal Entry | Save vault | Always |
| UC-37 Set Life Data | Encrypt life record | Always |
| UC-37 Set Life Data | Save vault | Always |
| UC-38 Clear Life Data | Save vault | Always |
| UC-40 Add/Edit Secret | Encrypt secret record | Always |
| UC-40 Add/Edit Secret | Save vault | Always |
| UC-41 Delete Secret | Save vault | Always |
| UC-44 Copy Secret | UC-57 Clipboard Auto-Clear | Always |
| UC-45 Toggle Gallery | Hydrate gallery thumbnails | On enter |
| UC-48 Open Item from Gallery | UC-18 Open Media Viewer | Always |
| UC-50 Change Background | UC-59 Authorize Paths | Custom image/video |
| UC-55 Tamper Check | Sample 3 records | Always |
| UC-55 Tamper Check | Decrypt payload and name | Per sampled record |
| UC-55 Tamper Check | UC-56 Wipe Plaintext | On failure |
| UC-60 Validate Vault Structure | Check magic/version/header/lengths/count | Always |

#### Extend

| Extending use case | Base use case | Extension point |
|---|---|---|
| UC-06 Auto-Lock | UC-05 Lock Vault | Idle timer expires |
| UC-28 Delete Originals | UC-13 Import Files via Dialog | After verified import |
| Show tamper warning | UC-03/UC-04 Unlock | Sampled record fails |
| Show save-failure warning | Any save | Write rejects |
| Offer recovery-seed fallback | UC-03 Unlock | User clicks “forgot passphrase” |
| Show gallery progress | UC-45 Toggle Gallery | Hydration takes time |

#### Generalization

```text
Unlock
  ├── Unlock with Passphrase (UC-03)
  └── Recover with Seed (UC-04)

Desktop Shell (ACT-02)
  ├── Electron Shell (ACT-02a)
  └── Tauri Shell (ACT-02b)

Media Item
  ├── Photo
  ├── Video
  ├── Document
  ├── PDF
  └── Text
```

### 4.5 Detailed core use cases

#### UC-01 Create Vault

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | “create a vault” on the welcome screen |
| Preconditions | Desktop bridge available; no vault loaded |
| Main flow | 1. Owner enters passphrase twice. 2. System scores passphrase; requires score ≥ 3. 3. Owner picks a folder. 4. System derives a 12-word BIP-39 seed. 5. System derives KEK_p and KEK_s with fresh salts. 6. System generates a 32-byte DEK and wraps it twice. 7. System imports the DEK as a non-extractable `pendingDek` and wipes the raw bytes. 8. System writes an empty `.cvault` with the manifest and adopts indexed I/O. 9. System shows the seed once. 10. Owner confirms saved; `pendingDek` becomes the session DEK and the unlocked screen opens. |
| Alternate flows | A1 weak passphrase → error, stay on create. A2 mismatch → error, shake confirmation. A3 folder canceled → stay. A4 vault already exists → error, suggest open. A5 write failure → error, stay. |
| Postconditions | `.cvault` exists; manifest has `wrap`, `seedWrap`, `vaultId`, `tamperIdx=0`, `prefs`; DEK only in memory; seed shown once. |
| Includes | Generate seed, derive KEK, wrap DEK, write vault |
| Source | `handleCreate`, `handleSeedDone`, `createVault` |

#### UC-03 Unlock with Passphrase

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | Submit passphrase on locked screen |
| Preconditions | Vault metadata loaded; not already unlocking |
| Main flow | 1. Owner submits passphrase. 2. Renderer derives KEK with PBKDF2 600k and manifest salt. 3. Renderer unwraps DEK. 4. Renderer imports DEK as non-extractable AES key. 5. Renderer samples up to 3 records round-robin. 6. For each, unwrap item key and decrypt name + payload. 7. On success, persist new `tamperIdx` through `saveManifest()` (indexed save on Electron; full save if a legacy life migration added a record; header-only fallback without a store token). 8. Renderer sets `unlocked=true`, renders grid, shows unlocked screen. |
| Alternate flows | A1 incorrect passphrase → “Incorrect passphrase. Please try again.”, stay locked. A2 tamper → show warning, stay locked, do not persist unlock. A3 save failure → stay locked, error. A4 lock during unlock → abort, discard result. A5 worker timeout → error, stay locked. |
| Postconditions | DEK in memory; caches empty until used; cursor advanced; unlocked screen. |
| Includes | Tamper check, persist cursor |
| Source | `handleUnlock`, `unlockWithPass`, `enterWithDek` |

#### UC-13 Import Files via Dialog

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | “+ add files” or `Ctrl+I` |
| Preconditions | Unlocked; DEK present; bridge exposes `pickFiles` |
| Main flow | 1. Shell dialog returns real paths and records them as allowed imports. 2. For each path: get size; check per-file 2 GiB limit; check vault capacity. 3. Read bytes. 4. If image: re-encode through canvas to JPEG (EXIF strip). 5. Generate item key; encrypt name and payload; wrap item key under DEK. 6. Append record; update size projection. 7. Save vault. 8. Render grid. 9. If paths exist and originals mode is “delete”, verify records from disk, then offer deletion. |
| Alternate flows | A1 file unreadable → skip, count. A2 file > 2 GiB → skip, toast. A3 capacity exceeded → skip, keep original. A4 save failure → toast, changes not saved. A5 lock mid-import → abort before committing later files. |
| Postconditions | New records encrypted in vault; names searchable; originals optionally offered for deletion. |
| Includes | Strip EXIF, size limits, save |
| Source | `addFilesViaDialog`, `handleFiles`, `encryptFile` |

#### UC-18 Open Media Viewer

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | Click a grid cell or gallery tile |
| Preconditions | Unlocked; item is a file kind (not journal/secret/life) |
| Main flow | 1. Resolve record by id. 2. Increment viewer sequence. 3. Show overlay, reset zoom, clear previous media. 4. Unwrap item key. 5. Decrypt name and show title/date/mime/size. 6. Branch by kind: photo → decrypt bytes → blob URL → `<img>`; video → decrypt → blob URL → `<video>`; PDF → pdf.js canvas; text → decode first 200 KiB; other doc → icon + metadata. 7. Release previous viewer URL. |
| Alternate flows | A1 decrypt failure → error message, delete still available. A2 lock/navigation before decrypt completes → discard. A3 PDF load failure → close PDF, show error. |
| Postconditions | Viewer open; one full-size object URL alive; chrome auto-hides after 2.5 s. |
| Includes | Navigate, zoom, video, PDF, text |
| Source | `openItem`, `openPdf`, `releaseViewerUrl` |

#### UC-25 Export Decrypted Copy

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | Export button in viewer or `Ctrl+E` |
| Preconditions | Unlocked; current item is a file |
| Main flow | 1. Save dialog returns destination. 2. Unwrap item key. 3. Decrypt payload. 4. Write plaintext bytes to destination. 5. Zero plaintext buffer. 6. Toast success. |
| Alternate flows | A1 dialog canceled → no-op. A2 write failure → error toast. A3 lock during decrypt → abort. |
| Postconditions | One plaintext file exists outside the vault, by explicit user action. |
| Includes | Authorize path, decrypt |
| Source | `handleExport`, `vault:saveFileAs`, `vault:writeFile` |

#### UC-26 Delete Item

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | Delete button or `Delete` key |
| Preconditions | Unlocked; current item exists |
| Main flow | 1. First click arms the delete button (“click again to delete”); it auto-disarms after 4 s. 2. Second click removes the record from `state.items`. 3. Close the PDF document if open. 4. Save vault. 5. Render grid; close viewer; toast. |
| Alternate flows | A1 no second click within 4 s → disarm, nothing deleted. A2 save failure → record is already gone from memory, disk unchanged; save-writer error toast. |
| Postconditions | Record and wrapped item key gone; cryptographic delete. |
| Includes | Save |
| Source | `handleDelete` |

#### UC-31 Save Journal Entry

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | “save entry” or `Ctrl+S`/`Ctrl+Enter` |
| Preconditions | Unlocked; journal year loaded |
| Main flow | 1. Determine date key (selected or today). 2. Read text and mood. 3. If empty text and no mood, delete day; else set `{text, mood, updatedAt}`. 4. Serialize year blob. 5. Encrypt new year record. 6. Replace old year record only after encryption. 7. Save vault. 8. Update cache and re-render. |
| Alternate flows | A1 empty entry → day removed. A2 lock after encrypt → abort before swap. A3 save failure → toast. |
| Postconditions | One journal record per year; old ciphertext/key gone. |
| Includes | Encrypt, save |
| Source | `saveJournalEntry` |

#### UC-40 Add/Edit Secret

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | “save secret” or Enter in form |
| Preconditions | Unlocked |
| Main flow | 1. Read label, category, username, secret, URL, notes. 2. Require label; require secret unless category `note`. 3. Build JSON payload. 4. Encrypt as `kind=secret` record. 5. If editing, remove old record and cache entry. 6. Append new record; update cache. 7. Save; clear form; re-render. |
| Alternate flows | A1 missing label/secret → toast, focus field. A2 lock after encrypt → abort. |
| Postconditions | One encrypted secret record; masked list row. |
| Includes | Encrypt, save |
| Source | `saveSecret` |

#### UC-44 Copy Secret

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | Copy button on a secret row |
| Preconditions | Electron bridge exposes `copySecret`; secret value exists |
| Main flow | 1. Renderer calls `clip:copySecret`. 2. Main writes clipboard, stores SHA-256 digest, starts 30 s timer. 3. On expiry, read clipboard; if digest matches, clear. 4. On lock/quit, attempt clear. 5. If clipboard busy, retry up to 60 times at 1 s. |
| Alternate flows | A1 newer text copied → preserve it. A2 non-Electron → toast “desktop only”. A3 retry exhausted → keep digest for later lock/quit attempt. |
| Postconditions | Clipboard cleared unless replaced by newer text. |
| Includes | Clipboard auto-clear |
| Source | `copyWithClear`, `main.js` clipboard block |

#### UC-28 Delete Originals

| Field | Detail |
|---|---|
| Actor | Vault Owner |
| Trigger | After verified import, with originals mode “delete” |
| Preconditions | Imported this session; vault saved; verification passed |
| Main flow | 1. Shell shows confirm dialog listing files. 2. If confirmed, main stores normalized single-use set. 3. Renderer calls delete with paths. 4. Main intersects with confirmed set, burns it. 5. Delete each file; refuse vault file; collect results. 6. Show per-file report. |
| Alternate flows | A1 canceled → no deletion. A2 file already gone → “already gone”. A3 delete fails → kept with reason. A4 path is vault → refused. |
| Postconditions | Originals removed; permanent; no recycle bin. |
| Includes | Verify imported records, authorize paths |
| Source | `maybeOfferOriginalsDelete`, `vault:confirmDeleteOriginals`, `vault:deleteOriginals` |

### 4.6 Use case diagram notes

- Draw the system boundary as a rectangle labeled **My Vault**.
- Put the Vault Owner on the left; system actors on the right.
- Group use cases into the seven packages in §4.1.
- Show `«include»` as dashed arrows from base to included use case.
- Show `«extend»` as dashed arrows from extending to base, with extension-point notes.
- Show actor generalization for Electron/Tauri and for Unlock variants.
- Do not draw UC-55 … UC-60 as user-initiated; mark them `«system»`.

Rendered goal-level diagrams live in [`diagrams/use-cases/`](diagrams/use-cases/README.md). They cover the 52 owner-facing goals among UC-01–UC-54, fold UC-15, UC-27, and UC-55–UC-60 into their base flows, and render the conditional viewer variants as `«extend»` because UML `include` is unconditional. The catalogue in §4.2 remains the authoritative granular list; the diagrams are a readable view of it.

## 5. Class model — domain

### 5.1 Domain package layout

| Package | Contents | Source |
|---|---|---|
| `PKG-DOM` Domain | Vault aggregate, manifest, records, payloads, value types | `vault-crypto.mjs`, `container.mjs`, `journal.mjs`, `renderer.js` |
| `PKG-CRYPTO` Cryptography | Key derivation, wrapping, content encryption, seed, tamper sampling | `vault-crypto.mjs` |
| `PKG-JOURNAL` Journal domain | Year blob, day entry, calendar geometry, streaks, export | `journal.mjs` |
| `PKG-FORMAT` Container | Serialize/parse the `.cvault` byte stream | `container.mjs` |
| `PKG-STORE` Persistence | Indexed open, chunk reads, atomic streamed save | `vault-store.js`, `vault-header.js` |
| `PKG-UI` Presentation | Screens, grids, viewer, settings, galleries | `index.html`, `renderer.js` |
| `PKG-SHELL` Host | Electron main/preload, Tauri backend/bridge | `main.js`, `preload.js`, `lib.rs`, `tauri-bridge.js` |

### 5.2 Class catalogue

| ID | Class | Stereotype | Responsibility | Source |
|---|---|---|---|---|
| `CLS-01` | `Vault` | «aggregate root» | Owns one unlocked vault session: path, manifest, DEK, ordered records | `renderer.js` `state` |
| `CLS-02` | `VaultManifest` | «data» | Header: version, KDF cost, vault id, wrapped keys, cursor, prefs | `vault-crypto.mjs` `createVault` |
| `CLS-03` | `VaultPreferences` | «data» | Plaintext UI preferences stored in the manifest | `vault-crypto.mjs`, `renderer.js` |
| `CLS-04` | `WrappedKey` | «data, abstract» | Base for a wrapped 32-byte key: IV + ciphertext (+ salt for KEK wraps) | `vault-crypto.mjs` `vaultWrap` |
| `CLS-05` | `PassphraseWrap` | «data» | DEK wrapped by the passphrase KEK | `manifest.wrap` |
| `CLS-06` | `SeedWrap` | «data» | DEK wrapped by the BIP-39 seed KEK | `manifest.seedWrap` |
| `CLS-07` | `ItemKeyWrap` | «data» | Per-record item key wrapped by the DEK | `wrapItemKey` |
| `CLS-08` | `VaultRecord` | «record, abstract» | Common encrypted record shape | `encryptFile` |
| `CLS-09` | `PhotoRecord` | «record» | EXIF-stripped JPEG payload | `encryptFile('photo', …)` |
| `CLS-10` | `VideoRecord` | «record» | Original video bytes | `encryptFile('video', …)` |
| `CLS-11` | `DocRecord` | «record» | Original document/PDF/text bytes | `encryptFile('doc', …)` |
| `CLS-12` | `JournalRecord` | «record» | One encrypted journal year | `encryptFile('journal', …)` |
| `CLS-13` | `SecretRecord` | «record» | One encrypted secret payload | `encryptFile('secret', …)` |
| `CLS-14` | `LifeRecord` | «record» | One encrypted life-data payload | `encryptFile('life', …)` |
| `CLS-15` | `JournalYear` | «data» | Decrypted year blob `{v, year, days}` | `journal.mjs` `emptyYear` |
| `CLS-16` | `JournalDay` | «data» | One day `{text, mood, updatedAt}` | `journal.mjs`, `saveJournalEntry` |
| `CLS-17` | `SecretPayload` | «data» | `{label, category, username, secret, url, notes, updatedAt}` | `saveSecret` |
| `CLS-18` | `LifePayload` | «data» | `{dob, expectancy}` | `saveLifeData` |
| `CLS-19` | `VaultSession` | «controller» | Runtime session: caches, viewer, gallery, pending work, idle timer | `renderer.js` `state` |
| `CLS-20` | `OriginalFile` | «data» | A source file imported this session, eligible for deletion | `state.pendingOriginals` |
| `CLS-21` | `IntegrityResult` | «data» | `{tampered, tamperIdx}` from a sample | `tamperSample` |
| `CLS-22` | `SaveResult` | «data» | `{token?, byteLength}` from a save | `vault-store.js` |
| `CLS-23` | `VaultError` | «exception» | Typed failure: invalid, changed, forbidden, too large, session ended | `vault-store.js`, `main.js`, `record-access.mjs` |

### 5.3 `CLS-01 Vault`

| Feature | Detail |
|---|---|
| Attributes | `path: String [0..1]`; `manifest: VaultManifest [0..1]`; `dek: CryptoKey [0..1]`; `items: VaultRecord [0..*] {ordered, unique id}`; `unlocked: Boolean`; `loading: Boolean`; `storeToken: String [0..1]`; `sessionId: Integer`; `byteLength: Integer {derived}`; `recordCount: Integer {derived}` |
| Operations | `create(passphrase, seedPhrase): VaultManifest`; `open(path): VaultManifest`; `unlockWithPassphrase(passphrase): Boolean`; `unlockWithSeed(phrase): Boolean`; `enterWithDek(dek): void`; `save(): SaveResult`; `saveManifest(): SaveResult`; `lock(): void`; `importFile(file, sourcePath?): VaultRecord`; `encryptRecord(kind, mime, name, bytes): VaultRecord`; `decryptRecord(record): Bytes`; `deleteRecord(id): void`; `verifySample(): IntegrityResult`; `verifyRecordFromDisk(record): Boolean`; `exportRecord(id, destination): void` |
| State | `path = null` and `manifest = null` when no vault; `dek = null` when locked; `sessionId` increments on every lock/load to invalidate async work |
| Invariants | `dek ≠ null ⇒ unlocked = true`; `unlocked = false ⇒ dek = null`; every `items.id` unique; at most one `LifeRecord`; at most one `JournalRecord` per `year`; `storeToken ≠ null` only for an open indexed session |
| Associations | 1 — 1 `VaultManifest`; 1 — * `VaultRecord`; 1 — 0..1 `VaultSession`; 1 — 0..1 `LifeRecord`; 1 — * `JournalRecord` (unique year) |
| Source | `state`, `tryLoad`, `enterWithDek`, `lock`, `saveVault`, `encryptFile` |

### 5.4 `CLS-02 VaultManifest`

| Feature | Detail |
|---|---|
| Attributes | `v: Integer = 1`; `createdAt: EpochMillis`; `iters: Integer = 600000`; `vaultId: Hex16`; `wrap: PassphraseWrap`; `seedWrap: SeedWrap`; `tamperIdx: Integer ≥ 0`; `prefs: VaultPreferences` |
| Operations | `toJSON(): Object`; `fromJSON(object): VaultManifest`; `advanceCursor(count): Integer` |
| Invariants | `wrap` and `seedWrap` must unwrap to the same 32-byte DEK; `iters ≥ 600000`; `prefs` contains no PII; `vaultId` is 16 lowercase hex chars |
| Notes | Header JSON is plaintext. Confidentiality comes only from the wrapped keys and encrypted records. `prefs` is deliberately plaintext so it travels with the vault. |
| Source | `createVault`, `container.mjs` header, `vault-store.js` `indexFile` |

### 5.5 `CLS-03 VaultPreferences`

| Attribute | Type | Default | Range | Plaintext? |
|---|---|---|---|---|
| `galleryStyle` | `GalleryStyle` | `phantom` | phantom, phantom-v2, drift | Yes |
| `pgCols` | `Integer` | `5` | 1..16 | Yes |
| `pgRows` | `Integer` | `0` (auto) | 0..30 | Yes |
| `pgScale` | `Real` | `1.0` | 0.5..2.5 | Yes |

Operations: `normalize(): VaultPreferences` clamps values; `toJSON()`. Invariant: never stores filenames, journal text, secret values, or life data.

### 5.6 `CLS-04` … `CLS-07` wrapped-key classes

| Class | Attributes | Invariants |
|---|---|---|
| `CLS-04 WrappedKey` «abstract» | `iv: Base64` (12 bytes); `data: Base64` (AES-GCM ciphertext + 16-byte tag) | `iv` unique per wrap; `data` decrypts only under the intended KEK/DEK |
| `CLS-05 PassphraseWrap` | `salt: Base64` (16 bytes); `iv`; `data` | Salt fresh at create and at every passphrase change |
| `CLS-06 SeedWrap` | `salt: Base64` (16 bytes); `iv`; `data` | Salt fresh at create and at every seed rotation |
| `CLS-07 ItemKeyWrap` | `iv: Base64`; `key: Base64` (field name `itemKey` on the record) | No salt; one fresh wrap per record; destroyed with the record |

Composition: `VaultManifest ◆— 1 PassphraseWrap`, `VaultManifest ◆— 1 SeedWrap`, `VaultRecord ◆— 1 ItemKeyWrap`.

### 5.7 `CLS-08 VaultRecord` and subclasses

#### Common attributes

| Attribute | Type | Encrypted? | Notes |
|---|---|---|---|
| `id` | `RecordId` | No | Prefix + 16 hex chars; prefix identifies kind |
| `kind` | `RecordKind` | No | `photo`, `video`, `doc`, `journal`, `secret`, `life` |
| `mime` | `MimeType` | No | Real MIME; `image/jpeg` for photos |
| `size` | `Integer` | No | Plaintext byte length of the payload |
| `createdAt` | `EpochMillis` | No | Creation/import time |
| `nameIv` | `Base64` | No | IV for the encrypted name |
| `name` | `Base64` | Yes | AES-GCM ciphertext of the display name |
| `iv` | `Base64` | No | IV for the item-key wrap |
| `itemKey` | `Base64` | Yes | Item key wrapped by the DEK |
| `photoIv` | `Base64` | No | IV for the payload (legacy field name) |
| `photoLen` | `Integer` | No | Ciphertext length; must match payload bytes |
| `photo` | `Bytes [0..1]` | Yes | Transient ciphertext; omitted from indexed metadata; dropped after a committed indexed save |
| `year` | `Integer [0..1]` | No | Journal only |
| `displayName` | `String {derived}` | — | `decText(itemKey, {nameIv, name})` |

#### Subclasses

| Class | `kind` | ID prefix | Payload plaintext | Extra constraints |
|---|---|---|---|---|
| `CLS-09 PhotoRecord` | `photo` | `p` | JPEG bytes after canvas re-encode | `mime = image/jpeg`; EXIF/GPS removed |
| `CLS-10 VideoRecord` | `video` | `v` | Original video bytes | No transcoding; 2 GiB import cap |
| `CLS-11 DocRecord` | `doc` | `d` | Original document/PDF/text bytes | No conversion; preview is read-only |
| `CLS-12 JournalRecord` | `journal` | `j` | UTF-8 `JournalYear` JSON | `year` required; one record per year; name is the year string |
| `CLS-13 SecretRecord` | `secret` | `d` | UTF-8 `SecretPayload` JSON | `mime = application/x-vault-secret`; name is the label |
| `CLS-14 LifeRecord` | `life` | `l` | UTF-8 `LifePayload` JSON | `mime = application/x-vault-life`; name `__life__`; at most one |

Note: `doc` and `secret` share the `d` ID prefix; the `kind` field, not the prefix, disambiguates them.

Operations on `VaultRecord`:

- `unwrapItemKey(dek): CryptoKey` — decrypts `itemKey` under the DEK, imports a non-extractable AES key, wipes raw bytes.
- `decryptName(itemKey): String`.
- `decryptPayload(itemKey): Bytes` — uses `photoIv` and `photo`/chunked disk bytes.
- `ciphertextLength(): Integer`.
- `isFileKind(): Boolean` — excludes journal, secret, life.

Invariants:

- `id` starts with the prefix for `kind`.
- `photoLen = ciphertext byte length` when `photo` is present.
- `itemKey` is unique per record; deleting the record deletes the only wrapped copy.
- `name` and `photo` never appear as plaintext in the container.
- `size` equals the decrypted payload length; verification checks this.
- A record with `kind=journal` has `year`; no other kind has `year`.

### 5.8 `CLS-15 JournalYear` and `CLS-16 JournalDay`

| Class | Attributes | Operations | Invariants |
|---|---|---|---|
| `CLS-15 JournalYear` | `v: Integer = 1`; `year: Integer`; `days: Map<DateKey, JournalDay>` | `parse(json): JournalYear`; `serialize(): String`; `sortedKeys(): DateKey[*]`; `search(query): DateKey[*]`; `streak(): Integer`; `toMarkdown(fmtDay): String` | `year` matches every key prefix; empty year is valid; unknown fields tolerated |
| `CLS-16 JournalDay` | `text: String`; `mood: Mood | ''`; `updatedAt: EpochMillis` | `wordCount(): Integer`; `growthStage(): Integer 0..4`; `isBlank(): Boolean` | `text` trimmed; blank text + no mood deletes the day; mood from the fixed set or empty |

Derived geometry helpers (pure functions in `PKG-JOURNAL`): `yearGrid(year, cols=7)`, `monthCells(year, month)`, `calcStreak(keys)`, `pickDoodle(stage, mood, seed)`.

### 5.9 `CLS-17 SecretPayload`

| Attribute | Type | Required | Notes |
|---|---|---|---|
| `label` | `String` | Yes | Shown in the list; encrypted record name |
| `category` | `SecretCategory` | Yes | Defaults to `login` |
| `username` | `String` | No | Username, phone, or identifier |
| `secret` | `String` | Yes unless `category=note` | Password, token, key, or number |
| `url` | `String` | No | Optional link |
| `notes` | `String` | No | Free text |
| `updatedAt` | `EpochMillis` | Yes | Set on save |

Operations: `validate(): ValidationResult`; `toJSON()`; `fromJSON(object): SecretPayload`. Invariants: unknown categories fall back to `login`; fields coerced to strings; no plaintext persistence.

### 5.10 `CLS-18 LifePayload`

| Attribute | Type | Range | Default |
|---|---|---|---|
| `dob` | `DateKey` (`YYYY-MM-DD`) | Valid calendar date | — |
| `expectancy` | `Integer` | 1..130 | 90 |

Operations: `validate(): Boolean`; `weeksLived(today): Integer`; `weeksRemaining(today): Integer`; `toJSON()`. Invariant: only one `LifeRecord` may exist; saving replaces the previous record and destroys its key.

### 5.11 `CLS-19 VaultSession`

| Feature | Detail |
|---|---|
| Attributes | `idleTimer: Timer [0..1]`; `urls: Set<ObjectURL>`; `thumbCache: Map<RecordId, ObjectURL>`; `nameCache: Map<RecordId, String>`; `journalCache: Map<Integer, JournalYear>`; `secretsCache: Map<RecordId, SecretPayload>`; `lifeCache: LifePayload [0..1]`; `viewer: ViewerState [0..1]`; `gallery: GalleryController [0..1]`; `newIds: Set<RecordId>`; `pendingOriginals: OriginalFile[*]` |
| Operations | `activate(sessionId)`; `isActive(sessionId): Boolean`; `wipe(): void`; `registerUrl(url)`; `releaseUrls()`; `cacheName(id, name)`; `cacheThumb(id, url)`; `resetIdle()` |
| Invariants | All caches are memory-only; `wipe()` clears every map/set and revokes every object URL; no cache survives `lock()`; no cache is written to disk or `localStorage` |
| Source | `state`, `lock()`, `sessionActive` |

### 5.12 `CLS-20 OriginalFile`

| Attribute | Type | Notes |
|---|---|---|
| `id` | `RecordId` | Record created from this file |
| `path` | `String` | Real disk path, dialog-minted only |
| `name` | `String` | Display name for the confirmation dialog |

Invariant: only files imported through the dialog flow have a path; drag-and-drop imports never enter this collection. Cleared on lock and after deletion.

### 5.13 Enumerations

| Enum | Literals | Default | Stored in |
|---|---|---|---|
| `RecordKind` | `photo`, `video`, `doc`, `journal`, `secret`, `life` | — | Record `kind` |
| `SecretCategory` | `login`, `api`, `ssh`, `phone`, `card`, `note` | `login` | Secret payload |
| `Mood` | `growing`, `blooming`, `sunny`, `rainy`, `quiet`, `loving` | `''` | Journal day |
| `GalleryStyle` | `phantom`, `phantom-v2`, `drift` | `phantom` | Manifest prefs |
| `Theme` | `cream`, `mono` | `cream` | `localStorage` |
| `FontChoice` | `default`, `cormorant`, `dm-serif`, `jetbrains` | `default` | `localStorage` |
| `BackgroundChoice` | `wormhole`, `particles`, `image`, `video` | `wormhole` | `localStorage` |
| `MotionChoice` | `system`, `full`, `reduced` | `system` | `localStorage` |
| `OriginalsMode` | `keep`, `delete` | `keep` | `localStorage` |
| `UnlockMethod` | `passphrase`, `seed` | — | Transient |
| `ShellKind` | `electron`, `tauri`, `browser` | detected | Transient |
| `VaultState` | `no-vault`, `loading`, `locked`, `unlocking`, `unlocked`, `saving`, `error` | `no-vault` | Transient |

### 5.14 Value types

| Type | Definition | Validation |
|---|---|---|
| `RecordId` | `[pvdjl][0-9a-f]{16}` | Prefix matches kind; 17 chars total |
| `VaultId` | 16 lowercase hex chars | Generated by `vaultRandId` |
| `Base64` | Standard base64 string | Decodes without error |
| `EpochMillis` | Integer milliseconds since Unix epoch | `Number.isSafeInteger` |
| `DateKey` | `YYYY-MM-DD`, local calendar date | Regex + real calendar date |
| `MimeType` | Lowercase `type/subtype` | Non-empty string |
| `CryptoKey` | WebCrypto `CryptoKey` | `extractable = false`, usages `encrypt`,`decrypt` |
| `Bytes` | `Uint8Array` | Byte length matches `photoLen` |
| `Hex16` | 16 hex chars | Lowercase |

### 5.15 Domain relationships

```text
Vault (1) ◆── (1) VaultManifest
VaultManifest (1) ◆── (1) PassphraseWrap
VaultManifest (1) ◆── (1) SeedWrap
VaultManifest (1) ◆── (1) VaultPreferences
Vault (1) ◆── (0..*) VaultRecord
VaultRecord (1) ◆── (1) ItemKeyWrap
VaultRecord (1) ◆── (1) EncryptedName
VaultRecord (1) ◆── (0..1) EncryptedPayload

VaultRecord △── PhotoRecord
VaultRecord △── VideoRecord
VaultRecord △── DocRecord
VaultRecord △── JournalRecord
VaultRecord △── SecretRecord
VaultRecord △── LifeRecord

JournalRecord (1) ◇── (1) JournalYear        [decrypted transient]
JournalYear (1) ◆── (0..*) JournalDay
SecretRecord (1) ◇── (1) SecretPayload       [decrypted transient]
LifeRecord (1) ◇── (1) LifePayload           [decrypted transient]

Vault (1) ◆── (0..1) VaultSession
VaultSession (1) ◆── (0..*) OriginalFile
VaultSession (1) ◆── (0..1) ViewerState
VaultSession (1) ◆── (0..1) GalleryController
```

Multiplicity notes for the diagram author:

- Draw `VaultRecord` as an abstract class with six concrete subclasses.
- Draw `ItemKeyWrap` as a composition with a filled diamond on `VaultRecord`, because the key dies with the record.
- Draw `JournalYear`, `SecretPayload`, and `LifePayload` as transient decrypted objects with a dashed dependency from the record, not as stored children.
- Put the `{unique}` constraint on `Vault.items.id`.
- Put `{at most one}` on `Vault.lifeRecord` and `{one per year}` on `Vault.journalRecords`.
- Put the plaintext note on `VaultManifest.prefs`.

### 5.16 Domain constraints

| ID | Constraint | Enforcement |
|---|---|---|
| `CON-DOM-01` | Every record id is unique. | `vault-store.js` rejects duplicates on index/save; renderer appends unique random ids |
| `CON-DOM-02` | At most one life record. | `saveLifeData` filters `kind !== 'life'` before append |
| `CON-DOM-03` | At most one journal record per year. | `saveJournalEntry` filters the same `year` before append |
| `CON-DOM-04` | Deleting a record destroys its item key. | Record and `itemKey` removed together; no key escrow |
| `CON-DOM-05` | Journal day keys belong to the record’s year. | `saveJournalEntry` derives `year` from the selected key; `yearKey` helper |
| `CON-DOM-06` | Life expectancy is 1..130, default 90. | `saveLifeData`, `getLifeData` clamp |
| `CON-DOM-07` | Secret label required; secret required except `note`. | `saveSecret` validation |
| `CON-DOM-08` | Photos are JPEG after re-encode. | `stripExif` + `encryptFile('photo', 'image/jpeg', …)` |
| `CON-DOM-09` | Manifest prefs contain no PII. | Code review invariant; only four UI fields written |
| `CON-DOM-10` | Record order is display order and is persisted. | `state.items` array order serialized as record order |

### 5.17 Domain class diagram notes

- Place `Vault` at the top center; `VaultManifest` and `VaultPreferences` to its right; `VaultRecord` hierarchy below.
- Show `WrappedKey` as an abstract superclass of `PassphraseWrap`, `SeedWrap`, `ItemKeyWrap`.
- Show `VaultSession` as a separate runtime class, not part of the persisted model; tint it grey.
- Show decrypted payload classes (`JournalYear`, `SecretPayload`, `LifePayload`) with a «transient» stereotype.
- Attach notes: “DEK never leaves memory as extractable bytes”, “item key wrap is the delete unit”, “prefs are plaintext by design”.
- Do not draw a `User` class; the app has no accounts and no user record.

---

## 6. Class model — modules and interfaces

### 6.1 Module catalogue

ID prefixes used in this section: `MOD-*` module, `INT-*` interface, `UI-*` UI controller.

| ID | Module | Stereotype | Responsibility | Key exports | Depends on | Source |
|---|---|---|---|---|---|---|
| `MOD-01` | `vault-crypto.mjs` | «module» | Pure crypto core: constants, base64, ids, wipe, passphrase score, PBKDF2, wrap/unwrap, BIP-39, create/unlock, change pass/rotate seed, item keys, text/bytes encryption, tamper sample | `VAULT_ITERS`, `VAULT_FILE_MAGIC`, `VAULT_FILE_VERSION`, `createVault`, `unlockWithPass`, `unlockWithSeed`, `changePass`, `rotateSeed`, `wrapItemKey`, `unwrapItemKey`, `encText`, `decText`, `encBytes`, `decBytes`, `tamperSample`, `bip39Generate`, `bip39Validate`, `vaultPassScore`, `vaultWipeRaw`, `vaultRandId`, `bufToB64`, `b64ToBuf`, `vaultImportAESKey` | `bip39-words.mjs`, WebCrypto | `src/vault-crypto.mjs` |
| `MOD-02` | `container.mjs` | «module» | Serialize/parse the single-file container; enforce 100k record cap | `MAX_RECORDS`, `serializeVault`, `parseVault` | `vault-crypto.mjs` constants | `src/container.mjs` |
| `MOD-03` | `journal.mjs` | «module» | DOM-free journal domain: date keys, year blob, streaks, growth stages, grids, search, Markdown export | `dateKey`, `todayKey`, `yearKey`, `yearOf`, `emptyYear`, `parseYearJSON`, `serializeYear`, `calcStreak`, `entryWordCount`, `growthStage`, `sortedDayKeys`, `isLeapYear`, `yearGrid`, `DOODLE_VARIANTS`, `pickDoodle`, `searchYear`, `monthCells`, `exportYearMarkdown` | none | `src/journal.mjs` |
| `MOD-04` | `record-access.mjs` | «module» | Chunked record reads (4 MiB) and indexed tamper sampling one record at a time | `readRecordBytes`, `checkIndexedIntegrity` | `vault-crypto.mjs` | `src/record-access.mjs` |
| `MOD-05` | `save-writer.mjs` | «module» | Ordered save queue; a failed save does not block later saves | `createSaveWriter` | none | `src/save-writer.mjs` |
| `MOD-06` | `thumbnail-queue.mjs` | «module» | Shared concurrency budget for grid and gallery thumbnails | `createThumbnailQueue` | none | `src/thumbnail-queue.mjs` |
| `MOD-07` | `integrity-client.mjs` | «module» | Spawn a short-lived worker per sampled record, relay chunk reads, 60 s timeout, abort on session end | `verifyRecordInWorker` | `integrity-worker.mjs` (URL) | `src/integrity-client.mjs` |
| `MOD-08` | `integrity-worker.mjs` | «worker» | Verify one record’s name + payload inside a worker; no UI-isolate plaintext | worker entry | `record-access.mjs`, `vault-crypto.mjs` | `src/integrity-worker.mjs` |
| `MOD-09` | `vault-limits.mjs` | «module» | Size limits and serialized-size preflight | `MAX_VAULT_BYTES`, `WARN_VAULT_BYTES`, `READ_FILE_LIMIT`, `vaultByteLength`, `importFits` | none | `src/vault-limits.mjs` |
| `MOD-10` | `renderer.js` | «controller module» | All UI behavior: auth, grid, viewer, journal, secrets, gallery, settings, backgrounds, shortcuts | boot wiring, internal controllers | all `src/*.mjs`, galleries, backgrounds, `window.vaultAPI` | `src/renderer.js` |
| `MOD-11` | `index.html` | «UI document» | Screens, panes, overlays, forms, settings markup | DOM ids | CSS, renderer | `src/index.html` |
| `MOD-12` | `styles.css` | «UI stylesheet» | Themes, layout, motion, galleries, viewer | CSS tokens | fonts | `src/styles.css` |
| `MOD-13` | `tauri-bridge.js` | «adapter» | Define `window.vaultAPI` over Tauri `invoke`; base64 binary transport | `window.vaultAPI` | `window.__TAURI__` | `src/tauri-bridge.js` |
| `MOD-14` | `main.js` | «shell» | Electron main: window, `app://`, CSP, 31 IPC handlers, trusted paths, clipboard expiry, shield | IPC handlers | `vault-store.js`, `vault-header.js`, Electron | `main.js` |
| `MOD-15` | `preload.js` | «bridge» | Expose the Electron `vaultAPI` through `contextBridge` | `window.vaultAPI` | Electron IPC | `preload.js` |
| `MOD-16` | `vault-store.js` | «module» | Indexed open, bounded chunk reads, atomic streamed save with fingerprint checks | `createVaultStore`, `CHUNK_BYTES` | Node `fs`, `crypto` | `vault-store.js` |
| `MOD-17` | `vault-header.js` | «module» | Replace the manifest without rewriting payloads | `writeManifestAtomic` | Node `fs` | `vault-header.js` |
| `MOD-18` | `server.mjs` | «dev tool» | Local static server with CSP for browser preview | HTTP server | Node `http` | `server.mjs` |
| `MOD-19` | `lib.rs` | «shell» | Tauri Rust backend: 13 commands, trusted path state, atomic writes, settings | Tauri commands | Tauri plugins | `src-tauri/src/lib.rs` |
| `MOD-20` | `phantom-gallery.mjs` | «UI component» | Curved phantom wall gallery | `createPhantomGallery` | canvas/DOM | `src/phantom-gallery.mjs` |
| `MOD-21` | `phantom-gallery-v2.mjs` | «UI component» | Grid wall with hold-zoom, drag inertia, parallax | `createPhantomGalleryV2` | canvas/DOM | `src/phantom-gallery-v2.mjs` |
| `MOD-22` | `drift-wall.mjs` | «UI component» | Vertically drifting columns | `createDriftWall` | canvas/DOM | `src/drift-wall.mjs` |
| `MOD-23` | `wormhole.mjs` | «UI component» | Animated wormhole lock background | scene factory | canvas | `src/wormhole.mjs` |
| `MOD-24` | `particles.mjs` | «UI component» | Animated particle lock background | scene factory | canvas | `src/particles.mjs` |

### 6.2 Module dependency graph

```text
renderer.js
  ├── vault-crypto.mjs ── bip39-words.mjs
  ├── container.mjs ───── vault-crypto.mjs
  ├── journal.mjs
  ├── record-access.mjs ─ vault-crypto.mjs
  ├── save-writer.mjs
  ├── thumbnail-queue.mjs
  ├── integrity-client.mjs ──(worker URL)── integrity-worker.mjs
  │                                           ├── record-access.mjs
  │                                           └── vault-crypto.mjs
  ├── vault-limits.mjs
  ├── phantom-gallery.mjs
  ├── phantom-gallery-v2.mjs
  ├── drift-wall.mjs
  ├── wormhole.mjs
  ├── particles.mjs
  └── window.vaultAPI
        ├── preload.js ── main.js ── vault-store.js, vault-header.js
        └── tauri-bridge.js ── lib.rs

Pure/Node-testable: vault-crypto, container, journal, record-access, save-writer,
thumbnail-queue, vault-limits.
DOM-bound: renderer, galleries, backgrounds, index.html.
Shell-bound: main, preload, vault-store, vault-header, lib.rs, tauri-bridge.
```

### 6.3 `INT-01 VaultAPI` interface

Every renderer-to-shell call goes through `window.vaultAPI`. Both shells must satisfy this contract.

| Operation | Signature | Electron | Tauri | Notes |
|---|---|---|---|---|
| `copySecret` | `(text: String) => Promise<Boolean>` | Yes | No | Tauri shows “desktop only” toast |
| `clearCopiedSecret` | `() => Promise<Boolean>` | Yes | No | Electron clears on lock/quit |
| `pickFolder` | `() => Promise<String | null>` | Yes | Yes | Mints the vault folder path |
| `pickVaultFile` | `() => Promise<String | null>` | Yes | Yes | Mints the vault file path |
| `pickFiles` | `() => Promise<String[]>` | Yes | No | Tauri falls back to hidden file input; no originals offer |
| `importFileSize` | `(path: String) => Promise<Integer>` | Yes | No | Required for preflight |
| `saveCopyAs` | `(suggestedName?: String) => Promise<String | null>` | Yes | Yes | Mints backup destination |
| `saveFileAs` | `(suggestedName?: String) => Promise<String | null>` | Yes | Yes | Mints export destination |
| `writeFile` | `(path: String, bytes: Uint8Array) => Promise<Boolean>` | Yes | Yes | Only the export destination |
| `readFile` | `(path: String) => Promise<Uint8Array>` | Yes | Yes | Electron: vault or allowed import path; Tauri: vault path only |
| `openIndexed` | `(path: String) => Promise<{token, manifest, items, byteLength}>` | Yes | No | Tauri parses the whole file in the renderer |
| `readRecordChunk` | `(token, id, offset, length) => Promise<Uint8Array>` | Yes | No | Electron only |
| `saveIndexed` | `(token, manifest, records) => Promise<{byteLength}>` | Yes | No | Electron only |
| `writeFileAtomic` | `(path: String, bytes: Uint8Array) => Promise<Boolean>` | Yes | Yes | Vault path only |
| `writeManifestAtomic` | `(path: String, manifest) => Promise<Boolean>` | Yes | No | Tauri uses full save |
| `copyFile` | `(src, dst) => Promise<Boolean>` | Yes | Yes | Backup only |
| `reveal` | `(path: String) => Promise<void>` | Yes | Yes | Vault path only |
| `isDir` | `(path: String) => Promise<Boolean>` | Yes | Yes | Create-flow validation |
| `exists` | `(path: String) => Promise<Boolean>` | Yes | Yes | Vault path only |
| `getLastPath` | `() => Promise<String | null>` | Yes | Yes | Remembered vault path |
| `forgetPath` | `() => Promise<Boolean>` | Yes | Yes | Clears remembered path |
| `pickBackground` | `() => Promise<'image' | 'video' | null>` | Yes | No | Copies into userData |
| `clearBackground` | `() => Promise<Boolean>` | Yes | No | Removes custom background |
| `getBackground` | `() => Promise<{kind, bytes, name} | null>` | Yes | No | Returns copied bytes |
| `confirmDeleteOriginals` | `(files: String[]) => Promise<{confirmed: Boolean}>` | Yes | No | Native confirm dialog |
| `deleteOriginals` | `(paths: String[]) => Promise<DeleteResult[]>` | Yes | No | Single-use confirmed set |
| `setShield` | `(on: Boolean) => Promise<Boolean>` | Yes | No | Electron content protection |
| `windowControls.minimize` | `() => void` | Yes | No | Frameless titlebar |
| `windowControls.toggleMaximize` | `() => void` | Yes | No | Frameless titlebar |
| `windowControls.close` | `() => void` | Yes | No | Frameless titlebar |
| `windowControls.getState` | `() => Promise<{maximized, focused}>` | Yes | No | Initial traffic-light state |
| `windowControls.onMaximized` | `(cb) => void` | Yes | No | Event subscription |
| `windowControls.onFocus` | `(cb) => void` | Yes | No | Event subscription |

### 6.4 Electron IPC handlers (`MOD-14`)

31 handlers total. “Auth rule” is the path/authorization check performed in main.

| # | Channel | Kind | Auth rule | Purpose |
|---:|---|---|---|---|
| 1 | `clip:copySecret` | invoke | String only | Write clipboard, hash it, start 30 s expiry |
| 2 | `clip:clearSecret` | invoke | — | Clear if the digest still matches |
| 3 | `win:minimize` | send | — | Minimize |
| 4 | `win:toggleMaximize` | send | — | Maximize/restore |
| 5 | `win:close` | send | — | Close |
| 6 | `win:getState` | invoke | — | Initial maximized/focused state |
| 7 | `shield:set` | invoke | — | Content protection on/off |
| 8 | `vault:getLastPath` | invoke | — | Return remembered path |
| 9 | `vault:forgetPath` | invoke | — | Clear remembered path |
| 10 | `vault:pickFolder` | invoke | Dialog | Set `vaultPath = folder/myvault.cvault` |
| 11 | `vault:pickVaultFile` | invoke | Dialog | Set `vaultPath` to chosen file |
| 12 | `vault:pickFiles` | invoke | Dialog | Mint allowed import paths |
| 13 | `vault:saveCopyAs` | invoke | Dialog | Set `lastCopyDst` |
| 14 | `vault:saveFileAs` | invoke | Dialog | Set `lastExportDst` |
| 15 | `vault:writeFile` | invoke | `path === lastExportDst` | Write exported plaintext |
| 16 | `vault:openIndexed` | invoke | `path === vaultPath` | Open indexed session |
| 17 | `vault:readRecordChunk` | invoke | token path === `vaultPath` | Read 4 MiB payload chunk |
| 18 | `vault:saveIndexed` | invoke | token path === `vaultPath` | Streamed atomic save |
| 19 | `vault:importFileSize` | invoke | path ∈ allowed imports | Stat a source file |
| 20 | `vault:readFile` | invoke | path === `vaultPath` or ∈ allowed imports | Read bytes; 2 GiB guard |
| 21 | `vault:writeFileAtomic` | invoke | `path === vaultPath` | Temp + rename |
| 22 | `vault:copyFile` | invoke | `src === vaultPath` and `dst === lastCopyDst` | Backup copy |
| 23 | `vault:reveal` | invoke | `path === vaultPath` | Show in Explorer |
| 24 | `vault:isDir` | invoke | path === vault folder | Validate create location |
| 25 | `vault:exists` | invoke | `path === vaultPath` | Existence check |
| 26 | `vault:pickBackground` | invoke | Dialog | Copy image/video into userData |
| 27 | `vault:clearBackground` | invoke | — | Remove custom background |
| 28 | `vault:getBackground` | invoke | — | Return copied background bytes |
| 29 | `vault:confirmDeleteOriginals` | invoke | Dialog | Store single-use confirmed set |
| 30 | `vault:deleteOriginals` | invoke | Confirmed set only | Delete and report |
| 31 | `vault:writeManifestAtomic` | invoke | `path === vaultPath` | Header-only save (no-token fallback) |

### 6.5 Tauri commands (`MOD-19`)

| # | Rust command | Maps to `VaultAPI` | Authorization |
|---:|---|---|---|
| 1 | `get_last_path` | `getLastPath` | Returns `VaultState.path` |
| 2 | `forget_path` | `forgetPath` | Clears state + settings |
| 3 | `pick_folder` | `pickFolder` | Dialog; sets `vaultPath` |
| 4 | `pick_vault_file` | `pickVaultFile` | Dialog; sets `vaultPath` |
| 5 | `save_copy_as` | `saveCopyAs` | Dialog; stores copy destination |
| 6 | `save_file_as` | `saveFileAs` | Dialog; stores export destination |
| 7 | `write_file` | `writeFile` | Export destination only |
| 8 | `read_file` | `readFile` | Vault path only (no import-path allowance) |
| 9 | `write_file_atomic` | `writeFileAtomic` | Vault path only |
| 10 | `copy_file` | `copyFile` | Vault → copy destination |
| 11 | `reveal` | `reveal` | Vault path only |
| 12 | `is_dir` | `isDir` | Vault folder only |
| 13 | `exists` | `exists` | Vault path only |

Parity gaps to model explicitly: no indexed store, no chunk reads, no header-only manifest save, no clipboard expiry, no background copy, no originals deletion, no shield, no window controls, no import size preflight. The renderer must degrade gracefully when an operation is absent.

### 6.6 `INT-02 GalleryController`

| Operation | Signature | Contract |
|---|---|---|
| `mount` | `(host: HTMLElement, items: GalleryItem[], options) => GalleryController` | Build the scene inside the host |
| `destroy` | `() => void` | Stop every rAF loop, remove listeners, release canvases |
| `setItems` | `(items: GalleryItem[]) => void` | Replace the item set |
| `onItemClick` | `(id: RecordId) => void` | Callback into the viewer |

Implementations: `MOD-20` phantom, `MOD-21` phantom-v2, `MOD-22` drift. All three accept `onItemClick`; only phantom-v2 reads `pgCols`, `pgRows`, `pgScale`.

### 6.7 `INT-03 BackgroundScene`

| Operation | Signature | Contract |
|---|---|---|
| `mount` | `(canvas: HTMLCanvasElement, options) => Scene` | Start the animation |
| `destroy` | `() => void` | Stop rAF and listeners |
| `resize` | `() => void` | Match canvas to viewport |

Implementations: wormhole (default), particles, custom image, custom video. All stop on lock and on tab switch; reduced motion renders a still frame.

### 6.8 UI controller classes (`PKG-UI`)

| ID | Controller | Responsibility | Key operations | Source |
|---|---|---|---|---|
| `UI-01` | `AppController` | Boot, screen routing, tab routing, global shortcuts, lock orchestration | `boot`, `show`, `lock`, `cycleTabs`, `runAction` | `renderer.js` |
| `UI-02` | `AuthController` | Welcome, create, seed display, unlock, seed recovery, change pass, rotate seed | `handleCreate`, `showSeed`, `handleSeedDone`, `handleUnlock`, `handleSeedRecovery`, `handleChangePass`, `handleRotate` | `renderer.js` |
| `UI-03` | `VaultGridController` | Grid render, search, import, reorder, thumbnails, empty state | `renderGrid`, `filteredItems`, `ensureNames`, `handleFiles`, `wireReorder`, `hydrateCell` | `renderer.js` |
| `UI-04` | `ViewerController` | Item overlay, media branch, zoom/pan, fullscreen, PDF, text preview, export, delete | `openItem`, `viewerNav`, `setViewerZoom`, `openPdf`, `handleExport`, `handleDelete` | `renderer.js` |
| `UI-05` | `JournalController` | Year navigation, calendar, day composer, mood, search, streak, On This Day, export | `renderJournal`, `openJournalDay`, `saveJournalEntry`, `renderCalendar`, `applyJournalSearch`, `handleJournalExport` | `renderer.js` |
| `UI-06` | `SecretsController` | Secret form, list, filter/search, reveal, copy, edit, delete | `saveSecret`, `renderSecrets`, `decryptSecret`, `deleteSecret`, `copyWithClear` | `renderer.js` |
| `UI-07` | `LifeCalendarController` | Life data form, weeks-lived grid, year progress | `getLifeData`, `saveLifeData`, `clearLifeData`, `renderYearProgress`, `lifeStats` | `renderer.js` |
| `UI-08` | `GalleryController` | Enter/exit full-screen gallery, style selection, hydration progress | `toggleGallery`, `makeGalleryController`, `populateGallery`, `destroyGallery` | `renderer.js` |
| `UI-09` | `SettingsController` | Theme, font, background, motion, shield, idle, originals, gallery grid, groups | `openSettings`, `applyTheme`, `applyFont`, `applyMotion`, `applyShield`, `mountBackground`, `renderGroups` | `renderer.js` |
| `UI-10` | `WindowChromeController` | Frameless traffic lights, drag region, maximize state | `initWindowControls`, `win:getState`, `win:*` events | `renderer.js`, `main.js` |
| `UI-11` | `ToastService` | Transient status messages | `toast`, `setErr`, `setOk` | `renderer.js` |
| `UI-12` | `HelpOverlay` | Keyboard shortcut map | `ensureHelpOverlay`, `showHelp`, `hideHelp` | `renderer.js` |
| `UI-13` | `PdfRenderer` | Lazy pdf.js load, page render, zoom, prev/next | `ensurePdfjs`, `renderPdfPage`, `openPdf`, `pdfGo`, `pdfZoom`, `closePdf` | `renderer.js` |
| `UI-14` | `ThumbnailService` | Photo/video thumbnail creation through the shared queue | `thumbUrl`, `makePhotoThumb`, `makeVideoThumb`, `frameToThumb` | `renderer.js` |

### 6.9 Interface realizations

| Interface | Realizations | Notes |
|---|---|---|
| `INT-01 VaultAPI` | `MOD-15` Electron preload, `MOD-13` Tauri bridge | Same names; Tauri subset |
| `INT-02 GalleryController` | phantom, phantom-v2, drift | Same `mount/destroy/setItems/onItemClick` shape |
| `INT-03 BackgroundScene` | wormhole, particles, custom image/video | Canvas or media element |
| `INT-04 SaveSink` | indexed `vault-store.save`, full-file `writeFileAtomic`, header-only `writeManifestAtomic` (no-token fallback) | Renderer chooses by capability |
| `INT-05 RecordSource` | in-memory `record.photo`, indexed `readRecordChunk`, full-file `parseVault` | `recordBytes` picks the best available |

### 6.10 Module/class diagram notes

- Draw modules as classes with `«module»` and a package boundary per `PKG-*`.
- Show `renderer.js` as a large controller with dependencies on every `src/*.mjs` and on `«interface» VaultAPI`.
- Show `main.js` and `lib.rs` as two realizations of the shell side of `VaultAPI`, with `preload.js` and `tauri-bridge.js` as adapters.
- Put `vault-store.js` and `vault-header.js` inside the Electron shell, not inside the domain package.
- Mark `vault-crypto.mjs`, `container.mjs`, `journal.mjs`, `record-access.mjs`, `save-writer.mjs`, `thumbnail-queue.mjs`, and `vault-limits.mjs` as DOM-free and Node-testable.
- Show the worker boundary between `integrity-client.mjs` and `integrity-worker.mjs` with a «worker» dependency.
- Do not draw an IPC arrow for every channel; group them as a single `VaultAPI` interface with a note “31 Electron channels, 13 Tauri commands”.

## 7. Object diagram model

Object diagrams show concrete snapshots. Use the instances below as the canonical examples; values are illustrative but structurally exact.

### 7.1 Snapshot A — unlocked vault

| Object | Class | Slot values |
|---|---|---|
| `OBJ-01` | `Vault` | `path = "C:\\Users\\Ana\\Documents\\myvault.cvault"`; `unlocked = true`; `loading = false`; `storeToken = "8f14e45f-…"`; `sessionId = 12`; `byteLength = 184,320,512` |
| `OBJ-02` | `VaultManifest` | `v = 1`; `createdAt = 1763000000000`; `iters = 600000`; `vaultId = "a1b2c3d4e5f60718"`; `tamperIdx = 7` |
| `OBJ-03` | `VaultPreferences` | `galleryStyle = "phantom-v2"`; `pgCols = 6`; `pgRows = 0`; `pgScale = 1.1` |
| `OBJ-04` | `PassphraseWrap` | `salt = "…16 bytes…"`; `iv = "…12 bytes…"`; `data = "…48 bytes…"` |
| `OBJ-05` | `SeedWrap` | `salt = "…16 bytes…"`; `iv = "…12 bytes…"`; `data = "…48 bytes…"` |
| `OBJ-06` | `VaultSession` | `idleTimer = 5 min`; `urls = {}`; `thumbCache = {}`; `nameCache = {p9f…: "sunset.jpg"}`; `journalCache = {2026: OBJ-12}`; `secretsCache = {}`; `lifeCache = OBJ-18` |
| `OBJ-07` | `PhotoRecord` | `id = "p9f3a1c2d4e5f607"`; `kind = "photo"`; `mime = "image/jpeg"`; `size = 2,411,233`; `createdAt = 1763100000000`; `photoLen = 2,411,249`; `photo = <ciphertext>`; `year = absent` |
| `OBJ-08` | `VideoRecord` | `id = "v1a2b3c4d5e6f708"`; `kind = "video"`; `mime = "video/mp4"`; `size = 48,003,112`; `photoLen = 48,003,128` |
| `OBJ-09` | `JournalRecord` | `id = "j0a1b2c3d4e5f609"`; `kind = "journal"`; `mime = "application/x-vault-journal"`; `year = 2026`; `size = 1,842` |
| `OBJ-10` | `SecretRecord` | `id = "d7e8f9a0b1c2d3e4"`; `kind = "secret"`; `mime = "application/x-vault-secret"`; `size = 214` |
| `OBJ-11` | `LifeRecord` | `id = "l5f6a7b8c9d0e1f2"`; `kind = "life"`; `mime = "application/x-vault-life"`; `size = 43`; name `__life__` |
| `OBJ-12` | `JournalYear` | `v = 1`; `year = 2026`; `days = {"2026-11-26": OBJ-13, "2026-11-25": OBJ-14}` |
| `OBJ-13` | `JournalDay` | `text = "walked by the river"`; `mood = "quiet"`; `updatedAt = 1764115200000` |
| `OBJ-14` | `JournalDay` | `text = "shipped the vault model"`; `mood = "blooming"`; `updatedAt = 1764028800000` |
| `OBJ-15` | `SecretPayload` | `label = "GitHub"`; `category = "login"`; `username = "ana"`; `secret = "…"`; `url = "https://github.com"`; `notes = ""`; `updatedAt = 1764050000000` |
| `OBJ-16` | `LifePayload` | `dob = "1994-03-17"`; `expectancy = 90` |
| `OBJ-17` | `ViewerState` | `open = true`; `itemId = "p9f3a1c2d4e5f607"`; `zoom = 1.0`; `chromeHidden = false`; `objectUrl = "blob:app://…"` |
| `OBJ-18` | `GalleryController` | `kind = "phantom-v2"`; `mounted = true`; `itemCount = 42`; `progress = 18/42` |

Links:

```text
OBJ-01 ◆── OBJ-02
OBJ-02 ◆── OBJ-04
OBJ-02 ◆── OBJ-05
OBJ-02 ◆── OBJ-03
OBJ-01 ◆── OBJ-07, OBJ-08, OBJ-09, OBJ-10, OBJ-11
OBJ-09 ◇── OBJ-12
OBJ-12 ◆── OBJ-13, OBJ-14
OBJ-10 ◇── OBJ-15
OBJ-11 ◇── OBJ-16
OBJ-01 ◆── OBJ-06
OBJ-06 ◆── OBJ-17
OBJ-06 ◆── OBJ-18
OBJ-06 ⋯▷ OBJ-13, OBJ-15, OBJ-16   (plaintext caches)
```

### 7.2 Snapshot B — locked vault

| Object | Class | Slot values |
|---|---|---|
| `OBJ-20` | `Vault` | `path = "C:\\Users\\Ana\\Documents\\myvault.cvault"`; `manifest = OBJ-02`; `dek = null`; `unlocked = false`; `storeToken = "8f14e45f-…"`; `sessionId = 13` |
| `OBJ-21` | `VaultSession` | all caches empty; `urls = {}`; `pendingOriginals = []`; `viewer = null`; `gallery = null` |
| `OBJ-22` | `ViewerState` | destroyed; no object URL |
| `OBJ-23` | `JournalYear` | evicted |
| `OBJ-24` | `SecretPayload` | evicted |
| `OBJ-25` | `LifePayload` | evicted |

Invariants visible in the snapshot: no `CryptoKey`, no plaintext name, no journal text, no secret value, no object URL, no gallery scene. The manifest, ciphertext records, and the indexed-session token remain; the token grants no plaintext without the DEK.

### 7.3 Snapshot C — create flow, seed confirmation pending

| Object | Class | Slot values |
|---|---|---|
| `OBJ-30` | `Vault` | `path = "C:\\Users\\Ana\\Documents\\myvault.cvault"`; `manifest = OBJ-31`; `dek = null`; `pendingDek = <CryptoKey>`; `unlocked = false` |
| `OBJ-31` | `VaultManifest` | `v = 1`; `iters = 600000`; `vaultId = "0011223344556677"`; `tamperIdx = 0`; `prefs = {galleryStyle: "phantom"}` |
| `OBJ-32` | `PassphraseWrap` | fresh salt; DEK wrapped by passphrase KEK |
| `OBJ-33` | `SeedWrap` | fresh salt; same DEK wrapped by seed KEK |
| `OBJ-34` | `SeedPhrase` | 12 BIP-39 words; shown once; not persisted |
| `OBJ-35` | `VaultRecord[*]` | empty set |

### 7.4 Object diagram notes

- Draw Snapshot A as the main object diagram; Snapshot B as a second frame showing the post-lock wipe.
- Show `OBJ-06` as a «session» object with a dashed “transient” border.
- Show plaintext cache links as dashed lines labelled `«transient»`.
- Show `OBJ-07.photo` as a large byte array, distinct from the JSON metadata.
- Show `OBJ-12`/`OBJ-15`/`OBJ-16` outside the persisted aggregate, connected by a dashed dependency to their records.
- Do not show a database, server, account, or network node; none exist.

---

## 8. Component diagram model

### 8.1 Components

| ID | Component | Stereotype | Provided interfaces | Required interfaces | Source |
|---|---|---|---|---|---|
| `CMP-01` | Renderer UI | «component» | `UI` | `VaultAPI`, `CryptoPort`, `StorePort`, `GalleryPort`, `ScenePort`, `PdfPort` | `src/index.html`, `src/renderer.js`, `src/styles.css` |
| `CMP-02` | Crypto Core | «component» | `CryptoPort` | WebCrypto | `src/vault-crypto.mjs` |
| `CMP-03` | Container Codec | «component» | `CodecPort` | `CryptoPort` constants | `src/container.mjs` |
| `CMP-04` | Journal Domain | «component» | `JournalPort` | — | `src/journal.mjs` |
| `CMP-05` | Record Access | «component» | `RecordPort` | `CryptoPort` | `src/record-access.mjs` |
| `CMP-06` | Persistence Client | «component» | `StorePort` | `VaultAPI`, `CodecPort`, `LimitsPort` | `src/renderer.js`, `src/save-writer.mjs`, `src/vault-limits.mjs` |
| `CMP-07` | Integrity Subsystem | «component» | `IntegrityPort` | `RecordPort`, `CryptoPort` | `src/integrity-client.mjs`, `src/integrity-worker.mjs` |
| `CMP-08` | Thumbnail Service | «component» | `ThumbnailPort` | `CryptoPort`, `RecordPort` | `src/thumbnail-queue.mjs`, `renderer.js` |
| `CMP-09` | Gallery Pack | «component» | `GalleryPort` | `ThumbnailPort`, DOM/Canvas | `src/phantom-gallery*.mjs`, `src/drift-wall.mjs` |
| `CMP-10` | Background Pack | «component» | `ScenePort` | Canvas/Media, DOM | `src/wormhole.mjs`, `src/particles.mjs`, `renderer.js` |
| `CMP-11` | PDF.js Vendor | «component» | `PdfPort` | Canvas | `src/vendor/pdfjs/` |
| `CMP-12` | Electron Shell | «component» | `VaultAPI` | `FilePort`, `DialogPort`, `ClipboardPort`, OS | `main.js`, `preload.js` |
| `CMP-13` | Tauri Shell | «component» | `VaultAPI` (subset) | `FilePort`, `DialogPort`, OS | `src-tauri/src/lib.rs`, `src/tauri-bridge.js` |
| `CMP-14` | Indexed Store | «component» | `IndexedStore` | Node `fs` | `vault-store.js` |
| `CMP-15` | Header Writer | «component» | `HeaderWriter` | Node `fs` | `vault-header.js` |
| `CMP-16` | Dev Server | «component» | `HTTPPreview` | Node `http` | `server.mjs` |
| `CMP-17` | OS Services | «external» | `DialogPort`, `ClipboardPort`, `DisplayPort` | — | Windows |
| `CMP-18` | Vault File | «artifact» | — | — | `myvault.cvault` |
| `CMP-19` | Settings File | «artifact» | — | — | `userData/settings.json` |
| `CMP-20` | Background Copy | «artifact» | — | — | `userData/background/bg.*` |

### 8.2 Ports and interfaces

| Interface | Operations | Provider | Consumer |
|---|---|---|---|
| `VaultAPI` | Dialog, read/write, indexed store, clipboard, shield, window, background, originals | Electron or Tauri shell | Renderer |
| `CryptoPort` | `createVault`, `unlockWithPass`, `unlockWithSeed`, `changePass`, `rotateSeed`, `wrapItemKey`, `unwrapItemKey`, `encText`, `decText`, `encBytes`, `decBytes`, `tamperSample` | Crypto Core | Renderer, Record Access, Integrity |
| `CodecPort` | `serializeVault`, `parseVault` | Container Codec | Persistence Client, Verification |
| `JournalPort` | `dateKey`, `emptyYear`, `parseYearJSON`, `serializeYear`, `calcStreak`, `searchYear`, `yearGrid`, `monthCells`, `exportYearMarkdown` | Journal Domain | Renderer |
| `RecordPort` | `readRecordBytes`, `checkIndexedIntegrity` | Record Access | Persistence Client, Integrity |
| `StorePort` | `open`, `read`, `save`, `saveManifest` | Persistence Client / Indexed Store | Renderer |
| `IntegrityPort` | `verifyRecordInWorker` | Integrity Subsystem | Renderer |
| `ThumbnailPort` | `enqueue(work, valid)` | Thumbnail Service | Grid, Gallery |
| `GalleryPort` | `mount`, `destroy`, `setItems`, `onItemClick` | Gallery Pack | Renderer |
| `ScenePort` | `mount`, `destroy`, `resize` | Background Pack | Renderer |
| `PdfPort` | `getDocument`, `renderPage` | PDF.js Vendor | Viewer |
| `DialogPort` | Open folder/file, save as, message box | OS / shell | Shell |
| `ClipboardPort` | Read, write, clear | OS / shell | Shell |
| `FilePort` | Read, write, rename, stat, unlink | Node `fs` / Rust `std::fs` | Shell |

### 8.3 Component dependencies

```text
CMP-01 Renderer UI
  ├── CMP-02 Crypto Core
  ├── CMP-03 Container Codec
  ├── CMP-04 Journal Domain
  ├── CMP-05 Record Access
  ├── CMP-06 Persistence Client
  ├── CMP-07 Integrity Subsystem
  ├── CMP-08 Thumbnail Service
  ├── CMP-09 Gallery Pack
  ├── CMP-10 Background Pack
  ├── CMP-11 PDF.js Vendor
  └── VaultAPI
        ├── CMP-12 Electron Shell ── CMP-14 Indexed Store
        │                          ├── CMP-15 Header Writer
        │                          └── CMP-17 OS Services
        └── CMP-13 Tauri Shell ──── CMP-17 OS Services

CMP-06 Persistence Client ── CMP-03, CMP-05, CMP-14, CMP-15
CMP-07 Integrity Subsystem ── CMP-05, CMP-02
CMP-08 Thumbnail Service ── CMP-02, CMP-05
CMP-09 Gallery Pack ── CMP-08
CMP-10 Background Pack ── CMP-01
```

### 8.4 Component diagram notes

- Draw `CMP-01` as the central component with ports for each interface.
- Draw `CMP-12` and `CMP-13` side by side as alternative `VaultAPI` providers; use a `«substitute»` or note that Tauri provides a subset.
- Put `CMP-18`–`CMP-20` as «artifact» rectangles attached to the file-system side.
- Show `CMP-14` and `CMP-15` nested inside `CMP-12` (Electron-only).
- Show `CMP-11` as a vendored library with a «vendor» note and no network dependency.
- Mark the renderer-to-shell connector `«IPC»` and label it “31 channels / 13 commands”.
- Do not connect `CMP-01` directly to `CMP-18`; all disk access goes through the shell.

---

## 9. Composite structure model

### 9.1 `Vault` internal structure

| Part | Role | Type | Multiplicity | Connector |
|---|---|---|---|---|
| `manifestPart` | header | `VaultManifest` | 1 | `manifest` |
| `recordPart` | content | `VaultRecord` | 0..* | `items` (ordered) |
| `sessionPart` | runtime | `VaultSession` | 0..1 | `session` |
| `cryptoPart` | crypto | `CryptoPort` | 1 | `crypto` |
| `storePart` | persistence | `StorePort` | 1 | `store` |

Ports:

- `vaultPath` — provided to the shell; accepts only a dialog-minted path.
- `save` — required; delegates to `StorePort`.
- `unlock` — required; delegates to `CryptoPort`.
- `integrity` — required; delegates to `IntegrityPort`.

Collaboration:

```text
Vault
  ├─ manifestPart: VaultManifest
  ├─ recordPart: VaultRecord[*]
  ├─ sessionPart: VaultSession
  ├─ cryptoPart: CryptoPort
  └─ storePart: StorePort

unlock(pass) → cryptoPart.unlockWithPass(manifest, pass)
             → cryptoPart.tamperSample(manifest, dek, items)
             → storePart.saveManifest(manifest)
save()       → storePart.save(manifest, records)
lock()       → sessionPart.wipe(); dek = null
```

### 9.2 Renderer collaboration

| Part | Type | Responsibility | Connectors |
|---|---|---|---|
| `app` | `AppController` | Screen/tab routing, global keys, lock | `auth`, `grid`, `viewer`, `journal`, `secrets`, `settings` |
| `auth` | `AuthController` | Create/unlock/seed/change/rotate | `crypto`, `store`, `app` |
| `grid` | `VaultGridController` | Files, search, import, reorder | `viewer`, `store`, `thumbs` |
| `viewer` | `ViewerController` | Media display, export, delete | `crypto`, `store`, `pdf`, `app` |
| `journal` | `JournalController` | Year, day, search, export | `crypto`, `store`, `life` |
| `secrets` | `SecretsController` | Secret CRUD, copy | `crypto`, `store`, `clipboard` |
| `life` | `LifeCalendarController` | Life data, weeks grid | `crypto`, `store`, `journal` |
| `gallery` | `GalleryController` | Full-screen wall | `thumbs`, `viewer` |
| `settings` | `SettingsController` | Preferences, background, shield | `app`, `bg`, `store` |
| `thumbs` | `ThumbnailService` | Concurrency-limited thumbnails | `crypto`, `records` |
| `pdf` | `PdfRenderer` | PDF page rendering | `viewer` |

Connector rules:

- `app` owns the session id and passes it to every async operation.
- `auth` is the only part allowed to set `dek`.
- `viewer` is the only part allowed to create full-size object URLs.
- `gallery` uses thumbnails only; it never holds full-size plaintext.
- `settings` writes `localStorage` for machine-local choices and `manifest.prefs` for vault-travelling choices.

### 9.3 Save collaboration

| Part | Type | Role |
|---|---|---|
| `saveWriter` | `SaveWriter` | Serializes save requests in order; isolates failures |
| `indexedStore` | `IndexedStore` | Streams unchanged ciphertext, writes new records, atomic rename |
| `headerWriter` | `HeaderWriter` | Replaces only the manifest for cursor/prefs updates; used only when no store token exists |
| `atomicWriter` | `AtomicWriter` | Full-file temp + rename fallback |
| `fingerprintCheck` | `FingerprintCheck` | Rejects a vault changed on disk |

Sequence of a save:

```text
Renderer → SaveWriter.enqueue(manifest, records)
SaveWriter → IndexedStore.save(token, manifest, records)
IndexedStore → FingerprintCheck.before()
IndexedStore → FilePort.write(temp, header + records + reused chunks)
IndexedStore → FilePort.sync(temp)
IndexedStore → FingerprintCheck.after()
IndexedStore → FilePort.rename(temp, vault)
IndexedStore → SaveResult(byteLength)
```

### 9.4 Integrity collaboration

| Part | Type | Role |
|---|---|---|
| `integrityClient` | `IntegrityClient` | Spawn worker, relay reads, timeout, abort |
| `integrityWorker` | `IntegrityWorker` | Decrypt one sampled record off the UI thread |
| `recordAccess` | `RecordAccess` | Assemble 4 MiB chunks |
| `crypto` | `CryptoPort` | Unwrap item key, decrypt name/payload |
| `sessionGuard` | `SessionGuard` | Reject results after lock/load |

### 9.5 Gallery collaboration

| Part | Type | Role |
|---|---|---|
| `galleryController` | `GalleryController` | Scene lifecycle and click routing |
| `thumbnailQueue` | `ThumbnailService` | 2 concurrent jobs for grid/gallery |
| `galleryPool` | `GalleryPool` | 5 concurrent hydration jobs inside the gallery |
| `viewer` | `ViewerController` | Opens the clicked item |
| `app` | `AppController` | Exit on `Esc`, lock teardown |

### 9.6 Composite structure notes

- Draw the `Vault` composite with ports on the boundary and parts inside.
- Show `sessionPart` as optional (`0..1`) because a locked vault has no runtime session.
- Draw the renderer collaboration as a component-internal class diagram with connectors labelled by the calls.
- Put the save collaboration in a separate frame; show the temp file as a «local» artifact.
- Put the integrity collaboration in a frame with the worker boundary dashed.
- Do not show the manifest and records as the same part; they have different save paths.

---

## 10. Package diagram model

### 10.1 Package catalogue

| ID | Package | Contents | Stereotype |
|---|---|---|---|
| `PKG-01` | `my-vault` | Repository root | «root» |
| `PKG-02` | `pcvault` | Desktop application | «application» |
| `PKG-03` | `pcvault/src` | Shared renderer, crypto, domain, galleries | «source» |
| `PKG-04` | `pcvault/src/vendor/pdfjs` | Vendored PDF.js | «vendor» |
| `PKG-05` | `pcvault/src/fonts` | Local font files | «resource» |
| `PKG-06` | `pcvault/test` | Node tests and harnesses | «test» |
| `PKG-07` | `pcvault/src-tauri` | Tauri Rust backend and config | «shell» |
| `PKG-08` | `pcvault/src-tauri/src` | Rust source | «source» |
| `PKG-09` | `pcvault/src-tauri/capabilities` | Tauri permissions | «config» |
| `PKG-10` | `pcvault/build` | Icons and packaging assets | «resource» |
| `PKG-11` | `pcvault/docs` (if present) | Handoffs and plans | «doc» |
| `PKG-12` | `pcvault` legacy root files | Stale `index.html`, `renderer.js`, `phantom-gallery.mjs` | «legacy» |

### 10.2 Package dependencies

```text
PKG-01 my-vault
  └── PKG-02 pcvault
        ├── PKG-03 src
        │     ├── PKG-04 vendor/pdfjs
        │     └── PKG-05 fonts
        ├── PKG-06 test
        ├── PKG-07 src-tauri
        │     ├── PKG-08 src
        │     └── PKG-09 capabilities
        ├── PKG-10 build
        └── PKG-11 docs
```

Allowed dependencies:

| From | To | Rule |
|---|---|---|
| `PKG-03` renderer | `PKG-04` pdf.js, `PKG-05` fonts | Static assets only |
| `PKG-06` tests | `PKG-03` pure modules | No DOM or Electron imports |
| `PKG-07` Tauri | `PKG-08`, `PKG-09` | Shell-local |
| `PKG-02` | `PKG-03`, `PKG-07` | Build-time only |

Forbidden dependencies:

- `PKG-03` must not import Node `fs`, `path`, `electron`, or Tauri APIs directly; only through `window.vaultAPI`.
- `PKG-03` must not import `PKG-06` or `PKG-07`.
- `PKG-06` must not import `renderer.js`, `main.js`, or any DOM-bound module.
- `PKG-04` must not fetch anything at runtime.

### 10.3 Package diagram notes

- Draw `pcvault` as the application package containing `src`, `test`, `src-tauri`, `build`.
- Draw `src` with nested `vendor/pdfjs` and `fonts`.
- Show `src-tauri` with nested `src` and `capabilities`.
- Mark the legacy root files with `«legacy»` and a note “not used by the running app”.
- Show dependencies as dashed arrows; annotate `«import»` for ES modules and `«require»` for CommonJS.
- Put the pure-module boundary around `vault-crypto`, `container`, `journal`, `record-access`, `save-writer`, `thumbnail-queue`, `vault-limits`.

---

## 11. Deployment diagram model

### 11.1 Nodes

| ID | Node | Type | Description | Artifacts |
|---|---|---|---|---|
| `NODE-01` | User Workstation | «device» | Windows 10/11 PC | — |
| `NODE-02` | Electron Runtime | «execution environment» | Chromium renderer + Node main process | `MyVault.exe`, `resources/app.asar` |
| `NODE-03` | Tauri Runtime | «execution environment» | WebView2 renderer + Rust backend | `my-vault.exe` (NSIS/MSI) |
| `NODE-04` | Local Disk | «device» | NTFS volume holding the vault and settings | `myvault.cvault`, `settings.json`, `background/bg.*` |
| `NODE-05` | Display / GPU | «device» | Screen and compositor | Canvas, video, PDF |
| `NODE-06` | OS Clipboard | «device» | Windows clipboard | Secret text (≤30 s) |
| `NODE-07` | Native Dialogs | «device» | Open/save/message dialogs | Trusted paths |
| `NODE-08` | Dev Server | «execution environment» | Optional `server.mjs` on localhost for browser preview | `src/` static files |

### 11.2 Deployment view

```text
┌──────────────────────────── NODE-01 User Workstation ────────────────────────────┐
│                                                                                  │
│  ┌──────────────── NODE-02 Electron Runtime ────────────────┐                    │
│  │  Renderer (sandboxed, app://bundle)                      │                    │
│  │    src/index.html + renderer.js + crypto + workers       │                    │
│  │  ── IPC ──▶ Main process (main.js + preload.js)          │                    │
│  │               ├── vault-store.js / vault-header.js       │                    │
│  │               └── clipboard / shield / window            │                    │
│  └───────────────────────────┬──────────────────────────────┘                    │
│                              │ fs                                                │
│  ┌──────────────── NODE-03 Tauri Runtime ───────────────────┐                    │
│  │  WebView2 renderer (same src/)                           │                    │
│  │  ── invoke ──▶ Rust backend (lib.rs)                     │                    │
│  └───────────────────────────┬──────────────────────────────┘                    │
│                              │ fs                                                │
│  ┌───────────────────────────▼──────────────────────────────┐                    │
│  │ NODE-04 Local Disk                                       │                    │
│  │   myvault.cvault                                         │                    │
│  │   %APPDATA%/<app>/settings.json                          │                    │
│  │   %APPDATA%/<app>/background/bg.*                        │                    │
│  └──────────────────────────────────────────────────────────┘                    │
│                                                                                  │
│  NODE-05 Display/GPU      NODE-06 Clipboard      NODE-07 Dialogs                 │
│  NODE-08 Dev Server (optional, localhost only)                                    │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 11.3 Communication paths

| Path | From → To | Protocol | Payload | Security |
|---|---|---|---|---|
| Renderer → Electron main | `NODE-02` renderer → main | Electron IPC via `contextBridge` | JSON, `Uint8Array`, strings | Context-isolated, sandboxed, no Node in renderer |
| Renderer → Tauri backend | `NODE-03` WebView2 → Rust | Tauri `invoke` | JSON with base64 bytes | Capability-scoped |
| Main/Rust → Disk | shell → `NODE-04` | `fs` syscalls | Container bytes, settings JSON, background bytes | Trusted-path checks |
| Renderer → WebCrypto | renderer internal | `crypto.subtle` | Keys, plaintext, ciphertext | Non-extractable keys |
| Renderer → Worker | renderer → worker | `postMessage` + transfer | Encrypted chunks, `CryptoKey` | Same origin, short-lived worker |
| Shell → Clipboard | `NODE-02` main → `NODE-06` | OS API | Secret text | 30 s expiry + digest check |
| Shell → Dialog | `NODE-02`/`NODE-03` → `NODE-07` | OS API | Paths | Only source of trusted paths |
| Renderer → Display | renderer → `NODE-05` | Canvas/HTML media | Decrypted pixels | Memory-only |
| Browser preview → Dev Server | `NODE-08` → browser | HTTP localhost | `src/` files | CSP, no vault access |

There is no network path to any remote node. `connect-src 'self'` and the absence of fetch/XHR enforce this.

### 11.4 Deployment notes

- Draw Electron and Tauri as two alternative execution environments inside the same workstation node.
- Put the `.cvault`, `settings.json`, and background copy inside the local disk node.
- Show the renderer as a sandboxed execution environment nested in the shell, not as a separate device.
- Label the IPC connector “trust boundary”; the renderer side is untrusted.
- Show `NODE-08` as optional and dashed; it is a development tool, not a shipped component.
- Do not draw a cloud, server, database, or remote backup node.

---

## 12. Profile diagram model

### 12.1 Profile `MyVaultProfile`

| Element | Base metaclass | Stereotype | Purpose |
|---|---|---|---|
| `VaultRecord` | `Class` | `«vaultRecord»` | Marks a persisted encrypted record |
| `PhotoRecord` … `LifeRecord` | `Class` | `«vaultRecord»` | Concrete record kinds |
| `VaultManifest` | `Class` | `«manifest»` | Plaintext header with wrapped keys |
| `VaultPreferences` | `Class` | `«plaintext»` | Non-secret UI preferences |
| `JournalYear`, `SecretPayload`, `LifePayload` | `Class` | `«transient»` | Decrypted in memory only |
| `VaultSession` | `Class` | `«session»` | Runtime caches wiped on lock |
| `CryptoPort`, `StorePort`, `VaultAPI` | `Interface` | `«port»` | Architectural boundary |
| `main.js`, `lib.rs` | `Component` | `«shell»` | Trusted host process |
| `integrity-worker.mjs` | `Component` | `«worker»` | Short-lived verification isolate |
| `screen-*` | `Class` | `«UI screen»` | Top-level screen |
| `AppController` … `ThumbnailService` | `Class` | `«controller»` | Stateful UI controller |
| `PhotoRecord.name`, `SecretPayload.secret` | `Property` | `«PII»` | Sensitive field |
| `PhotoRecord.photo`, `SecretPayload.secret` | `Property` | `«ciphertext»` / `«plaintext»` | Encoding state |
| `Windows Hello` | `Actor` | `«future»` | Planned, not shipped |

### 12.2 Tagged values

| Stereotype | Tag | Type | Values | Applies to |
|---|---|---|---|---|
| `«vaultRecord»` | `encryption` | Enum | `AES-256-GCM` | Records |
| `«vaultRecord»` | `keyOwner` | Enum | `itemKey`, `DEK` | Records |
| `«vaultRecord»` | `wipeOnLock` | Boolean | `true` for plaintext caches | Records/payloads |
| `«manifest»` | `plaintext` | Boolean | `true` | Manifest |
| `«manifest»` | `containsPII` | Boolean | `false` | Manifest |
| `«transient»` | `persistence` | Enum | `memory-only` | Payloads, session |
| `«transient»` | `wipeOnLock` | Boolean | `true` | Payloads, session |
| `«port»` | `direction` | Enum | `provided`, `required` | Interfaces |
| `«shell»` | `trust` | Enum | `trusted` | Main/Rust |
| `«UI screen»` | `trust` | Enum | `untrusted` | Renderer |
| `«worker»` | `lifetime` | Enum | `per-record` | Integrity worker |
| `«future»` | `status` | Enum | `planned` | Windows Hello, albums, notes, trash |
| `«PII»` | `classification` | Enum | `confidential` | Names, journal text, secrets, DOB |

### 12.3 Profile constraints

| ID | Constraint | Applies to |
|---|---|---|
| `CON-PRF-01` | Every `«PII»` property must be inside a `«vaultRecord»` or a `«transient»` object. | Model-wide |
| `CON-PRF-02` | No `«plaintext»` element may carry `«PII»`. | Manifest, prefs |
| `CON-PRF-03` | Every `«transient»` element must be reachable from `VaultSession.wipe()`. | Session, payloads |
| `CON-PRF-04` | Only `«shell»` elements may touch `FilePort`. | Components |
| `CON-PRF-05` | Only `«port»` interfaces may cross the renderer/shell trust boundary. | Components |
| `CON-PRF-06` | `«future»` elements must not appear in as-is diagrams. | Profile use |
| `CON-PRF-07` | Every `«vaultRecord»` must own exactly one `ItemKeyWrap`. | Records |
| `CON-PRF-08` | Every `«worker»` element must terminate after one record. | Integrity |

### 12.4 Profile diagram notes

- Draw the profile as a package containing stereotype definitions with their base metaclasses.
- Show `«vaultRecord»` as an extension of `Class`, with tagged values in a compartment.
- Show `«transient»` as an extension of `Class`, applied to the three payload classes and the session.
- Show `«PII»` as an extension of `Property`, applied to name, journal text, secret value, and DOB.
- Show `«future»` as a separate profile package, not applied to any as-is element.
- Add a note: “The renderer is untrusted; the shell is trusted; the profile marks the boundary.”
- Do not use the profile to imply encryption of `manifest.prefs`; it is explicitly plaintext.

## 13. Activity diagram models

Each activity uses partitions (swimlanes), a single initial node, decision nodes with guarded flows, a merge, and a final node. Node IDs are stable for diagram authoring.

### 13.1 `AD-01` Create Vault

Partitions: Owner, AuthController, CryptoCore, Shell, FileSystem.

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner enters passphrase and confirmation | `N03` |
| `N03` | action | `vaultPassScore(pass)` | `N04` |
| `N04` | decision | score ≥ 3? | yes → `N05`; no → `E01` |
| `E01` | action | show “choose a stronger passphrase” | `N02` |
| `N05` | action | compare passphrase and confirmation | `N06` |
| `N06` | decision | match? | yes → `N07`; no → `E02` |
| `E02` | action | show mismatch, shake confirmation | `N02` |
| `N07` | action | Owner picks a folder | `N08` |
| `N08` | decision | folder chosen? | yes → `N09`; no → `END-1` |
| `N09` | decision | `myvault.cvault` already exists in that folder? | no → `N10`; yes → `E04` |
| `E04` | action | “a vault already exists there. open it instead.” | `N02` |
| `N10` | action | `bip39Generate()` → 12 words | `N11` |
| `N11` | action | `createVault(pass, seed)` → derive KEK_p, KEK_s; generate DEK; wrap twice; return manifest + raw DEK | `N12` |
| `N12` | action | receive manifest `{v, createdAt, iters, vaultId, wrap, seedWrap, tamperIdx:0, prefs}` | `N13` |
| `N13` | action | import DEK as non-extractable key (`pendingDek`); wipe raw DEK | `N14` |
| `N14` | action | `saveVault()`: shell writes empty container atomically; adopt indexed token | `N15` |
| `N15` | decision | write succeeded? | yes → `N16`; no → `E03` |
| `E03` | action | show write error | `END-2` |
| `N16` | action | show 12 words once; require “I saved them” | `N17` |
| `N17` | decision | confirmed? | yes → `N18`; no → `N16` |
| `N18` | action | `state.dek = pendingDek`; set `unlocked = true`; render empty grid | `END-3` |
| `END-1` | final | canceled | — |
| `END-2` | final | failure | — |
| `END-3` | final | success | — |

### 13.2 `AD-02` Unlock with Passphrase

Partitions: Owner, AuthController, CryptoCore, IntegrityWorker, Store, Shell.

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner submits passphrase | `N03` |
| `N03` | action | derive KEK with PBKDF2-SHA-256 600k and `manifest.wrap.salt` | `N04` |
| `N04` | action | `vaultUnwrap(kek, manifest.wrap)` | `N05` |
| `N05` | decision | DEK unwrapped? | yes → `N06`; no → `E01` |
| `E01` | action | “Incorrect passphrase. Please try again.”; clear input; stay locked | `END-1` |
| `N06` | action | import DEK as non-extractable AES key; wipe raw | `N07` |
| `N07` | action | start integrity sample (up to 3 records, round-robin) | `N08` |
| `N08` | action | for each record: unwrap item key; decrypt name; decrypt payload if present; wipe plaintext | `N09` |
| `N09` | decision | any failure? | yes → `E02`; no → `N10` |
| `E02` | action | wipe keys/caches; show tamper warning; stay locked | `END-2` |
| `N10` | action | persist new `tamperIdx` via `saveManifest()` (Electron: indexed save; header-only only without a store token; full save if a legacy life migration added a record) | `N11` |
| `N11` | decision | save succeeded? | yes → `N12`; no → `E03` |
| `E03` | action | show save error; stay locked | `END-3` |
| `N12` | action | `enterWithDek`; render grid; show unlocked screen | `END-4` |
| `END-1` | final | rejected | — |
| `END-2` | final | tampered | — |
| `END-3` | final | failed | — |
| `END-4` | final | unlocked | — |

Concurrent expansion: the three sampled records may be verified in parallel by `checkIndexedIntegrity`, but only one record’s ciphertext is resident at a time in the Electron worker path.

### 13.3 `AD-03` Seed Recovery

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner enters 12 words | `N03` |
| `N03` | action | normalize lowercase, split on whitespace | `N04` |
| `N04` | decision | exactly 12 words? | yes → `N05`; no → `E01` |
| `E01` | action | “enter all 12 words” | `N02` |
| `N05` | action | `bip39Validate` → entropy or null | `N06` |
| `N06` | decision | checksum valid? | yes → `N07`; no → `E02` |
| `E02` | action | “those words don’t look right” | `N02` |
| `N07` | action | derive KEK from phrase + `manifest.seedWrap.salt` | `N08` |
| `N08` | action | unwrap DEK | `N09` |
| `N09` | decision | success? | yes → `N10`; no → `E03` |
| `E03` | action | “those words don’t unlock this vault” | `END-1` |
| `N10` | action | import DEK; run tamper check | `N11` |
| `N11` | decision | tampered? | yes → `E04`; no → `N12` |
| `E04` | action | show tamper warning; stay locked | `END-2` |
| `N12` | action | persist cursor; enter unlocked | `END-3` |

### 13.4 `AD-04` Change Passphrase

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | enter current passphrase, new passphrase, 12-word seed | `N03` |
| `N03` | action | verify current passphrase and unwrap DEK | `N04` |
| `N04` | decision | current correct? | yes → `N05`; no → `E01` |
| `E01` | action | “current passphrase is wrong” | `END-1` |
| `N05` | action | validate seed checksum | `N06` |
| `N06` | decision | 12 valid words? | yes → `N07`; no → `E02` |
| `E02` | action | seed error | `END-2` |
| `N07` | action | unwrap DEK with seed KEK as a safety gate | `N08` |
| `N08` | decision | seed unlocks vault? | yes → `N09`; no → `E03` |
| `E03` | action | “those words don’t unlock this vault” | `END-3` |
| `N09` | action | generate fresh salt; derive new KEK; wrap DEK | `N10` |
| `N10` | action | wipe raw DEK; replace `manifest.wrap`; set `iters` | `N11` |
| `N11` | action | `saveVault()` (indexed save on Electron) | `N12` |
| `N12` | decision | save ok? | yes → `N13`; no → `E04` |
| `E04` | action | show save error; disk still holds the old wrap until a successful save | `END-4` |
| `N13` | action | toast “passphrase changed”; old passphrase no longer works | `END-5` |

### 13.5 `AD-05` Rotate Recovery Seed

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | enter current passphrase | `N03` |
| `N03` | action | verify passphrase; unwrap DEK | `N04` |
| `N04` | decision | correct? | yes → `N05`; no → `E01` |
| `E01` | action | error; abort | `END-1` |
| `N05` | action | generate fresh 12-word seed | `N06` |
| `N06` | action | derive KEK from new seed + fresh salt | `N07` |
| `N07` | action | wrap DEK under new seed KEK | `N08` |
| `N08` | action | stage `manifest.seedWrap` + phrase; show phrase | `N09` |
| `N09` | decision | Owner confirms saved? | yes → `N10`; no → `E02` |
| `E02` | action | cancel; keep old seed wrap; wipe staged phrase | `END-2` |
| `N10` | action | commit staged manifest; save | `N11` |
| `N11` | decision | save ok? | yes → `N12`; no → `E03` |
| `E03` | action | show save error; disk still holds the old seed wrap until a successful save | `END-3` |
| `N12` | action | old words die; toast | `END-4` |

### 13.6 `AD-06` Import Files via Dialog

Partitions: Owner, GridController, Shell, FileSystem, CryptoCore, Store.

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner clicks add / `Ctrl+I` | `N03` |
| `N03` | action | Shell dialog returns real paths; mint allowed import set | `N04` |
| `N04` | decision | paths returned? | yes → `N05`; no → `END-1` |
| `N05` | action | per path: derive name; stat size | `N05a` |
| `N05a` | decision | `importFileSize` available? | yes → `N06`; no → `E02` |
| `N06` | decision | `importFits(projected, size, name)`? | yes → `N07`; no → `E02` |
| `N07` | action | read bytes through shell | `N08` |
| `N08` | decision | `importFits(projected, bytes.length, name)`? | yes → `N09`; no → `E02` |
| `N09` | action | build `File`; append path to `srcPaths`; advance projection | `N10` |
| `E02` | action | count refused; keep original | `N10` |
| `N10` | decision | more paths? | yes → `N05`; no → `N11` |
| `N11` | decision | any files survived preflight? | yes → `N12`; no → `N22` |
| `N12` | decision | session still active? | yes → `N13`; no → `END-4` |
| `N13` | decision | `file.size` ≤ 2 GiB? | yes → `N14`; no → `E01` |
| `E01` | action | count skipped-big | `N20` |
| `N14` | decision | `importFits(currentBytes, file.size, name)`? | yes → `N15`; no → `E05` |
| `E05` | action | count skipped-capacity; keep original | `N20` |
| `N15` | decision | MIME starts with `image/`? | yes → `N16`; no → `N17` |
| `N16` | action | `stripExif` → canvas JPEG 0.92 | `N18` |
| `N17` | action | keep original bytes; kind = video or doc | `N18` |
| `N18` | action | `encryptFile`: item key, encrypted name, encrypted payload, wrapped key | `N19` |
| `N19` | decision | projected vault size ≤ 1.9 GiB? | yes → `N21`; no → `E03` |
| `E03` | action | discard record; count skipped-capacity | `N20` |
| `N21` | action | append record; update name cache; add to `imported` if path | `N20` |
| `N20` | decision | more files? | yes → `N12`; no → `N23` |
| `N23` | decision | any added? | yes → `N24`; no → `N25` |
| `N24` | action | `saveVault()`; render grid; `pendingOriginals.push(...imported)` | `N26` |
| `N25` | action | toast skip summary; originals kept | `END-3` |
| `N26` | decision | imported paths and originals mode = delete? | yes → `AD-08`; no → `END-2` |
| `N22` | action | toast refusal/unreadable summary; originals kept | `END-3` |
| `END-1` | final | canceled | — |
| `END-2` | final | imported | — |
| `END-3` | final | nothing imported | — |
| `END-4` | final | aborted by lock | — |

Notes: if the bridge exposes `pickFiles` but not `importFileSize`, every path is refused rather than imported without a size preflight. Read/stat errors are counted as unreadable and skipped. The dialog preflight already caps each file below 1.9 GiB, so the 2 GiB branch only fires for drag-and-drop or an older bridge; a lock during the loop aborts before the next file, and records already appended stay in memory (ciphertext only) until a later save.

### 13.7 `AD-07` Import Files via Drag-and-Drop

Same as `AD-06` with these differences:

- No Shell dialog and no real paths; `srcPaths` is empty.
- No `importFileSize` preflight; `file.size` is used.
- No `pendingOriginals` entry, so `AD-08` is never reached.
- The hidden file input fallback follows the same no-path path.

### 13.8 `AD-08` Verify Imported Records and Delete Originals

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | decision | originals mode = delete and pending files exist? | yes → `N03`; no → `END-1` |
| `N03` | action | re-read vault from disk (indexed records or full parse) | `N04` |
| `N04` | action | for each pending file: find record by id | `N05` |
| `N05` | decision | record found? | yes → `N06`; no → `E01` |
| `E01` | action | return failing file name | `END-2` |
| `N06` | action | unwrap item key; decrypt payload from disk; compare length to `size`; wipe | `N07` |
| `N07` | decision | decrypt + length OK? | yes → `N08`; no → `E02` |
| `E02` | action | return failing file name | `END-2` |
| `N08` | decision | more files? | yes → `N04`; no → `N09` |
| `N09` | action | Shell shows confirmation listing files (max 20 shown) | `N10` |
| `N10` | decision | confirmed? | yes → `N11`; no → `END-3` |
| `N11` | action | store normalized single-use confirmed set; remove from allowed imports | `N12` |
| `N12` | action | renderer asks delete with paths | `N13` |
| `N13` | action | Shell intersects with confirmed set; burns set | `N14` |
| `N14` | action | for each path: refuse vault file; unlink; collect result | `N15` |
| `N15` | action | show per-file report; remove deleted from pending | `END-4` |
| `END-1` | final | no offer | — |
| `END-2` | final | verification failed; keep originals | — |
| `END-3` | final | user kept originals | — |
| `END-4` | final | deleted or reported | — |

### 13.9 `AD-09` Open Media Viewer

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner clicks a grid cell or gallery tile | `N03` |
| `N03` | action | increment viewer sequence; show overlay; reset zoom; clear previous media | `N04` |
| `N04` | action | resolve record by id | `N05` |
| `N05` | decision | record exists and is a file kind? | yes → `N06`; no → `END-1` |
| `N06` | action | unwrap item key | `N07` |
| `N07` | action | decrypt name; show title, date, MIME, size | `N08` |
| `N08` | decision | kind? | photo → `N09`; video → `N10`; PDF → `N11`; text → `N12`; other → `N13` |
| `N09` | action | decrypt bytes → blob URL → `<img>` | `N14` |
| `N10` | action | decrypt bytes → blob URL → `<video>` | `N14` |
| `N11` | action | ensure pdf.js; render page to canvas | `N14` |
| `N12` | action | read first 200 KiB; `textContent`; truncation notice | `N14` |
| `N13` | action | show file icon + metadata | `N14` |
| `N14` | action | release previous viewer URL | `N15` |
| `N15` | action | start chrome auto-hide (2.5 s) | `END-2` |
| `END-1` | final | nothing to show | — |
| `END-2` | final | viewer open | — |

### 13.10 `AD-10` Export Decrypted Copy

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner triggers export | `N03` |
| `N03` | action | Shell save dialog returns destination; mint `lastExportDst` | `N04` |
| `N04` | decision | destination chosen? | yes → `N05`; no → `END-1` |
| `N05` | action | unwrap item key; decrypt payload | `N06` |
| `N06` | decision | session still active? | yes → `N07`; no → `END-2` |
| `N07` | action | Shell writes plaintext to `lastExportDst` | `N08` |
| `N08` | action | wipe plaintext buffer | `N09` |
| `N09` | action | toast “exported” | `END-3` |

### 13.11 `AD-11` Delete Item

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner clicks delete / presses `Delete` | `N03` |
| `N03` | action | first click arms the button (“click again to delete”); auto-disarm after 4 s | `N04` |
| `N04` | decision | second click within 4 s? | yes → `N05`; no → `END-1` |
| `N05` | action | remove record from `state.items` (record + wrapped key) | `N06` |
| `N06` | action | close PDF document | `N07` |
| `N07` | action | save vault | `N08` |
| `N08` | decision | save ok? | yes → `N09`; no → `E01` |
| `E01` | action | save-writer error toast; record already removed in memory | `END-2` |
| `N09` | action | render grid; close overlay (releases viewer URL); toast | `END-3` |

### 13.12 `AD-12` Save Journal Entry

| Node | Type | Action / condition | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | action | Owner selects a day; enters text and/or mood | `N03` |
| `N03` | action | load or create `JournalYear` | `N04` |
| `N04` | decision | text blank and mood empty? | yes → `N05`; no → `N06` |
| `N05` | action | delete `days[key]` | `N07` |
| `N06` | action | set `days[key] = {text, mood, updatedAt}` | `N07` |
| `N07` | action | serialize year blob | `N08` |
| `N08` | action | encrypt new journal record | `N09` |
| `N09` | decision | session active? | yes → `N10`; no → `END-1` |
| `N10` | action | remove old record for that year | `N11` |
| `N11` | action | append new record; update cache | `N12` |
| `N12` | action | save vault; re-render calendar/list | `END-2` |

### 13.13 Additional activities

| ID | Activity | Flow summary | Partitions |
|---|---|---|---|
| `AD-13` | Save Secret | read form → require label/secret → encrypt → replace old if editing → append/cache → save → clear/render | Owner, SecretsController, Crypto, Store |
| `AD-14` | Copy Secret | click copy → shell writes → hash → 30 s timer → compare → clear or preserve → retry/lock clear | Owner, SecretsController, Shell, Clipboard |
| `AD-15` | Toggle Gallery | toggle → build items → mount controller → hydrate 5-job pool → progress → click opens viewer → exit destroys | Owner, GalleryController, ThumbnailService, Viewer |
| `AD-16` | Lock Vault | trigger → increment session → stop timers/rAF → release URLs → clear caches/DOM → drop DEK → clear clipboard/originals → locked screen | Owner, AppController, VaultSession, Shell |
| `AD-17` | Save Vault | choose indexed/full (header-only only as a no-token fallback) → write temp → sync → fingerprint check → rename → update index/byteLength | Store, Shell, FileSystem |
| `AD-18` | Tamper Check | sort ids → sample min(3,N) from cursor → decrypt name/payload → fail = tampered → advance cursor | Crypto, Worker, Store |
| `AD-19` | Search Files | query → ensure names → lowercase → empty = all → substring filter → render count/grid | Owner, GridController, Crypto |
| `AD-20` | Year/Life Progress | read year/life data → compute elapsed/remaining → draw grid/meridian → render stats | Owner, LifeController, JournalController |
| `AD-21` | Backup, Reveal, Forget | backup → save dialog → copy encrypted file; reveal → shell shows file; forget → clear shell bookmark; no decrypt in any branch | Owner, SettingsController, Shell, FileSystem |

### 13.14 Activity diagram notes

- Draw the owner actions in the left lane and system actions in the right lanes.
- Use a decision diamond for every guard in the tables.
- Use a merge diamond before loops.
- Show the 2 GiB and 1.9 GiB guards as separate decisions; they have different messages and different rollback behavior.
- Show the “encrypt first, swap after” order in `AD-12` with a note: a crash can only leave the old record.
- Show `AD-08` as a separate activity invoked from `AD-06`, not as an inline branch.
- Show `AD-16` as the common final path for manual lock, idle lock, and quit.
- Do not draw network actions; there are none.

---

## 14. State machine models

### 14.1 `SM-01` Vault lifecycle

States: `NoVault`, `Loading`, `Locked`, `Unlocking`, `Unlocked`, `Saving`, `SaveFailed`, `Tampered`, `Closed`.

| State | Entry action | Do activity | Exit action |
|---|---|---|---|
| `NoVault` | clear path/manifest/items | show welcome | — |
| `Loading` | `loading = true`; disable unlock | read/index manifest | `loading = false` |
| `Locked` | `dek = null`; `unlocked = false`; wipe caches | show locked screen | — |
| `Unlocking` | disable submit; show progress | derive/unwrap/tamper sample | re-enable submit |
| `Unlocked` | `unlocked = true`; render grid | accept user actions; idle timer | wipe on exit |
| `Saving` | enqueue save | write/rename | update byteLength |
| `SaveFailed` | toast error | keep in-memory state | return to `Unlocked` |
| `Tampered` | wipe keys; show warning | stay locked | manual dismiss → `Locked` |
| `Closed` | clear timers | — | — |

Transitions:

| From | Event | Guard | Action | To |
|---|---|---|---|---|
| `NoVault` | create requested | bridge available | `AD-01` | `Unlocking` → `Unlocked` |
| `NoVault` | open requested | file chosen | load manifest | `Loading` |
| `Loading` | manifest valid | — | show locked | `Locked` |
| `Loading` | invalid/oversize | — | toast | `NoVault` |
| `Locked` | passphrase submitted | — | `AD-02` | `Unlocking` |
| `Locked` | seed submitted | — | `AD-03` | `Unlocking` |
| `Unlocking` | DEK + integrity OK | — | enter | `Unlocked` |
| `Unlocking` | wrong credential | — | error | `Locked` |
| `Unlocking` | tamper detected | — | wipe/warn | `Tampered` |
| `Unlocking` | lock requested | — | invalidate session | `Locked` |
| `Unlocked` | lock requested | — | `AD-16` | `Locked` |
| `Unlocked` | idle timeout | idleMin > 0 | `AD-16` | `Locked` |
| `Unlocked` | save requested | — | `AD-17` | `Saving` |
| `Saving` | success | — | update size | `Unlocked` |
| `Saving` | failure | — | toast | `SaveFailed` |
| `SaveFailed` | acknowledged | — | — | `Unlocked` |
| `Unlocked` | window closed | — | clear clipboard | `Closed` |
| `Tampered` | dismissed | — | — | `Locked` |

### 14.2 `SM-02` Auth screen

States: `Welcome`, `CreateForm`, `SeedDisplay`, `LockedForm`, `SeedRecoveryForm`, `Unlocking`, `Unlocked`, `Settings`.

| From | Event | Guard | To |
|---|---|---|---|
| `Welcome` | “create a vault” | — | `CreateForm` |
| `Welcome` | “open a vault” | path chosen | `LockedForm` |
| `CreateForm` | valid pass + folder | score ≥ 3, match | `SeedDisplay` |
| `CreateForm` | invalid input | — | `CreateForm` |
| `SeedDisplay` | “I saved them” | — | `Unlocked` |
| `LockedForm` | passphrase submit | — | `Unlocking` |
| `LockedForm` | “forgot passphrase” | — | `SeedRecoveryForm` |
| `SeedRecoveryForm` | valid 12 words | checksum + unwrap | `Unlocking` |
| `SeedRecoveryForm` | back | — | `LockedForm` |
| `Unlocking` | success | integrity pass | `Unlocked` |
| `Unlocking` | failure | — | `LockedForm` |
| `Unlocked` | settings | — | `Settings` |
| `Settings` | back | — | `Unlocked` |
| `Unlocked` | lock | — | `LockedForm` |

### 14.3 `SM-03` Viewer

States: `Closed`, `Opening`, `Photo`, `Video`, `Pdf`, `Text`, `DocInfo`, `Error`, `Fullscreen`.

| From | Event | Guard | Action | To |
|---|---|---|---|---|
| `Closed` | item click | file kind | show overlay | `Opening` |
| `Opening` | photo decrypted | — | set `<img>` | `Photo` |
| `Opening` | video decrypted | — | set `<video>` | `Video` |
| `Opening` | PDF loaded | pdf.js ready | render page | `Pdf` |
| `Opening` | text decoded | — | set `textContent` | `Text` |
| `Opening` | other doc | — | show metadata | `DocInfo` |
| `Opening` | decrypt/load failure | — | show error | `Error` |
| `Photo` | `←`/`→` | — | `openItem` | `Opening` |
| `Video` | Space | — | play/pause | `Video` |
| `Pdf` | prev/next/zoom | — | re-render | `Pdf` |
| any | `F` | — | fullscreen | `Fullscreen` |
| `Fullscreen` | `F`/`Esc` | — | exit | previous |
| any | `Esc`/close | — | release URL | `Closed` |
| any | lock | — | release URL | `Closed` |
| `Error` | close | — | — | `Closed` |

### 14.4 `SM-04` Journal pane

States: `Closed`, `LoadingYear`, `Browsing`, `EditingDay`, `Searching`, `YearProgress`, `LifeProgress`, `Error`.

| From | Event | Guard | To |
|---|---|---|---|
| `Closed` | journal tab | unlocked | `LoadingYear` |
| `LoadingYear` | year loaded | — | `Browsing` |
| `LoadingYear` | decrypt failure | — | `Browsing` (empty year) |
| `Browsing` | day click | — | `EditingDay` |
| `EditingDay` | save | — | `Browsing` |
| `EditingDay` | cancel | — | `Browsing` |
| `Browsing` | search input | non-empty | `Searching` |
| `Searching` | clear | — | `Browsing` |
| `Browsing` | year button | — | `YearProgress` |
| `YearProgress` | life card | life data exists | `LifeProgress` |
| `LifeProgress` | back | — | `YearProgress` |
| `YearProgress` | close | — | `Browsing` |
| `Browsing` | vault tab | — | `Closed` |
| `Browsing` | lock | — | `Closed` |

### 14.5 `SM-05` Secrets pane

States: `Closed`, `Browsing`, `Editing`, `Revealing`, `Copying`, `Deleting`.

| From | Event | Guard | To |
|---|---|---|---|
| `Closed` | secrets tab | unlocked | `Browsing` |
| `Browsing` | new/edit | — | `Editing` |
| `Editing` | save | label + secret valid | `Browsing` |
| `Editing` | cancel | — | `Browsing` |
| `Browsing` | reveal press | secret row | `Revealing` |
| `Revealing` | release | — | `Browsing` |
| `Browsing` | copy | value exists | `Copying` |
| `Copying` | shell ack | — | `Browsing` |
| `Browsing` | delete | confirmed | `Deleting` |
| `Deleting` | saved | — | `Browsing` |
| `Browsing` | lock | — | `Closed` |

### 14.6 `SM-06` Gallery

States: `Closed`, `Mounting`, `Hydrating`, `Active`, `Exiting`, `Error`.

| From | Event | Guard | Action | To |
|---|---|---|---|---|
| `Closed` | `G`/`Ctrl+G` | unlocked | build items | `Mounting` |
| `Mounting` | controller mounted | — | start pool | `Hydrating` |
| `Hydrating` | progress | — | update pill | `Hydrating` |
| `Hydrating` | complete | — | hide progress | `Active` |
| `Hydrating` | abort | lock/exit | destroy | `Closed` |
| `Active` | tile click | — | open viewer | `Active` |
| `Active` | `Esc`/exit | — | destroy | `Exiting` |
| `Exiting` | destroyed | — | restore grid | `Closed` |
| `Error` | exit | — | destroy | `Closed` |

### 14.7 `SM-07` Save pipeline

States: `Idle`, `Queued`, `Writing`, `Syncing`, `Committing`, `Done`, `Failed`.

| From | Event | Guard | Action | To |
|---|---|---|---|---|
| `Idle` | save requested | — | enqueue | `Queued` |
| `Queued` | prior save done | — | open temp | `Writing` |
| `Writing` | bytes written | — | fsync | `Syncing` |
| `Syncing` | synced | — | fingerprint check | `Committing` |
| `Committing` | fingerprint match | — | rename | `Done` |
| `Committing` | fingerprint mismatch | — | unlink temp | `Failed` |
| `Writing`/`Syncing` | I/O error | — | unlink temp | `Failed` |
| `Done` | — | — | notify caller | `Idle` |
| `Failed` | — | — | notify caller; next save proceeds | `Idle` |

### 14.8 `SM-08` Clipboard secret

States: `Empty`, `Copied`, `Expiring`, `Cleared`, `Retained`.

| From | Event | Guard | Action | To |
|---|---|---|---|---|
| `Empty` | copy | text non-empty | write; hash; start 30 s | `Copied` |
| `Copied` | 30 s timer | clipboard hash matches | clear | `Cleared` |
| `Copied` | 30 s timer | clipboard changed | keep digest | `Retained` |
| `Copied` | lock/quit | — | attempt clear | `Cleared`/`Retained` |
| `Copied` | clear request | — | attempt clear | `Cleared` |
| `Cleared` | copy | — | write | `Copied` |
| `Retained` | lock/quit | — | retry clear | `Cleared`/`Retained` |

### 14.9 `SM-09` Integrity check

States: `Idle`, `Sampling`, `Verifying`, `Passed`, `Tampered`, `TimedOut`, `Aborted`.

| From | Event | Guard | To |
|---|---|---|---|
| `Idle` | unlock success | items > 0 | `Sampling` |
| `Sampling` | 3 records selected | — | `Verifying` |
| `Verifying` | all decrypt | — | `Passed` |
| `Verifying` | any failure | — | `Tampered` |
| `Verifying` | 60 s elapsed | — | `TimedOut` |
| `Verifying` | lock/load | — | `Aborted` |
| `Passed` | — | — | `Idle` |
| `Tampered` | — | — | `Idle` (vault stays locked) |
| `TimedOut` | — | — | `Idle` (vault stays locked) |

### 14.10 `SM-10` Import pipeline

States: `Idle`, `Picking`, `Preflighting`, `Reading`, `Transforming`, `Encrypting`, `Saving`, `Verifying`, `OfferingDelete`, `Done`, `Cancelled`.

| From | Event | Guard | To |
|---|---|---|---|
| `Idle` | add files | unlocked | `Picking` |
| `Picking` | paths returned | non-empty | `Preflighting` |
| `Picking` | canceled | — | `Cancelled` |
| `Preflighting` | size/capacity OK | — | `Reading` |
| `Preflighting` | refused | — | `Done` (skip) |
| `Reading` | bytes read | — | `Transforming` |
| `Transforming` | image | — | `Encrypting` |
| `Transforming` | video/doc | — | `Encrypting` |
| `Encrypting` | record built | — | `Saving` |
| `Saving` | vault saved | — | `Verifying` |
| `Verifying` | pass + delete mode | — | `OfferingDelete` |
| `Verifying` | pass + keep mode | — | `Done` |
| `Verifying` | fail | — | `Done` (keep originals) |
| `OfferingDelete` | confirmed | — | `Done` |
| `OfferingDelete` | declined | — | `Done` |
| any | lock | — | `Cancelled` |

### 14.11 `SM-11` Window chrome

States: `Focused`, `Unfocused`, `Maximized`, `Unmaximized`.

| From | Event | To |
|---|---|---|
| `Focused` | blur | `Unfocused` |
| `Unfocused` | focus | `Focused` |
| `Unmaximized` | maximize event | `Maximized` |
| `Maximized` | unmaximize event | `Unmaximized` |
| any | close | terminated |

### 14.12 State machine notes

- Draw `SM-01` as the top-level machine; the other machines are sub-machines or separate frames.
- Use entry/exit actions in the state compartments.
- Show `Tampered` and `TimedOut` as terminal-adjacent states that always return to `Locked`, never to `Unlocked`.
- Show `SM-07` as a single save job; the queue itself is a separate object with its own ordering.
- Show `SM-08` as a timed state machine with a 30 s transition and a digest guard.
- Show `SM-10` as a composite with a loop over files.
- Do not model a “logged in user” state; there is no account.

---

## 15. Sequence diagram models

### 15.1 Lifelines used

| Lifeline | Object | Type |
|---|---|---|
| `OWNER` | Vault Owner | Actor |
| `UI` | Renderer / AppController | Object |
| `AUTH` | AuthController | Object |
| `GRID` | VaultGridController | Object |
| `VIEW` | ViewerController | Object |
| `JRN` | JournalController | Object |
| `SEC` | SecretsController | Object |
| `GAL` | GalleryController | Object |
| `CRYPTO` | CryptoCore | Object |
| `WORKER` | IntegrityWorker | Object |
| `STORE` | Persistence / IndexedStore | Object |
| `SHELL` | Electron main / Tauri backend | Object |
| `FS` | File System | Object |
| `OS` | Operating System | Object |
| `CLIP` | Clipboard | Object |
| `PDF` | PDF.js | Object |
| `DISPLAY` | Display/GPU | Object |

### 15.2 `SEQ-01` Create Vault

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | create vault | Welcome screen |
| 2 | UI → AUTH | `handleCreate` | passphrase + confirmation |
| 3 | AUTH → CRYPTO | `vaultPassScore(pass)` | score 0–4 |
| 4 | AUTH → OWNER | score error (if < 3) | alternate |
| 5 | AUTH → SHELL | `pickFolder()` | native dialog |
| 6 | SHELL → FS | choose directory | — |
| 7 | SHELL → AUTH | folder path | trusted |
| 8 | AUTH → SHELL | `exists(vaultPath)` | refuse an existing vault |
| 9 | AUTH → CRYPTO | `bip39Generate()` | 12 words |
| 10 | AUTH → CRYPTO | `createVault(pass, seed)` | derive KEKs, DEK, wraps |
| 11 | CRYPTO → AUTH | `{manifest, dekRaw}` | raw DEK one-time |
| 12 | AUTH → CRYPTO | `vaultImportAESKey(dekRaw)` | `pendingDek`, non-extractable |
| 13 | AUTH → CRYPTO | `vaultWipeRaw(dekRaw)` | wipe |
| 14 | AUTH → SHELL | `saveVault()` → `writeFileAtomic(vaultPath, emptyContainer)` | — |
| 15 | SHELL → FS | temp write + rename | atomic |
| 16 | SHELL → AUTH | `openIndexed` token | adopt indexed I/O |
| 17 | AUTH → OWNER | show seed once | `screen-seed` |
| 18 | OWNER → AUTH | “I saved them” | confirmation |
| 19 | AUTH → UI | `state.dek = pendingDek`; render grid | unlocked |

### 15.3 `SEQ-02` Unlock with Passphrase (Electron indexed path)

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | submit passphrase | locked screen |
| 2 | UI → AUTH | `handleUnlock` | disable submit |
| 3 | AUTH → CRYPTO | `unlockWithPass(manifest, pass)` | PBKDF2 600k |
| 4 | CRYPTO → AUTH | raw DEK or null | — |
| 5 | AUTH → CRYPTO | `vaultImportAESKey(dekRaw)` + wipe | — |
| 6 | AUTH → STORE | `checkIndexedIntegrity(manifest, dek, items, readPayload, valid, verifyRecord)` | sample 3; worker path on Electron |
| 7 | STORE → SHELL | `readRecordChunk(token, id, offset, length)` | 4 MiB chunks |
| 8 | SHELL → FS | read record bytes | — |
| 9 | SHELL → STORE | chunk | — |
| 10 | STORE → CRYPTO | `tamperSample` per record | unwrap + decrypt |
| 11 | CRYPTO → STORE | `{tampered, tamperIdx}` | — |
| 12 | STORE → AUTH | integrity result | — |
| 13 | AUTH → STORE | `saveManifest()` | cursor update |
| 14 | STORE → STORE | `saveVault()` | Electron indexed session has a token |
| 15 | STORE → SHELL | `saveIndexed(token, manifest, records)` | unchanged ciphertext reused |
| 16 | SHELL → FS | temp + rename | atomic |
| 17 | AUTH → UI | `enterWithDek`; render grid | unlocked |

Alternate: incorrect passphrase at step 4 → error, stay locked. Tamper at step 11 → wipe, warning, stay locked. If a legacy life migration added a record during unlock, step 13 uses a full save instead of the manifest change. The header-only `writeManifestAtomic` path is a fallback for sessions without a store token; Tauri has no such bridge method and falls back to a full save.

### 15.4 `SEQ-03` Seed Recovery

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | forgot passphrase | locked screen |
| 2 | UI → AUTH | show seed recovery | `screen-locked` seed form |
| 3 | OWNER → AUTH | 12 words | — |
| 4 | AUTH → CRYPTO | `unlockWithSeed(manifest, phrase)` | validate + derive |
| 5 | CRYPTO → AUTH | raw DEK or null | — |
| 6 | AUTH → CRYPTO | import + wipe | — |
| 7 | AUTH → STORE | integrity sample | same as `SEQ-02` |
| 8 | STORE → AUTH | result | — |
| 9 | AUTH → STORE | persist cursor | — |
| 10 | AUTH → UI | enter unlocked | — |

### 15.5 `SEQ-04` Lock

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | lock / idle timeout | manual or timer |
| 2 | UI → UI | `lock()` | — |
| 3 | UI → UI | `sessionId++` | invalidate async |
| 4 | UI → UI | stop idle timer, rAF, media | — |
| 5 | UI → UI | revoke every object URL | `state.urls` |
| 6 | UI → UI | clear name/thumb/journal/secret/life caches | — |
| 7 | UI → UI | drop `state.dek`; `unlocked = false` | — |
| 8 | UI → DISPLAY | clear viewer, gallery, DOM plaintext | — |
| 9 | UI → SHELL | `clearCopiedSecret()` | Electron only |
| 10 | UI → UI | clear pending originals | — |
| 11 | UI → OWNER | show locked screen | — |

### 15.6 `SEQ-05` Import via Dialog

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | add files | `Ctrl+I` |
| 2 | UI → SHELL | `pickFiles()` | native dialog |
| 3 | SHELL → UI | paths[] | trusted, minted |
| 4 | UI → SHELL | `importFileSize(path)` per file | stat |
| 5 | UI → UI | `importFits(projected, size, name)` | preflight |
| 6 | UI → SHELL | `readFile(path)` | bytes |
| 7 | SHELL → FS | read | 2 GiB guard |
| 8 | UI → UI | `stripExif(file)` if image | canvas JPEG |
| 9 | UI → CRYPTO | `wrapItemKey(dek, itemKeyRaw)` | — |
| 10 | UI → CRYPTO | `encText(itemKey, name)` | — |
| 11 | UI → CRYPTO | `encBytes(itemKey, bytes)` | — |
| 12 | UI → UI | append record; update caches | — |
| 13 | UI → STORE | `saveVault()` | indexed save |
| 14 | STORE → SHELL | `saveIndexed(token, manifest, records)` | — |
| 15 | SHELL → FS | temp write + rename | atomic |
| 16 | UI → GRID | `renderGrid()` | — |
| 17 | UI → UI | `maybeOfferOriginalsDelete()` | if paths |

Alternate: if `importFileSize` is absent, the path is refused before any read (older bridge without preflight).

### 15.7 `SEQ-06` Import via Drag-and-Drop

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | drop files | `wireWindowDrop` |
| 2 | UI → UI | `handleFiles(files, [])` | no paths |
| 3 | UI → UI | size/capacity checks | `file.size` |
| 4 | UI → CRYPTO | encrypt name/payload/key | — |
| 5 | UI → STORE | save | — |
| 6 | UI → GRID | render | — |
| 7 | UI → OWNER | toast counts | no originals offer |

### 15.8 `SEQ-07` Open Photo

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → VIEW | click cell | — |
| 2 | VIEW → VIEW | increment sequence; show overlay; reset zoom | — |
| 3 | VIEW → CRYPTO | `unwrapItemKey(dek, rec)` | — |
| 4 | VIEW → CRYPTO | `decText(itemKey, {nameIv, name})` | title |
| 5 | VIEW → STORE | `recordBytes(rec)` | memory or chunks |
| 6 | STORE → SHELL | `readRecordChunk` (if indexed) | — |
| 7 | VIEW → CRYPTO | `decBytes(itemKey, photoIv, bytes)` | plaintext |
| 8 | VIEW → DISPLAY | `URL.createObjectURL(blob)`; set `<img>` | — |
| 9 | VIEW → UI | start 2.5 s chrome fade | — |
| 10 | VIEW → VIEW | release previous URL | — |

### 15.9 `SEQ-08` Open Video

Same as `SEQ-07`, with these changes:

- After decrypt, create a `Blob` with the record MIME and a `blob:` URL.
- Set `<video src>`; show controls; do not autoplay.
- `Space` toggles play/pause.
- Release the URL on navigation, close, and lock.

### 15.10 `SEQ-09` Open PDF

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | VIEW → CRYPTO | unwrap + decrypt payload | PDF bytes |
| 2 | VIEW → PDF | `ensurePdfjs()` | lazy import |
| 3 | VIEW → PDF | `getDocument({data})` | offline |
| 4 | VIEW → PDF | `renderPage(pageNumber, scale)` | canvas |
| 5 | PDF → DISPLAY | draw page | — |
| 6 | OWNER → VIEW | prev/next/zoom | re-render |
| 7 | VIEW → PDF | destroy document on close | — |

### 15.11 `SEQ-10` Export Decrypted Copy

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → VIEW | export | `Ctrl+E` |
| 2 | VIEW → SHELL | `saveFileAs(name)` | native dialog |
| 3 | SHELL → VIEW | destination | minted |
| 4 | VIEW → CRYPTO | unwrap + decrypt | — |
| 5 | VIEW → SHELL | `writeFile(dst, plaintext)` | only minted dst |
| 6 | SHELL → FS | write | — |
| 7 | VIEW → CRYPTO | `vaultWipeRaw(plaintext)` | — |
| 8 | VIEW → OWNER | toast | — |

### 15.12 `SEQ-11` Delete Item

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → VIEW | delete | button/`Delete` |
| 2 | VIEW → OWNER | arm (“click again to delete”); auto-disarm after 4 s | two-step |
| 3 | VIEW → UI | remove record | record + key |
| 4 | VIEW → UI | close PDF document | — |
| 5 | VIEW → STORE | `saveVault()` | — |
| 6 | STORE → SHELL | `saveIndexed`/`writeFileAtomic` | — |
| 7 | VIEW → UI | render grid; close overlay (release URL) | — |
| 8 | VIEW → OWNER | toast | — |

### 15.13 `SEQ-12` Journal Load and Save

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → JRN | journal tab | — |
| 2 | JRN → STORE | find `kind=journal, year` | — |
| 3 | JRN → CRYPTO | unwrap + decrypt | year blob |
| 4 | JRN → JRN | `parseYearJSON`; cache | — |
| 5 | JRN → DISPLAY | render calendar/list/streak | — |
| 6 | OWNER → JRN | edit day + save | — |
| 7 | JRN → JRN | update `days[key]` | empty deletes |
| 8 | JRN → CRYPTO | encrypt new year record | — |
| 9 | JRN → UI | replace old record | encrypt first |
| 10 | JRN → STORE | save | — |
| 11 | JRN → DISPLAY | re-render | — |

### 15.14 `SEQ-13` Secret Save and Copy

Save:

1. OWNER → SEC: fill form.
2. SEC → SEC: validate label/secret.
3. SEC → CRYPTO: encrypt JSON payload.
4. SEC → UI: replace old record if editing.
5. SEC → STORE: save.
6. SEC → DISPLAY: clear form, render masked list.

Copy:

1. OWNER → SEC: copy.
2. SEC → SHELL: `copySecret(text)`.
3. SHELL → CLIP: write text.
4. SHELL → SHELL: hash; start 30 s timer.
5. SHELL → CLIP: on expiry read; compare; clear or preserve.
6. SHELL → SHELL: on lock/quit clear.
7. SEC → OWNER: toast “paste clears in 30s”.

### 15.15 `SEQ-14` Gallery Hydration

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → GAL | `G`/`Ctrl+G` | — |
| 2 | GAL → UI | build gallery items | photos first |
| 3 | GAL → GAL | mount controller | — |
| 4 | GAL → GAL | start 5-job pool | — |
| 5 | GAL → CRYPTO | unwrap + decrypt thumb source | per item |
| 6 | GAL → DISPLAY | draw tile | — |
| 7 | GAL → UI | progress `done/total` | pill |
| 8 | GAL → VIEW | click tile → `openItem(id)` | — |
| 9 | OWNER → GAL | `Esc`/exit | destroy, stop rAF |

### 15.16 `SEQ-15` Save Vault — Indexed

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | UI → STORE | `saveVault()` | snapshot manifest + records |
| 2 | STORE → STORE | enqueue | ordered |
| 3 | STORE → SHELL | `saveIndexed(token, manifest, records)` | — |
| 4 | SHELL → STORE | `vaultStore.save` | — |
| 5 | STORE → FS | stat/fingerprint before | — |
| 6 | STORE → FS | write temp header + records | reuse chunks |
| 7 | STORE → FS | fsync temp | — |
| 8 | STORE → FS | fingerprint after | — |
| 9 | STORE → FS | rename temp → vault | atomic |
| 10 | STORE → UI | `{byteLength}` | — |
| 11 | UI → UI | drop committed payloads; update size | — |

### 15.17 `SEQ-16` Persist Manifest Change (cursor/prefs)

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | AUTH → STORE | `saveManifest()` | cursor/prefs change |
| 2 | STORE → STORE | `saveVault()` | Electron indexed session has a token |
| 3 | STORE → SHELL | `saveIndexed(token, manifest, records)` | unchanged ciphertext reused |
| 4 | SHELL → FS | temp + rename | atomic |
| 5 | STORE → AUTH | `{byteLength}` | — |

Fallbacks: with no store token but a `writeManifestAtomic` bridge method, the shell replaces the header and streams the existing records. With neither (Tauri), a full `saveVault()` is used.

### 15.18 `SEQ-17` Integrity Check in Worker

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | UI → WORKER | `verifyRecordInWorker(dek, record, readChunk, valid, signal)` | new worker |
| 2 | WORKER → UI | `{type:'read', offset, length}` | chunk request |
| 3 | UI → SHELL | `readRecordChunk(...)` | — |
| 4 | UI → WORKER | `{type:'chunk', bytes}` | transfer |
| 5 | WORKER → WORKER | `tamperSample` | decrypt name + payload |
| 6 | WORKER → UI | `{type:'result', tampered}` | — |
| 7 | UI → WORKER | terminate | always |
| 8 | UI → UI | 60 s timeout / abort | if needed |

### 15.19 `SEQ-18` Verify Originals and Delete

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | UI → UI | `maybeOfferOriginalsDelete()` | after import |
| 2 | UI → STORE | re-read vault | indexed or full |
| 3 | UI → CRYPTO | decrypt each new record | compare size |
| 4 | UI → SHELL | `confirmDeleteOriginals(paths)` | native dialog |
| 5 | SHELL → UI | `{confirmed}` | single-use set |
| 6 | UI → SHELL | `deleteOriginals(paths)` | — |
| 7 | SHELL → FS | unlink each | refuse vault |
| 8 | SHELL → UI | results[] | per-file |
| 9 | UI → OWNER | toast/report | — |

### 15.20 `SEQ-19` Change Passphrase

1. OWNER → AUTH: current, new, seed.
2. AUTH → CRYPTO: `changePass(manifest, current, newPass, seed)`.
3. CRYPTO → CRYPTO: verify current; unwrap DEK; validate seed; unwrap with seed KEK.
4. CRYPTO → CRYPTO: fresh salt; derive new KEK; wrap DEK; wipe raw.
5. CRYPTO → AUTH: `{ok, manifest}`.
6. AUTH → STORE: `saveVault()` (indexed save on Electron).
7. AUTH → OWNER: toast; old passphrase stops working.

### 15.21 `SEQ-20` Rotate Seed

1. OWNER → AUTH: current passphrase.
2. AUTH → CRYPTO: `rotateSeed(manifest, pass)`.
3. CRYPTO → CRYPTO: verify pass; unwrap DEK; generate seed; derive KEK; wrap.
4. CRYPTO → AUTH: `{ok, manifest, phrase}`.
5. AUTH → OWNER: show new phrase; stage manifest.
6. OWNER → AUTH: confirm saved.
7. AUTH → STORE: `saveVault()` (indexed save on Electron).
8. AUTH → OWNER: old words die.

### 15.22 `SEQ-21` Boot and Load

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | UI → UI | `boot()` | wire DOM |
| 2 | UI → SHELL | `getLastPath()` | remembered path |
| 3 | UI → UI | `tryLoad(path, silent)` | — |
| 4 | UI → SHELL | `openIndexed(path)` | Electron |
| 5 | SHELL → STORE | `vaultStore.open` | index metadata |
| 6 | STORE → FS | read manifest + record index | no payloads |
| 7 | STORE → UI | `{token, manifest, items, byteLength}` | — |
| 8 | UI → UI | show locked screen | — |
| 9 | fallback | `readFile` + `parseVault` | Tauri/browser |

### 15.23 `SEQ-22` Background Mount

1. UI → SHELL: `getBackground()`.
2. SHELL → FS: read copied bytes.
3. SHELL → UI: `{kind, bytes, name}` or null.
4. UI → DISPLAY: create blob URL; `<img>`/`<video>`.
5. UI → UI: teardown previous media; stop scene.
6. On lock/tab switch: destroy media + revoke URL.

### 15.24 `SEQ-23` Window Controls

1. OWNER → UI: minimize/maximize/close.
2. UI → SHELL: `windowControls.minimize/toggleMaximize/close`.
3. SHELL → OS: window action.
4. SHELL → UI: `win:maximized` / `win:focused` events.
5. UI → DISPLAY: update traffic lights.

### 15.25 `SEQ-24` Auto-Lock

1. UI → UI: activity event resets idle timer.
2. Timer → UI: idle timeout.
3. UI → UI: `lock()`.
4. UI → OWNER: locked screen.

### 15.26 `SEQ-25` Backup, Reveal, and Forget

| # | From → To | Message | Notes |
|---:|---|---|---|
| 1 | OWNER → UI | click backup | settings screen |
| 2 | UI → SHELL | `saveCopyAs('my-vault-backup.cvault')` | native save dialog; mints `lastCopyDst` |
| 3 | SHELL → UI | destination or null | cancel = no-op |
| 4 | UI → SHELL | `copyFile(state.path, dst)` | source must be the open vault; destination must equal `lastCopyDst` |
| 5 | SHELL → FS | copy `.cvault` bytes | no decrypt, no re-encrypt, no plaintext |
| 6 | UI → OWNER | “backup saved” + path | failure → “couldn't write the backup” |
| 7 | OWNER → UI | click reveal / vault path line | — |
| 8 | UI → SHELL | `reveal(state.path)` | exact vault path only |
| 9 | SHELL → OS | `showItemInFolder` | Explorer |
| 10 | UI → OWNER | toast the path | — |
| 11 | OWNER → UI | forget path | settings screen |
| 12 | UI → SHELL | `forgetPath()` | clears only the shell bookmark |
| 13 | SHELL → FS | save `settings.json` | vault file untouched |

Notes: backup copies the encrypted file as-is; it does not flush unsaved in-memory state. Reveal and forget never read or modify vault content.

### 15.27 Sequence diagram notes

- Draw `SEQ-02`, `SEQ-05`, `SEQ-07`, `SEQ-12`, and `SEQ-15` first; they cover the critical paths.
- Use asynchronous arrows for `saveVault`, integrity, thumbnails, and gallery hydration.
- Show the worker as a separate lifeline with a «worker» stereotype and a termination cross.
- Show the shell as a single lifeline for Electron; add a note that Tauri replaces `openIndexed`/`readRecordChunk` with `readFile` + `parseVault`.
- Show the “encrypt first, swap after” ordering explicitly in `SEQ-05` and `SEQ-12`.
- Show object URL release in `SEQ-07`, `SEQ-08`, `SEQ-09`, and `SEQ-04`.
- Do not draw a network lifeline.

## 16. Communication diagram models

Communication diagrams show the same collaborations as the sequence diagrams but centered on object links. Numbers are nested to show call order.

### 16.1 `COM-01` Unlock collaboration

Objects: `OWNER:Vault Owner`, `UI:AppController`, `AUTH:AuthController`, `CRYPTO:CryptoCore`, `INT:IntegrityClient`, `STORE:IndexedStore`, `SHELL:ElectronMain`, `FS:FileSystem`.

Links and messages:

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — UI` | `1: submitPassphrase(pass)` | → | Locked screen |
| `UI — AUTH` | `2: handleUnlock(pass)` | → | Disable submit |
| `AUTH — CRYPTO` | `3: unlockWithPass(manifest, pass)` | → | PBKDF2 600k |
| `CRYPTO — AUTH` | `3.1: rawDek` | ← | Null on failure |
| `AUTH — CRYPTO` | `3.2: vaultImportAESKey(rawDek)` | → | Non-extractable |
| `AUTH — CRYPTO` | `3.3: vaultWipeRaw(rawDek)` | → | Wipe |
| `AUTH — INT` | `4: checkIndexedIntegrity(manifest, dek, items, readPayload, valid, verifyRecord)` | → | Sample 3 |
| `INT — STORE` | `4.1: readRecordChunk(token, id, offset, length)` | → | 4 MiB |
| `STORE — SHELL` | `4.1.1: readRecordChunk` | → | IPC |
| `SHELL — FS` | `4.1.1.1: read` | → | Disk |
| `INT — CRYPTO` | `4.2: tamperSample` | → | Per record |
| `INT — AUTH` | `4.3: {tampered, tamperIdx}` | ← | — |
| `AUTH — STORE` | `5: saveManifest()` | → | Cursor |
| `STORE — SHELL` | `5.1: saveIndexed(token, manifest, records)` | → | Atomic |
| `SHELL — FS` | `5.1.1: temp + rename` | → | — |
| `AUTH — UI` | `6: enterWithDek(dek)` | → | Unlocked |

### 16.2 `COM-02` Import collaboration

Objects: `OWNER`, `GRID`, `SHELL`, `FS`, `CRYPTO`, `STORE`, `INT`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — GRID` | `1: addFiles()` | → | Button/`Ctrl+I` |
| `GRID — SHELL` | `2: pickFiles()` | → | Dialog |
| `SHELL — FS` | `2.1: choose files` | → | — |
| `SHELL — GRID` | `2.2: paths[]` | ← | Minted |
| `GRID — SHELL` | `3: importFileSize(path)` | → | Preflight |
| `GRID — GRID` | `4: importFits(projected, size, name)` | → | 2 GiB/1.9 GiB |
| `GRID — SHELL` | `5: readFile(path)` | → | Bytes |
| `SHELL — FS` | `5.1: read` | → | — |
| `GRID — GRID` | `6: stripExif(file)` | → | Images only |
| `GRID — CRYPTO` | `7: wrapItemKey(dek, itemKeyRaw)` | → | — |
| `GRID — CRYPTO` | `7.1: encText(itemKey, name)` | → | — |
| `GRID — CRYPTO` | `7.2: encBytes(itemKey, bytes)` | → | — |
| `GRID — GRID` | `8: append record` | → | Cache name |
| `GRID — STORE` | `9: saveVault()` | → | — |
| `STORE — SHELL` | `9.1: saveIndexed` | → | — |
| `SHELL — FS` | `9.1.1: temp + rename` | → | — |
| `GRID — INT` | `10: maybeOfferOriginalsDelete()` | → | Optional |
| `GRID — OWNER` | `11: toast(counts)` | ← | — |

### 16.3 `COM-03` Viewer collaboration

Objects: `OWNER`, `VIEW`, `CRYPTO`, `STORE`, `SHELL`, `PDF`, `DISPLAY`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — VIEW` | `1: openItem(id)` | → | Click |
| `VIEW — VIEW` | `2: increment sequence; show overlay` | → | — |
| `VIEW — CRYPTO` | `3: unwrapItemKey(dek, rec)` | → | — |
| `VIEW — CRYPTO` | `3.1: decText(itemKey, name)` | → | Title |
| `VIEW — STORE` | `4: recordBytes(rec)` | → | Memory/chunks |
| `STORE — SHELL` | `4.1: readRecordChunk` | → | Indexed only |
| `VIEW — CRYPTO` | `5: decBytes(itemKey, photoIv, bytes)` | → | Payload |
| `VIEW — DISPLAY` | `6: createObjectURL(blob)` | → | Photo/video |
| `VIEW — PDF` | `6a: renderPage` | → | PDF branch |
| `VIEW — DISPLAY` | `6b: set textContent` | → | Text branch |
| `VIEW — VIEW` | `7: release previous URL` | → | — |
| `VIEW — VIEW` | `8: start chrome fade 2.5 s` | → | — |
| `OWNER — VIEW` | `9: navigate/zoom/export/delete` | → | — |

### 16.4 `COM-04` Journal collaboration

Objects: `OWNER`, `JRN`, `CRYPTO`, `STORE`, `DISPLAY`, `LIFE`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — JRN` | `1: openJournalTab()` | → | — |
| `JRN — STORE` | `2: findJournalRecord(year)` | → | — |
| `JRN — CRYPTO` | `3: unwrapItemKey + decBytes` | → | Year blob |
| `JRN — JRN` | `4: parseYearJSON; cache` | → | — |
| `JRN — DISPLAY` | `5: renderCalendar/renderEntryList/streak` | → | — |
| `OWNER — JRN` | `6: saveEntry(day, text, mood)` | → | — |
| `JRN — CRYPTO` | `7: encrypt new year record` | → | — |
| `JRN — STORE` | `8: saveVault()` | → | — |
| `OWNER — JRN` | `9: toggleYearProgress()` | → | — |
| `JRN — LIFE` | `10: getLifeData()` | → | Optional |
| `LIFE — CRYPTO` | `10.1: decrypt life record` | → | — |
| `JRN — DISPLAY` | `11: draw grid/meridian` | → | — |

### 16.5 `COM-05` Secret copy collaboration

Objects: `OWNER`, `SEC`, `SHELL`, `CLIP`, `UI`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — SEC` | `1: copy(secret)` | → | Row button |
| `SEC — SHELL` | `2: copySecret(text)` | → | IPC |
| `SHELL — CLIP` | `2.1: writeText(text)` | → | — |
| `SHELL — SHELL` | `2.2: sha256(text); start 30 s` | → | Digest only |
| `SEC — UI` | `3: toast("clears in 30s")` | → | — |
| `SHELL — CLIP` | `4: on expiry readText()` | → | — |
| `SHELL — CLIP` | `4.1: clear()` if digest matches | → | Else preserve |
| `SHELL — CLIP` | `5: on lock/quit clear()` | → | — |
| `SHELL — SHELL` | `5.1: retry 1 s × 60` | → | Contention |

### 16.6 `COM-06` Save collaboration

Objects: `UI`, `WRITER:SaveWriter`, `STORE:IndexedStore`, `HEADER:HeaderWriter`, `SHELL`, `FS`, `FINGERPRINT`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `UI — WRITER` | `1: save(path, snapshot)` | → | Ordered |
| `WRITER — STORE` | `2: save(token, manifest, records)` | → | — |
| `STORE — FINGERPRINT` | `3: before()` | → | Stat |
| `STORE — FS` | `4: write(temp, header + records)` | → | Reuse chunks |
| `STORE — FS` | `5: sync(temp)` | → | — |
| `STORE — FINGERPRINT` | `6: after()` | → | Detect change |
| `STORE — FS` | `7: rename(temp, vault)` | → | Atomic |
| `STORE — UI` | `8: {byteLength}` | ← | — |
| `UI — STORE` | `9: saveManifest()` | → | Cursor/prefs |
| `STORE — STORE` | `9.1: saveVault()` | → | Electron indexed path |
| `STORE — SHELL` | `9.1.1: saveIndexed` | → | Atomic |
| `STORE — HEADER` | `9.2: writeManifestAtomic` | → | Fallback, no token |
| `HEADER — FS` | `9.2.1: copy records + new header` | → | Streamed |

### 16.7 `COM-07` Gallery collaboration

Objects: `OWNER`, `GAL`, `THUMBS:ThumbnailService`, `CRYPTO`, `VIEW`, `DISPLAY`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — GAL` | `1: toggleGallery()` | → | `G`/`Ctrl+G` |
| `GAL — GAL` | `2: buildGalleryItems()` | → | Photos first |
| `GAL — GAL` | `3: makeGalleryController(kind)` | → | phantom/v2/drift |
| `GAL — THUMBS` | `4: enqueue(work, valid)` | → | 5-job pool |
| `THUMBS — CRYPTO` | `5: unwrap + decrypt thumb source` | → | — |
| `THUMBS — DISPLAY` | `6: draw tile` | → | — |
| `GAL — DISPLAY` | `7: progress(done,total)` | → | — |
| `OWNER — GAL` | `8: click tile` | → | — |
| `GAL — VIEW` | `8.1: openItem(id)` | → | — |
| `OWNER — GAL` | `9: exit` | → | `Esc` |
| `GAL — GAL` | `9.1: destroy(); stop rAF` | → | — |

### 16.8 `COM-08` Integrity collaboration

Objects: `UI`, `CLIENT:IntegrityClient`, `WORKER:IntegrityWorker`, `STORE`, `SHELL`, `CRYPTO`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `UI — CLIENT` | `1: verifyRecordInWorker(dek, record, readChunk, valid, signal)` | → | New worker |
| `CLIENT — WORKER` | `1.1: postMessage({type:'verify', dek, record})` | → | Structured clone |
| `WORKER — CLIENT` | `2: {type:'read', offset, length}` | ← | — |
| `CLIENT — STORE` | `2.1: readChunk(offset, length)` | → | — |
| `STORE — SHELL` | `2.1.1: readRecordChunk` | → | — |
| `CLIENT — WORKER` | `2.2: {type:'chunk', bytes}` | → | Transfer |
| `WORKER — CRYPTO` | `3: tamperSample` | → | Decrypt |
| `WORKER — CLIENT` | `4: {type:'result', tampered}` | ← | — |
| `CLIENT — WORKER` | `5: terminate()` | → | Always |
| `CLIENT — UI` | `6: resolve/reject` | ← | 60 s timeout |

### 16.9 `COM-09` Boot and load

Objects: `UI`, `SHELL`, `STORE`, `FS`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `UI — UI` | `1: boot()` | → | Wire DOM |
| `UI — SHELL` | `2: getLastPath()` | → | — |
| `UI — SHELL` | `3: openIndexed(path)` | → | Electron |
| `SHELL — STORE` | `3.1: open(path)` | → | — |
| `STORE — FS` | `3.1.1: read manifest + index` | → | No payloads |
| `STORE — UI` | `3.2: {token, manifest, items, byteLength}` | ← | — |
| `UI — UI` | `4: show locked` | → | — |
| `UI — SHELL` | `3': readFile(path)` | → | Tauri fallback |
| `UI — UI` | `3'.1: parseVault(bytes)` | → | — |

### 16.10 `COM-10` Settings and background

Objects: `OWNER`, `SET:SettingsController`, `SHELL`, `FS`, `DISPLAY`, `STORE`.

| Link | Message | Direction | Notes |
|---|---|---|---|
| `OWNER — SET` | `1: openSettings()` | → | — |
| `SET — SET` | `2: read localStorage prefs` | → | Theme/font/motion |
| `SET — STORE` | `3: read manifest.prefs` | → | Gallery grid |
| `OWNER — SET` | `4: pickBackground()` | → | — |
| `SET — SHELL` | `4.1: pickBackground()` | → | Dialog + copy |
| `SHELL — FS` | `4.1.1: copy to userData/background` | → | — |
| `SET — SHELL` | `5: getBackground()` | → | — |
| `SHELL — FS` | `5.1: read copied bytes` | → | — |
| `SET — DISPLAY` | `6: mount image/video or wormhole` | → | — |
| `SET — STORE` | `7: save manifest prefs` | → | Gallery grid only |

### 16.11 Communication diagram notes

- Draw objects as rectangles, links as solid lines, and messages as arrows with nested numbers.
- Put the actor on the left and the file system on the right.
- Use a «worker» stereotype on `WORKER` and show its termination.
- Use a «shell» stereotype on `SHELL` and label the renderer side “untrusted”.
- Show `COM-06` and `COM-08` as separate collaborations; they share the store but not the flow.
- Do not draw a message from the renderer directly to `FS`.

---

## 17. Interaction overview models

Interaction overview diagrams are activity diagrams whose nodes are interactions or interaction uses. Each `ref` points to a sequence diagram in §15 or an activity in §13.

### 17.1 `IOD-01` Boot to Locked

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref SEQ-21 Boot and Load` | `N03` |
| `N03` | decision | manifest valid? | yes → `N04`; no → `E01` |
| `E01` | action | toast “not a vault” | `END-1` |
| `N04` | interaction use | `ref SEQ-23 Window Controls` | `N05` |
| `N05` | interaction use | `ref SEQ-22 Background Mount` | `N06` |
| `N06` | action | show locked screen | `END-2` |

### 17.2 `IOD-02` Create Vault

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref AD-01 Create Vault` | `N03` |
| `N03` | decision | created? | yes → `N04`; no → `END-1` |
| `N04` | interaction use | `ref SEQ-01 Create Vault` | `N05` |
| `N05` | action | unlocked grid | `END-2` |

### 17.3 `IOD-03` Unlock

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | decision | method? | passphrase → `N03`; seed → `N04` |
| `N03` | interaction use | `ref SEQ-02 Unlock with Passphrase` | `N05` |
| `N04` | interaction use | `ref SEQ-03 Seed Recovery` | `N05` |
| `N05` | decision | success? | yes → `N06`; no → `N07` |
| `N06` | interaction use | `ref SEQ-14 Gallery Hydration` (optional) | `END-1` |
| `N07` | action | stay locked / tamper warning | `END-2` |

### 17.4 `IOD-04` Import and Verify

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | decision | source? | dialog → `N03`; drop → `N04` |
| `N03` | interaction use | `ref SEQ-05 Import via Dialog` | `N05` |
| `N04` | interaction use | `ref SEQ-06 Import via Drag-and-Drop` | `N05` |
| `N05` | decision | paths available and delete mode? | yes → `N06`; no → `END-1` |
| `N06` | interaction use | `ref SEQ-18 Verify Originals and Delete` | `N07` |
| `N07` | action | report deleted/kept | `END-2` |

### 17.5 `IOD-05` View, Export, Delete

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref SEQ-07/08/09 Open Media` | `N03` |
| `N03` | decision | action? | export → `N04`; delete → `N05`; close → `END-1` |
| `N04` | interaction use | `ref SEQ-10 Export Decrypted Copy` | `END-2` |
| `N05` | interaction use | `ref SEQ-11 Delete Item` | `END-3` |

### 17.6 `IOD-06` Journal Day

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref SEQ-12 Journal Load and Save` (load half) | `N03` |
| `N03` | decision | action? | edit → `N04`; search → `N05`; progress → `N06` |
| `N04` | interaction use | `ref SEQ-12 Journal Load and Save` (save half) | `END-1` |
| `N05` | action | filter calendar/list by query | `END-2` |
| `N06` | interaction use | `ref AD-20 Year/Life Progress` | `END-3` |

### 17.7 `IOD-07` Secret Copy

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref SEQ-13 Secret Save and Copy` (copy half) | `N03` |
| `N03` | decision | copy accepted? | yes → `N04`; no → `END-1` |
| `N04` | interaction use | `ref TD-03 Clipboard Expiry` | `END-2` |

### 17.8 `IOD-08` Gallery

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref SEQ-14 Gallery Hydration` | `N03` |
| `N03` | decision | tile clicked? | yes → `N04`; no → `N05` |
| `N04` | interaction use | `ref SEQ-07 Open Photo` (or video/PDF) | `N05` |
| `N05` | decision | exit? | yes → `N06`; no → `N03` |
| `N06` | action | destroy controller; restore grid | `END-1` |

### 17.9 `IOD-09` Lock and Auto-Lock

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | decision | trigger? | manual → `N03`; idle → `N04`; quit → `N05` |
| `N03` | interaction use | `ref SEQ-04 Lock` | `END-1` |
| `N04` | interaction use | `ref SEQ-24 Auto-Lock` | `END-2` |
| `N05` | action | clear clipboard; close | `END-3` |

### 17.10 `IOD-10` Settings

| Node | Type | Content | Outgoing |
|---|---|---|---|
| `N01` | initial | — | `N02` |
| `N02` | interaction use | `ref COM-10 Settings and Background` | `N03` |
| `N03` | decision | change? | theme/font → `N04`; background → `N05`; gallery grid → `N06`; shield → `N07` |
| `N04` | action | apply + persist localStorage | `END-1` |
| `N05` | interaction use | `ref SEQ-22 Background Mount` | `END-2` |
| `N06` | action | update manifest prefs + save | `END-3` |
| `N07` | action | `setShield(on)` | `END-4` |

### 17.11 Interaction overview notes

- Draw each IOD as an activity diagram with rounded `ref` nodes.
- Label each `ref` with the sequence/activity ID and name.
- Use decision diamonds for method/source/action branches.
- Show `IOD-01` as the entry overview; all other IODs start from the unlocked state.
- Do not expand sequence internals inside the overview; keep `ref` nodes opaque.
- Mark `IOD-09` as reachable from any unlocked interaction.

---

## 18. Timing diagram models

Timing diagrams show state changes against a time axis. Durations are either fixed constants or bounded operations. “Variable” means no hard upper bound in code; the diagram should show a measured/expected band, not a guarantee.

### 18.1 `TD-01` Unlock timing

Lifelines: `UI`, `Crypto`, `Integrity`, `Store`.

| Time | UI state | Crypto state | Integrity state | Store state |
|---|---|---|---|---|
| `t0` | `Submitting` | `Idle` | `Idle` | `Idle` |
| `t0 + ε` | `Deriving` | `PBKDF2 600k` | `Idle` | `Idle` |
| `t0 + t_kdf` | `Deriving` | `Unwrapping` | `Idle` | `Idle` |
| `t0 + t_kdf + ε` | `Verifying` | `Imported` | `Sampling` | `Reading` |
| `t0 + t_kdf + t_sample` | `Saving cursor` | `Imported` | `Passed` | `Writing manifest` |
| `t0 + t_kdf + t_sample + t_save` | `Unlocked` | `Imported` | `Idle` | `Idle` |

Constraints:

- `t_kdf` is variable; PBKDF2-SHA-256 with 600,000 iterations.
- `t_sample` is bounded by 3 records and the 60 s integrity timeout.
- `t_save` is a manifest-change save; on Electron it is an indexed save that reuses unchanged ciphertext, not a header-only rewrite.
- If tamper is detected, the timeline ends in `Tampered`; no cursor save and no unlock.

### 18.2 `TD-02` Auto-lock

| Time | State | Event |
|---|---|---|
| `t0` | `Unlocked` | last user activity |
| `t0 + idleMin` | `Locked` | idle timer fires |
| `t0 + idleMin + ε` | `Locked` | DEK dropped, caches wiped, locked screen |

`idleMin ∈ {0, 1, 5, 15}`; default 5. `0` disables auto-lock. Every activity event resets the timer. The timer is cleared on lock and on quit.

### 18.3 `TD-03` Clipboard expiry

| Time | Clipboard state | Shell state |
|---|---|---|
| `t0` | `Written` | digest stored; 30 s timer started |
| `t0 + 30 s` | `Expiring` | read + hash |
| `t0 + 30 s + ε` | `Cleared` or `Retained` | if match → clear; else keep digest |
| `t0 + 30 s + n·1 s` | `Retrying` | up to 60 retries on contention |
| lock/quit | `Clearing` | attempt clear regardless of timer |

Constraint: never clear text whose digest differs from the copied secret. Windows clipboard history may retain a copy; the UI states this.

### 18.4 `TD-04` Viewer chrome fade

| Time | State |
|---|---|
| `t0` | chrome visible |
| `t0 + 2.5 s` without pointer/key activity | chrome hidden |
| any pointer/key activity | chrome visible again; timer restarts |
| viewer close/lock | timer cleared; chrome state reset |

### 18.5 `TD-05` Gallery hydration

| Time | Gallery state | Pool state |
|---|---|---|
| `t0` | `Mounting` | 0 active |
| `t0 + ε` | `Hydrating` | up to 5 jobs |
| per photo | tile ready | job completes; next dequeued |
| per video | 6 s budget | on timeout, retry once on idle |
| all done | `Active` | 0 active |
| lock/exit | `Exiting` | abort; destroy |

Constraints: photos are scheduled before videos; a slow video never blocks photos; the progress pill shows `done/total`.

### 18.6 `TD-06` Thumbnail queue

| Time | Active jobs | Waiting |
|---|---|---|
| `t0` | 0 | 0 |
| burst of visible cells | up to 2 | remainder queued |
| job completes | 1 | next dequeued |
| session ends | 0 | queued jobs rejected |

Constraint: the grid and the gallery share the same 2-job budget.

### 18.7 `TD-07` Save ordering

| Time | Save A | Save B | Disk |
|---|---|---|---|
| `t0` | queued | — | old snapshot |
| `t1` | writing | queued | old snapshot |
| `t2` | committed | starts | A snapshot |
| `t3` | done | writing | A snapshot |
| `t4` | done | committed | B snapshot |

Constraint: B never finishes before A. A failure in A is reported to A’s caller but does not block B.

### 18.8 `TD-08` Integrity timeout

| Time | Worker state | Client state |
|---|---|---|
| `t0` | spawned | verifying |
| `t0 + t_read + t_decrypt` | result | resolved |
| `t0 + 60 s` | terminated | rejected “integrity check timed out” |
| lock/abort | terminated | rejected “vault session ended” |

### 18.9 `TD-09` Import per file

| Time | State | Notes |
|---|---|---|
| `t0` | `Preflight` | size + capacity |
| `t0 + ε` | `Reading` | whole file buffered |
| `t0 + t_read` | `Transform` | images re-encode; others skip |
| `t0 + t_read + t_transform` | `Encrypt` | AES-GCM |
| `t0 + t_read + t_transform + t_encrypt` | `Append` | record in memory |
| after batch | `Save` | one vault save |
| after save | `Verify` | optional originals path |

Constraint: a single file > 2 GiB is skipped before reading. The vault hard limit is 20 GiB for indexed sessions and 1.9 GiB otherwise. A multi-GB import can spike memory; the guard exists to avoid an OOM crash mid-batch.

### 18.10 `TD-10` PDF render

| Time | State |
|---|---|
| `t0` | `Loading pdf.js` (first time only) |
| `t0 + t_load` | `Parsing document` |
| `t0 + t_load + t_parse` | `Rendering page` |
| `t0 + t_load + t_parse + t_render` | `Page visible` |
| page change/zoom | re-render from `t_render` |

No network time; all assets are local.

### 18.11 `TD-11` Session invalidation

| Time | Session id | Async work |
|---|---|---|
| `t0` | 12 | decrypt in flight |
| `t0 + ε` | 13 (lock) | in flight |
| completion | 13 | result discarded; no cache write |
| new unlock | 14 | new work accepted |

Constraint: every async callback checks `sessionActive(id)`; a stale result can never repopulate a cache or publish a URL.

### 18.12 `TD-12` Window focus

| Time | Window state | Traffic lights |
|---|---|---|
| `t0` | focused | saturated |
| blur | unfocused | desaturated |
| focus | focused | saturated |
| maximize | maximized | green dot → restore glyph |
| unmaximize | unmaximized | green dot → maximize glyph |

### 18.13 Timing diagram notes

- Draw `TD-01`, `TD-03`, `TD-05`, and `TD-07` first; they carry the most product behavior.
- Use a stepped timeline for discrete states and a sloped band for variable durations (`t_kdf`, `t_sample`, `t_read`).
- Mark fixed constants with a dimension line: 2.5 s, 6 s, 30 s, 60 s, 5 min.
- Mark variable durations with “variable” and the governing limit.
- Show the lock/abort event as a vertical cut across all lifelines.
- Do not imply a guaranteed unlock time; PBKDF2 and disk speed dominate.

## 19. Cross-cutting model

### 19.1 Security model

#### Assets

| Asset | Where it lives | Protection |
|---|---|---|
| Vault content | `.cvault` records | AES-256-GCM under per-record item keys |
| Item keys | Record `itemKey` field | Wrapped under the DEK |
| DEK | Memory only while unlocked | Wrapped under passphrase KEK and seed KEK |
| Passphrase | User input | Never persisted; PBKDF2 input |
| Recovery seed | Shown once | Never persisted; PBKDF2 input |
| Filenames | Record `name` | AES-GCM under the item key |
| Journal text / moods | Journal payload | AES-GCM under the item key |
| Secret values | Secret payload | AES-GCM under the item key |
| Life data | Life payload | AES-GCM under the item key |
| Vault path | Shell `settings.json` | Shell mints it; the renderer may hold the path string but cannot read arbitrary paths |
| Clipboard secret | OS clipboard | 30 s expiry + digest ownership |
| Background copy | `userData/background` | Not encrypted; user-chosen image/video |

#### Adversaries and controls

| Threat | Example | Control | Residual risk |
|---|---|---|---|
| Stolen vault file | Copy `myvault.cvault` | AES-256-GCM; PBKDF2 600k; no plaintext PII | Weak passphrase can be brute-forced offline |
| Malicious renderer | XSS or compromised script | Sandbox, context isolation, CSP, `VaultAPI` path checks | Renderer can still read plaintext while unlocked |
| Path traversal | Renderer asks to read `C:\Windows\...` | Trusted-path minting; `forbidden path` | None in modeled flows |
| Tampered ciphertext | Flip a byte in a record | Sampled decrypt on unlock; full payload + name | Only 3 records per unlock; full scan is eventual |
| Clipboard leak | Another app reads clipboard | 30 s clear; digest match; lock/quit clear | Windows clipboard history may retain a copy |
| Screenshot | Snipping Tool / OBS | `setContentProtection` on Windows | Cameras, HDMI capture, kernel tools unaffected |
| Deleted-original recovery | SSD forensics | Best-effort unlink | Does not defeat recovery tools; UI states this |
| Memory scrape | Malware on unlocked machine | Non-extractable keys; wipe buffers | Plaintext exists in renderer while viewing |
| Backup interception | Copy of backup file | Same encryption as the vault | Same passphrase/seed risk |
| Network exfiltration | Remote fetch | CSP `connect-src 'self'`; no fetch/XHR; offline | OS-level malware outside the app |

#### Trust boundaries

1. **Untrusted renderer** — HTML, JS, WebCrypto, workers, pdf.js. Holds plaintext only while unlocked. Cannot read arbitrary disk paths.
2. **Trusted shell** — Electron main or Tauri Rust. Owns the one authorized vault path, dialogs, atomic writes, clipboard, content protection.
3. **Local disk** — `.cvault`, `settings.json`, background copy. No network interface is used.

#### Security invariants

| ID | Invariant |
|---|---|
| `SEC-INV-01` | The DEK is never written to disk in raw form. |
| `SEC-INV-02` | Every key is non-extractable after import. |
| `SEC-INV-03` | Every record has a unique item key; delete removes the only wrapped copy. |
| `SEC-INV-04` | The renderer cannot read or write a path the shell did not mint. |
| `SEC-INV-05` | No plaintext PII is written to `manifest.prefs`, `localStorage`, logs, or settings. |
| `SEC-INV-06` | A tamper sample failure keeps the vault locked. |
| `SEC-INV-07` | Lock wipes keys, caches, object URLs, DOM plaintext, clipboard secret, and pending originals. |
| `SEC-INV-08` | Saves are atomic; a crash cannot leave a truncated vault. |
| `SEC-INV-09` | No network call exists in the shipped app. |
| `SEC-INV-10` | Clipboard expiry never erases text whose digest differs from the copied secret. |

### 19.2 Session lifecycle

| Phase | `sessionId` | `dek` | Caches | Async work |
|---|---:|---|---|---|
| No vault | 0 | null | empty | none |
| Loading | n | null | empty | load only |
| Locked | n+1 | null | empty | rejected |
| Unlocking | n+1 | set on success | empty | integrity only |
| Unlocked | n+1 | non-null | populated lazily | accepted if id matches |
| Locking | n+2 | null | wiped | rejected/discarded |
| Saving | n+1 | non-null | unchanged | save queue |

Rules:

- `sessionActive(id)` must gate every async callback that writes a cache, publishes an object URL, or updates the DOM.
- A lock or load increments `sessionId` before any await.
- A stale result is discarded silently; it must not show an error for a session the user already left.
- The save queue is not cancelled by lock; an in-flight encrypted snapshot may still commit. The renderer must not read plaintext after lock.

### 19.3 Limits and constants

| Constant | Value | Enforced by | User-visible behavior |
|---|---:|---|---|
| `VAULT_ITERS` | 600,000 | `vault-crypto.mjs` | Unlock delay; no progress beyond status text |
| PBKDF2 hash | SHA-256 | WebCrypto | — |
| Salt length | 16 bytes | `createVault`, `changePass`, `rotateSeed` | — |
| IV length | 12 bytes | `vaultWrap`, `encText`, `encBytes` | — |
| DEK length | 32 bytes | `createVault` | — |
| Item key length | 32 bytes | `encryptFile` | — |
| BIP-39 entropy | 128 bits | `bip39Generate` | 12 words |
| `MAX_RECORDS` | 100,000 | `container.mjs`, `vault-store.js` | “invalid or truncated vault” |
| `MAX_JSON_BYTES` | 8 MiB | `vault-store.js` | Invalid vault |
| `MAX_INDEX_BYTES` | 128 MiB | `vault-store.js` | Invalid vault |
| `CHUNK_BYTES` | 4 MiB | `record-access.mjs`, `vault-store.js` | Bounded IPC messages |
| `MAX_IMPORT_BYTES` | 2 GiB | `renderer.js` | “over 2 GB skipped” |
| `MAX_VAULT_BYTES` | 1.9 GiB | `vault-limits.mjs` | “vault size limit, originals kept” |
| `WARN_VAULT_BYTES` | 1.7 GiB | `vault-limits.mjs` | Warning state |
| `READ_FILE_LIMIT` | 2^31 − 1 | `main.js` | “2 GiB reader limit” |
| `MAX_TEXT_PREVIEW` | 200 KiB | `renderer.js` | Truncation notice |
| Thumbnail concurrency | 2 | `thumbnail-queue.mjs` | Queued thumbnails |
| Gallery pool | 5 | `renderer.js` | Progress pill |
| Video thumbnail budget | 6 s | `renderer.js` | Retry once on idle |
| Video thumbnail timeout | 15 s | `renderer.js` | Placeholder |
| Integrity timeout | 60 s | `integrity-client.mjs` | “integrity check timed out” |
| Clipboard expiry | 30 s | `main.js` | Toast “paste clears in 30s” |
| Clipboard retries | 60 × 1 s | `main.js` | Keeps digest for lock/quit |
| Viewer chrome fade | 2.5 s | `renderer.js` | Chrome hides |
| Toast duration | 3.5 s | `renderer.js` | Message fades |
| Delete arm duration | 3.5 s secret rows; 4 s viewer | `renderer.js` | Two-step delete |
| Grid settle | 900 ms | `renderer.js` | Entry animation |
| Secret list settle | 700 ms | `renderer.js` | Entry animation |
| Idle options | 0, 1, 5, 15 min | `renderer.js` | Default 5 |
| Phantom V2 cols | 1..16 | `pgGridPrefs` | Default 5 |
| Phantom V2 rows | 0..30 | `pgGridPrefs` | 0 = auto |
| Phantom V2 scale | 0.5..2.5 | `pgGridPrefs` | Default 1.0 |
| Life expectancy | 1..130 | `saveLifeData` | Default 90 |

### 19.4 Persistence and atomicity

| Rule | Detail | Source |
|---|---|---|
| One file | Magic `CVLT`, version 1, header length, manifest JSON, records | `container.mjs` |
| Header plaintext | Version, vault id, creation time, wrapped keys, salts, tamper cursor, prefs | `container.mjs` |
| Record framing | `u32 jsonLen + JSON + raw ciphertext` | `container.mjs` |
| Indexed open | Read manifest + record metadata only; no payload bytes | `vault-store.js` |
| Chunk read | 4 MiB max per IPC message | `vault-store.js`, `record-access.mjs` |
| Streamed save | Reuse unchanged ciphertext; write new payloads; fsync; rename | `vault-store.js` |
| Fingerprint | `dev:ino:size:mtimeNs:ctimeNs` before and after | `vault-store.js` |
| External change | Reject with `VAULT_CHANGED` | `vault-store.js` |
| Manifest change | `saveManifest()` reuses the indexed save when a store token exists; header-only replace is a no-token fallback | `renderer.js`, `vault-header.js` |
| Full save fallback | Serialize all records, atomic write | `container.mjs`, `main.js` |
| Temp cleanup | Unlink temp on failure | `main.js`, `vault-store.js` |
| Committed payload release | Drop `record.photo` after a successful indexed save | `renderer.js` |

### 19.5 Error model

| Error | Cause | User-visible message | Recovery |
|---|---|---|---|
| `wrong passphrase` | DEK unwrap failed | “Incorrect passphrase. Please try again.” | Retry or seed |
| `seed invalid` | BIP-39 checksum/word failure | “those words don’t look right” | Retry |
| `tampered` | Sampled decrypt failed | Tamper warning | Vault stays locked |
| `VAULT_INVALID` | Bad magic/version/length/duplicate id | “invalid or truncated vault” | Choose another file |
| `VAULT_CHANGED` | File changed on disk | “vault changed on disk; reopen” | Reopen |
| `VAULT_TOO_LARGE` | Reader limit exceeded | “2 GiB reader limit” | Choose smaller vault |
| `forbidden path` | Path not dialog-minted | “forbidden path” | Use the dialog |
| `session ended` | Lock/load during async work | Silent or “vault session ended” | Re-unlock |
| `integrity check timed out` | 60 s worker timeout | Error, stay locked | Retry unlock |
| `integrity worker failed` | Worker error | Error, stay locked | Retry unlock |
| `record read failed` | Truncated/forbidden chunk | Error | Reopen |
| `save failed` | I/O/rename failure | Toast warning | Retry; old file preserved |
| `export failed` | Write failure | Toast | Retry |
| `clipboard busy` | OS contention | Silent retry; toast only on copy | Lock/quit retry |

### 19.6 Concurrency model

| Work | Concurrency | Queue | Cancellation |
|---|---|---|---|
| Thumbnails | 2 | `createThumbnailQueue` | `valid()` rejects on session end |
| Gallery hydration | 5 | internal pool | abort on lock/exit |
| Saves | 1 at a time | `createSaveWriter` | not cancelled; ordered |
| Integrity | 1 worker per record | sequential sample | abort signal + 60 s timeout |
| Viewer decrypt | 1 current item | sequence id | new open/lock discards old |
| Journal decrypt | 1 per year | cache | session guard |
| Secrets decrypt | sequential | cache | session guard |
| PDF render | 1 page at a time | render token | close destroys document |
| Imports | sequential per file | none | session guard between files |

### 19.7 Accessibility and UX invariants

| ID | Invariant |
|---|---|
| `UX-INV-01` | Every interactive control has an accessible name or label. |
| `UX-INV-02` | Focus is visible; `Esc` follows a deterministic back-stack. |
| `UX-INV-03` | Reduced motion is honored by both the OS query and the manual setting. |
| `UX-INV-04` | Every rAF loop stops on lock and tab switch. |
| `UX-INV-05` | Live regions announce unlock, save, gallery progress, and errors. |
| `UX-INV-06` | No emoji in UI; inline Lucide-style SVG only. |
| `UX-INV-07` | Both themes (cream, mono) work for every screen. |
| `UX-INV-08` | Keyboard paths exist for tabs, search, import, gallery, settings, lock, viewer, journal, secrets. |
| `UX-INV-09` | Destructive actions require confirmation or a two-step arm. |
| `UX-INV-10` | Security limits are stated honestly in the UI. |

### 19.8 Platform parity

| Capability | Electron | Tauri | Renderer fallback |
|---|---|---|---|
| Create/open vault | Yes | Yes | Browser preview: no |
| Indexed open | Yes | No | Full read + `parseVault` |
| Chunk reads | Yes | No | Full record in memory |
| Streamed save | Yes | No | Full-file save |
| Manifest change save | Yes (indexed) | No | Full-file save |
| Clipboard expiry | Yes | No | “desktop only” toast |
| Import via dialog | Yes | No | Hidden file input |
| Import size preflight | Yes | No | `file.size` |
| Delete originals | Yes | No | Not offered |
| Background copy | Yes | No | Animated only |
| Screenshot shield | Yes | No | Setting hidden/no-op |
| Window controls | Yes | No | OS chrome |
| PDF.js | Yes | Yes | Yes |
| Journal/secrets/life | Yes | Yes | Yes (if vault opened) |

### 19.9 Test coverage map

| Area | Test file | Cases | What is pinned |
|---|---|---:|---|
| Crypto | `crypto.test.mjs` | 18 legacy | Key hierarchy, wrap/unwrap, seed, tamper sample |
| Container | `container.test.mjs` | 9 legacy | Serialize/parse, record caps, malformed input |
| Journal | `journal.test.mjs` | 14 legacy | Date keys, streaks, grids, search, export |
| Integrity client | `integrity-client.test.mjs` | 3 | Worker transfer, abort, failure |
| Main process | `main-process.test.mjs` | 11 | Clipboard retry, path auth, size guard, indexed IPC |
| Record access | `record-access.test.mjs` | 3 | Chunk bounds, cancellation, sample selection |
| Renderer session | `renderer-session.test.mjs` | 31 | Session invalidation, viewer URLs, indexed open/save, imports |
| Save writer | `save-writer.test.mjs` | 4 | Ordering, failure isolation, snapshot ownership |
| Thumbnail queue | `thumbnail-queue.test.mjs` | 2 | Concurrency, expired sessions |
| Vault header | `vault-header.test.mjs` | 3 | Manifest replacement, payload preservation |
| Vault limits | `vault-limits.test.mjs` | 3 | Size counter, import reservation |
| Vault store | `vault-store.test.mjs` | 12 | Metadata-only open, streamed save, atomicity, fingerprints |

Total: 72 `node:test` cases plus 41 legacy assertions = 113 checks. The README’s “67 tests” and `AGENTS.md`’s “41/41” are stale (see §21.2).

### 19.10 Architecture rules

| Rule | Source |
|---|---|
| Crypto/container/journal are DOM-free and Node-testable. | `AGENTS.md`, module headers |
| Renderer never imports Node/Electron/Tauri APIs. | `AGENTS.md`, sandbox |
| No new renderer dependencies; pdf.js is vendored. | `AGENTS.md` |
| Strict CSP: no `style=`, inline handlers, `eval`, or CDN. | `AGENTS.md`, `main.js` |
| One concern per commit. | `AGENTS.md` |
| Never push; owner pushes. | `AGENTS.md` |
| PII only in encrypted records; caches wipe on lock. | `AGENTS.md` |
| Both themes and reduced motion on every change. | `AGENTS.md` |

---

## 20. Traceability matrix

### 20.1 Functional requirements → use cases → model → tests

| Requirements | Use cases | Classes / modules | Sequences / activities | Test evidence |
|---|---|---|---|---|
| `FR-VLT-01`–`FR-VLT-05` create/open/unlock/lock | `UC-01`–`UC-05` | `CLS-01`, `CLS-02`, `CLS-05`, `CLS-06`, `MOD-01`, `MOD-14`, `MOD-16` | `AD-01`, `AD-02`, `AD-03`, `AD-16`, `SEQ-01`–`SEQ-04`, `SEQ-21` | `crypto.test.mjs`, `renderer-session.test.mjs` (unlock/save failure), `main-process.test.mjs` |
| `FR-VLT-06` auto-lock | `UC-06` | `CLS-19`, `UI-01` | `TD-02`, `SEQ-24` | `renderer-session.test.mjs` (session invalidation) |
| `FR-VLT-07`–`FR-VLT-08` passphrase/seed rotation | `UC-07`, `UC-08` | `CLS-02`, `CLS-05`, `CLS-06`, `MOD-01` | `AD-04`, `AD-05`, `SEQ-19`, `SEQ-20` | `crypto.test.mjs` |
| `FR-VLT-09`–`FR-VLT-10` backup/reveal/forget | `UC-09`–`UC-11` | `MOD-14`, `MOD-19` | `AD-21`, `SEQ-25` | `main-process.test.mjs` (forget path); backup/reveal manual |
| `FR-VLT-11`–`FR-VLT-12` settings/window | `UC-12`, `UC-54` | `UI-09`, `UI-10` | `COM-10`, `SEQ-23` | Manual/desktop |
| `FR-FIL-01`–`FR-FIL-04` import/encrypt/EXIF | `UC-13`–`UC-15` | `CLS-08`–`CLS-11`, `MOD-01`, `MOD-09` | `AD-06`, `AD-07`, `SEQ-05`, `SEQ-06` | `renderer-session.test.mjs` (capacity guard), `vault-limits.test.mjs` |
| `FR-FIL-05`–`FR-FIL-06` search/reorder | `UC-16`, `UC-17` | `UI-03`, `MOD-10` | `AD-19`, `COM-03` | `renderer-session.test.mjs` (name indexing) |
| `FR-FIL-07`–`FR-FIL-12` viewer/media | `UC-18`–`UC-24` | `UI-04`, `UI-13`, `UI-14` | `AD-09`, `SEQ-07`–`SEQ-09`, `TD-04`, `TD-10` | `renderer-session.test.mjs` (viewer URL, text) |
| `FR-FIL-13`–`FR-FIL-14` export/delete | `UC-25`, `UC-26` | `UI-04`, `CLS-01` | `AD-10`, `AD-11`, `SEQ-10`, `SEQ-11` | `renderer-session.test.mjs` |
| `FR-FIL-15`–`FR-FIL-17` verify/originals/limits | `UC-27`, `UC-28`, `UC-58` | `MOD-04`, `MOD-09`, `MOD-14` | `AD-08`, `AD-18`, `SEQ-18` | `vault-store.test.mjs`, `record-access.test.mjs`, `main-process.test.mjs` |
| `FR-JRN-01`–`FR-JRN-04` journal browse/save/search/progress | `UC-29`–`UC-35` | `CLS-12`, `CLS-15`, `CLS-16`, `MOD-03` | `AD-12`, `AD-20`, `SEQ-12`, `COM-04` | `journal.test.mjs` |
| `FR-JRN-05`–`FR-JRN-07` life/export | `UC-36`–`UC-39` | `CLS-14`, `CLS-18`, `MOD-03` | `AD-20`, `SEQ-12` | `journal.test.mjs` (export) |
| `FR-SEC-01`–`FR-SEC-05` secrets CRUD/copy | `UC-40`–`UC-44` | `CLS-13`, `CLS-17`, `UI-06` | `AD-13`, `AD-14`, `SEQ-13`, `COM-05`, `TD-03` | `main-process.test.mjs` (clipboard) |
| `FR-GAL-01`–`FR-GAL-05` gallery | `UC-45`–`UC-48` | `MOD-20`–`MOD-22`, `UI-08` | `AD-15`, `SEQ-14`, `COM-07`, `TD-05` | Manual; thumbnail queue tests |
| `FR-UX-01`–`FR-UX-07` appearance/accessibility | `UC-49`–`UC-53` | `UI-09`, `UI-12` | `COM-10` | Manual/visual |
| `FR-SEC-06`–`FR-SEC-09` crypto/tamper/wipe | `UC-55`, `UC-56` | `MOD-01`, `MOD-07`, `MOD-08` | `AD-02`, `AD-16`, `AD-18`, `SEQ-17`, `TD-08` | `crypto.test.mjs`, `integrity-client.test.mjs` |
| `FR-SEC-10`–`FR-SEC-15` paths/limits/CSP/atomic/clipboard/shield | `UC-57`–`UC-60` | `MOD-14`, `MOD-16`, `MOD-17`, `MOD-19` | `AD-17`, `SEQ-15`, `SEQ-16`, `TD-07` | `main-process.test.mjs`, `vault-store.test.mjs`, `vault-header.test.mjs` |
| `FR-SHL-01`–`FR-SHL-04` shells/parity | `UC-01`–`UC-12`, `UC-54` | `MOD-13`–`MOD-19` | `COM-09`, `SEQ-21`, `SEQ-23` | `main-process.test.mjs`; Tauri manual |

### 20.2 Non-functional requirements → evidence

| NFR | Model element | Evidence |
|---|---|---|
| `NFR-SEC-01` confidentiality | `CLS-02`, `CLS-08`, `SEC-INV-01` | `container.mjs`, `vault-crypto.mjs` |
| `NFR-SEC-02` key isolation | `CLS-04`–`CLS-07`, `SEC-INV-02` | `vaultImportAESKey`, `vaultWipeRaw` |
| `NFR-SEC-03` tamper resistance | `SM-09`, `AD-18` | `tamperSample`, `checkIndexedIntegrity` |
| `NFR-SEC-04` path confinement | `COM-01`–`COM-10`, `INT-01` | `main.js` path checks, `lib.rs` |
| `NFR-SEC-05` offline | `NODE-01`–`NODE-08` | CSP, no fetch/XHR |
| `NFR-PERF-01` unlock responsiveness | `TD-01`, `SEQ-02` | Worker, indexed manifest save |
| `NFR-PERF-02` large vaults | `SEQ-15`, `TD-07` | Indexed store, 4 MiB chunks |
| `NFR-PERF-03` thumbnail concurrency | `TD-06` | `thumbnail-queue.mjs` |
| `NFR-PERF-04` gallery hydration | `TD-05` | 5-job pool, 6 s video cap |
| `NFR-REL-01` save ordering | `TD-07`, `SM-07` | `save-writer.mjs` |
| `NFR-REL-02` atomicity | `SEQ-15`, `SEQ-16` | `vault-store.js`, `vault-header.js` |
| `NFR-REL-03` stale cancellation | `TD-11` | `sessionId` guards |
| `NFR-USE-01` keyboard-first | Appendix F | `wire` key handler |
| `NFR-USE-02` honest copy | `FR-SEC-14`, `FR-SEC-15` | UI copy, README |
| `NFR-A11Y-01` accessibility | `UX-INV-01`–`UX-INV-10` | `index.html`, `styles.css` |
| `NFR-MNT-01` modularity | `PKG-03`, `MOD-01`–`MOD-09` | Module boundaries |
| `NFR-MNT-02` testability | §19.9 | `test/` |
| `NFR-PORT-01` portability | `NODE-02`, `NODE-03` | Electron/Tauri configs |
| `NFR-DATA-01` forward compatibility | `CLS-02`, `CLS-15` | Versioned container, tolerant parse |

### 20.3 Use case → sequence/activity cross-reference

| Use case | Activity | Sequence | Communication |
|---|---|---|---|
| `UC-01` Create | `AD-01` | `SEQ-01` | `COM-01` (unlock half) |
| `UC-02` Open | `AD-02` (load) | `SEQ-21` | `COM-09` |
| `UC-03` Unlock pass | `AD-02` | `SEQ-02` | `COM-01` |
| `UC-04` Unlock seed | `AD-03` | `SEQ-03` | `COM-01` |
| `UC-05` Lock | `AD-16` | `SEQ-04` | `COM-01` |
| `UC-06` Auto-lock | `AD-16` | `SEQ-24` | `COM-01` |
| `UC-07` Change pass | `AD-04` | `SEQ-19` | `COM-01` |
| `UC-08` Rotate seed | `AD-05` | `SEQ-20` | `COM-01` |
| `UC-09`–`UC-11` Backup/reveal/forget | `AD-21` | `SEQ-25` | — |
| `UC-13` Import dialog | `AD-06` | `SEQ-05` | `COM-02` |
| `UC-14` Import drop | `AD-07` | `SEQ-06` | `COM-02` |
| `UC-18` Viewer | `AD-09` | `SEQ-07`–`SEQ-09` | `COM-03` |
| `UC-25` Export | `AD-10` | `SEQ-10` | `COM-03` |
| `UC-26` Delete | `AD-11` | `SEQ-11` | `COM-03` |
| `UC-27` Verify | `AD-18` | `SEQ-17` | `COM-08` |
| `UC-28` Delete originals | `AD-08` | `SEQ-18` | `COM-02` |
| `UC-29`–`UC-39` Journal | `AD-12`, `AD-20` | `SEQ-12` | `COM-04` |
| `UC-40`–`UC-44` Secrets | `AD-13`, `AD-14` | `SEQ-13` | `COM-05` |
| `UC-45`–`UC-48` Gallery | `AD-15` | `SEQ-14` | `COM-07` |
| `UC-49`–`UC-54` UX/settings | — | `SEQ-22`, `SEQ-23` | `COM-10` |
| `UC-55` Tamper | `AD-18` | `SEQ-17` | `COM-08` |
| `UC-56` Wipe | `AD-16` | `SEQ-04` | `COM-01` |
| `UC-57` Clipboard | `AD-14` | `TD-03` | `COM-05` |
| `UC-58` Limits | `AD-06` | `SEQ-05` | `COM-02` |
| `UC-59` Paths | all shell flows | `INT-01` | all |
| `UC-60` Structure | `AD-02` | `SEQ-21` | `COM-09` |

### 20.4 Traceability notes

- Every functional requirement maps to at least one use case and one model element.
- Every core use case maps to at least one activity and one sequence.
- Every security invariant maps to code in `vault-crypto.mjs`, `vault-store.js`, or `main.js`.
- Requirements without automated tests are marked “Manual” in §20.1; these are UX/gallery/Tauri-parity areas.
- The traceability matrix is the checklist for a diagram author: if a diagram cannot be traced to a requirement, it is decorative and should be omitted.

---

## 21. Gaps, assumptions, and open questions

### 21.1 Planned features — out of as-is scope

| Feature | Status | Source | Model impact if built |
|---|---|---|---|
| Windows Hello session quick unlock | Planned, not shipped | `FUTURE_USES.md`, `docs/internal/PLAN.md` | New actor `ACT-10`, `VaultAPI.verifyUserPresence`, new state in `SM-02`, new security invariant |
| Albums / tags | Planned, not shipped | `docs/internal/PLAN.md` Track A | `VaultRecord.albums: String[*]`; new use cases; filter UI |
| Captions | Planned, not shipped | `docs/internal/PLAN.md` Track B | `VaultRecord.caption` encrypted; search matches caption |
| Text notes (`kind=note`) | Planned, not shipped | `docs/internal/PLAN.md` Track B | New `NoteRecord` subclass; ID prefix; editor pane |
| Recently deleted / trash | Planned, not shipped | `docs/internal/PLAN.md` Track C | Soft-delete state; key retained until purge; conflicts with current crypto-delete |
| Backup reminder | Planned, not shipped | `docs/internal/PLAN.md` Track C | Settings state; no vault schema change |
| Move vault | Planned, not shipped | `docs/internal/PLAN.md` Track C | Shell operation; path bookmark update |
| `--verify <file>` CLI | Planned, not shipped | `docs/internal/PLAN.md` Track C | Headless tamper sample; new deployment artifact |
| Full Tauri parity | Planned, not shipped | README, `tauri-bridge.js` | New Rust commands; remove fallbacks |
| Slideshow / memory lane | Planned, not shipped | `docs/internal/PLAN.md` Track D | New gallery mode; idle screensaver |
| Favorites | Open question | `docs/internal/PLAN.md` | Possibly a special album |

The as-is model in §1–§19 must not rely on these features. Where a roadmap item is named outside this section (for example `ACT-10` or the `«future»` profile stereotype), it is explicitly marked future and is not part of any as-is diagram. §21 is the authoritative roadmap list.

### 21.2 Documentation vs code discrepancies

| # | Claim | Code reality | Impact on model |
|---:|---|---|---|
| 1 | README: “67 automated tests”; `AGENTS.md`: “41/41” | 72 `node:test` cases + 41 legacy assertions = 113 checks | Test count is not a model element; note in §19.9 |
| 2 | `docs/internal/PLAN.md`: “52/52 tests green” | Same 113-check suite | Historical plan snapshot |
| 3 | README: “rich in-app plaintext editor” for text/PDF | Viewer renders text read-only via `textContent`, first 200 KiB; no editor | No editor use case or class; only preview |
| 4 | README: opening/saves “still buffer the whole file” | Electron has metadata-only indexed open and streamed save; full-file fallback remains for Tauri/browser | Model includes both paths; indexed is primary on Electron |
| 5 | README: Tauri “5.4 MB EXE & 29 MB RAM” | Historical measurement; README itself says not current | Deployment figures are illustrative, not guarantees |
| 6 | README: “optional Windows Hello quick unlock” in feature list | Not shipped; roadmap only | Excluded from as-is; §21.1 |
| 7 | Root `pcvault/index.html`, `renderer.js`, `phantom-gallery.mjs` exist | App loads `src/`; root files are stale (Aug 26) | Marked `«legacy»` in §10 |
| 8 | `pdfjs-dist` is a devDependency | Runtime uses vendored `src/vendor/pdfjs/` | Model treats PDF.js as a vendored component, not an npm runtime dependency |
| 9 | README says “photo & document vault” in places | App also stores video, PDF, text, journal, secrets, life data | Model includes all six record kinds |
| 10 | `AGENTS.md` says “41/41” and lists only crypto/container/journal | Additional test files exist for store, limits, integrity, renderer, etc. | Test map in §19.9 is authoritative for the model |

### 21.3 Assumptions

| ID | Assumption |
|---|---|
| `ASM-01` | The app runs on Windows 10/11 with WebCrypto and a Chromium/WebView2 engine. |
| `ASM-02` | Exactly one vault is open at a time. |
| `ASM-03` | The user is the only person with the passphrase/seed. |
| `ASM-04` | The shell process is trusted; the renderer is untrusted. |
| `ASM-05` | Dialogs are the only source of trusted filesystem paths. |
| `ASM-06` | The `.cvault` file is the only persisted copy of vault content (backups are user-made copies). |
| `ASM-07` | `manifest.prefs` is non-secret by design. |
| `ASM-08` | Photos are re-encoded to JPEG; videos/docs are stored byte-for-byte. |
| `ASM-09` | Journal dates are local calendar dates, not UTC instants. |
| `ASM-10` | The system clock is roughly correct; journal “today” depends on it. |
| `ASM-11` | Windows clipboard history may retain copied secrets; the UI warns. |
| `ASM-12` | Screenshot protection is best-effort, not a guarantee. |
| `ASM-13` | Tauri is a secondary shell with a documented subset of `VaultAPI`. |
| `ASM-14` | The stale root files are not part of the running app. |
| `ASM-15` | No network call is permitted, including telemetry, updates, or fonts. |

### 21.4 Open questions

| ID | Question | Why it matters |
|---|---|---|
| `Q-01` | Should the 3-record tamper sample become a full scan option? | Current sample is eventual, not immediate |
| `Q-02` | Should trash soften cryptographic delete by default? | Conflicts with the “delete destroys the key” promise |
| `Q-03` | Should albums be flat tags or nested collections? | Changes the record schema and UI |
| `Q-04` | Should notes be plain text or Markdown-lite? | Changes the note editor and export |
| `Q-05` | Where should the Windows Hello DPAPI blob live? | Security review decision |
| `Q-06` | Should Tauri reach full parity or stay a lightweight shell? | Affects component/deployment model |
| `Q-07` | Should `--verify` be a CLI flag on the app or a separate binary? | New deployment artifact |
| `Q-08` | Should clipboard history be cleared, or only the clipboard? | Windows API limits |
| `Q-09` | Should backup reminders store a timestamp in settings or the manifest? | PII/portability tradeoff |
| `Q-10` | Should the viewer gain a text editor? | README currently overclaims it |

### 21.5 Modeling exclusions

- No CSS-level wireframes; only screen IDs and control roles.
- No exact pixel layout; `styles.css` is the source.
- No performance benchmark model; only timing constraints and observed budgets.
- No formal threat model beyond the asset/adversary table.
- No sequence for every minor UI transition (toasts, pill animations, hover states).
- No model of the Windows scheduler, GPU, or filesystem internals.
- No model of third-party antivirus, backup agents, or OS-level malware.

---

## 22. Appendix

### 22.1 Appendix A — container byte layout

```text
Offset 0       4 bytes     "CVLT" magic
Offset 4       4 bytes     u32 LE format version = 1
Offset 8       4 bytes     u32 LE header JSON byte length (H)
Offset 12      H bytes     manifest JSON (UTF-8)
Offset 12+H    ...         record 0
                           u32 LE JSON length (J0)
                           J0 bytes record JSON (UTF-8)
                           photoLen bytes raw ciphertext
                           record 1
                           ...
```

Record JSON fields: `id`, `kind`, `mime`, `size`, `createdAt`, `nameIv`, `name`, `iv`, `itemKey`, `photoIv`, `photoLen`, plus `year` for journal records. The `photo` bytes are never inside the JSON.

### 22.2 Appendix B — key hierarchy

```text
Passphrase ──PBKDF2-SHA-256(600k, saltP)──▶ KEK_p ──AES-GCM──▶ wrap  ─┐
                                                                       ├──▶ DEK (32 bytes)
12-word seed ──PBKDF2-SHA-256(600k, saltS)──▶ KEK_s ──AES-GCM──▶ seedWrap ┘
                                                                       │
                                                                       ▼
                                                        AES-GCM wrap per record
                                                                       │
                                                                       ▼
                                                              ItemKey (32 bytes)
                                                                       │
                                                                       ▼
                                                        AES-GCM name + payload
```

- `KEK_p`, `KEK_s`, `DEK`, and item keys are non-extractable after import.
- Raw DEK exists only between `createVault`/`unlock*` and `vaultImportAESKey`, then is wiped.
- Raw item key exists only between `wrapItemKey` and `vaultImportAESKey`, then is wiped.
- Deleting a record removes its `itemKey` wrap; the item key cannot be recovered.

### 22.3 Appendix C — record field quick reference

| Field | Photo | Video | Doc | Journal | Secret | Life |
|---|---|---|---|---|---|---|
| `id` prefix | `p` | `v` | `d` | `j` | `d` | `l` |
| `kind` | `photo` | `video` | `doc` | `journal` | `secret` | `life` |
| `mime` | `image/jpeg` | `video/*` | original | `application/x-vault-journal` | `application/x-vault-secret` | `application/x-vault-life` |
| `year` | — | — | — | required | — | — |
| Payload | JPEG | original | original | year JSON | secret JSON | life JSON |
| Name plaintext | filename | filename | filename | year string | label | `__life__` |
| At most one | — | — | — | per year | — | yes |

Note: `doc` and `secret` both use the `d` prefix; `kind` disambiguates them.

### 22.4 Appendix D — keyboard shortcuts

| Shortcut | Action | Scope |
|---|---|---|
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Cycle Vault ↔ Journal | Unlocked |
| `Ctrl+1` | Vault tab | Unlocked |
| `Ctrl+2` | Journal tab | Unlocked |
| `Ctrl+3` | Secrets tab | Unlocked |
| `Ctrl+K` / `Ctrl+F` | Focus search | Unlocked |
| `Ctrl+I` | Add files | Unlocked |
| `Ctrl+G` / `G` | Toggle gallery | Unlocked |
| `Ctrl+,` | Settings | Unlocked |
| `Ctrl+L` | Lock | Unlocked |
| `Ctrl+N` | New journal entry / new secret | Tab-dependent |
| `Ctrl+S` | Save journal entry / secret | Tab-dependent |
| `Ctrl+E` | Export viewer item / journal year | Viewer/Journal |
| `Ctrl+?` / `Ctrl+/` | Shortcut help | Unlocked |
| `Esc` | Back-stack: viewer → gallery → settings → life → search → entry | Global |
| `Backspace` | Back when not typing | Global |
| `←` / `→` | Previous/next item | Viewer |
| `F` | Fullscreen | Viewer |
| `+` / `-` / `0` | Zoom in/out/reset | Viewer/photo |
| `Space` | Play/pause video | Viewer/video |
| `Delete` | Delete item | Viewer |
| `Alt+←` / `Alt+→` | Previous/next journal year | Journal |
| `Ctrl+PageUp` / `Ctrl+PageDown` | Previous/next journal year | Journal |
| `Ctrl+Enter` | Save journal entry / secret | Journal/Secrets |

### 22.5 Appendix E — glossary

| Term | Meaning |
|---|---|
| **DEK** | Data Encryption Key; 32-byte AES key that wraps item keys |
| **KEK** | Key Encryption Key; derived from passphrase or seed |
| **Item key** | Per-record 32-byte AES key |
| **Wrap** | AES-GCM encryption of a key |
| **Manifest** | Plaintext header with wrapped keys and UI prefs |
| **Record** | One encrypted entry in the vault |
| **Tamper sample** | Deterministic 3-record verification on unlock |
| **Indexed open** | Electron metadata-only open; payloads read on demand |
| **Streamed save** | Electron save that reuses unchanged ciphertext |
| **Phantom / Phantom V2 / Drift** | Three gallery styles |
| **PII** | Personally identifiable information |
| **CSP** | Content Security Policy |
| **BIP-39** | 12-word recovery seed standard |
| **DPAPI** | Windows Data Protection API (planned Hello feature only) |

### 22.6 Appendix F — UML coverage checklist

| UML 2.5 diagram | Section | Status |
|---|---|---|
| Use case | §4 | Complete catalogue, relationships, detailed core UCs |
| Class | §5, §6 | Domain classes, modules, interfaces, enumerations |
| Object | §7 | Three snapshots: unlocked, locked, create-pending |
| Component | §8 | Components, ports, interfaces, dependencies |
| Composite structure | §9 | Vault, renderer, save, integrity, gallery collaborations |
| Package | §10 | Package tree, allowed/forbidden dependencies |
| Deployment | §11 | Nodes, artifacts, communication paths |
| Profile | §12 | Stereotypes, tagged values, constraints |
| Activity | §13 | 12 detailed activities + 9 summaries |
| State machine | §14 | 11 state machines |
| Sequence | §15 | 25 sequence models |
| Communication | §16 | 10 communication collaborations |
| Interaction overview | §17 | 10 overviews with `ref` nodes |
| Timing | §18 | 12 timing models |

### 22.7 Appendix G — source evidence index

| Evidence | Location |
|---|---|
| Crypto constants and operations | `pcvault/src/vault-crypto.mjs` |
| Container format | `pcvault/src/container.mjs` |
| Journal domain | `pcvault/src/journal.mjs` |
| Chunked reads / indexed integrity | `pcvault/src/record-access.mjs` |
| Save ordering | `pcvault/src/save-writer.mjs` |
| Thumbnail budget | `pcvault/src/thumbnail-queue.mjs` |
| Integrity worker | `pcvault/src/integrity-client.mjs`, `pcvault/src/integrity-worker.mjs` |
| Size limits | `pcvault/src/vault-limits.mjs` |
| UI behavior | `pcvault/src/renderer.js` |
| Screens and controls | `pcvault/src/index.html` |
| Themes and motion | `pcvault/src/styles.css` |
| Electron shell and IPC | `pcvault/main.js`, `pcvault/preload.js` |
| Indexed store | `pcvault/vault-store.js` |
| Manifest writer | `pcvault/vault-header.js` |
| Tauri shell | `pcvault/src-tauri/src/lib.rs` |
| Tauri bridge | `pcvault/src/tauri-bridge.js` |
| Tauri config | `pcvault/src-tauri/tauri.conf.json`, `pcvault/src-tauri/capabilities/default.json` |
| Product claims | `README.md`, `pcvault/README.md` |
| Contributor rules | `pcvault/AGENTS.md` |
| Shipped history | `docs/internal/HANDOFF.md`, `docs/internal/HANDOFF-FABLE.md` |
| Roadmap | `FUTURE_USES.md`, `docs/internal/PLAN.md` |
| Tests | `pcvault/test/` |

### 22.8 Appendix H — diagram production order

1. **Context and use cases** — §1, §3, §4.
2. **Domain class model** — §5.
3. **Module/component model** — §6, §8.
4. **Key sequences** — §15.3 (unlock), §15.6 (import), §15.8 (viewer), §15.13 (journal), §15.16 (save).
5. **State machines** — §14.1 (vault), §14.3 (viewer), §14.6 (gallery), §14.7 (save).
6. **Activities** — §13.2 (unlock), §13.6 (import), §13.8 (verify/delete), §13.12 (journal), §13.13 (lock).
7. **Object snapshots** — §7.1 (unlocked), §7.2 (locked).
8. **Deployment and package** — §10, §11.
9. **Communication and overview** — §16, §17.
10. **Timing and profile** — §18, §12.

This order keeps every later diagram traceable to a requirement, class, and source file.

---

*End of model. No diagrams are generated in this document by design; every section supplies the elements, relationships, flows, and evidence needed to draw them.*
