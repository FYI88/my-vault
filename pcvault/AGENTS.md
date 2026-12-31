# AGENTS.md — My Vault contributor guide (humans plus agents)

Offline zero-knowledge vault. Electron plus Tauri shells share `src/`. No network calls exist anywhere; keep it that way.

## Run, check, test

- `npm start` in `pcvault/` — the app. Quit fully between CSS edits (tray quit; `Ctrl+R` keeps stale CSS).
- `node --check <file>` after every JS edit. Blank window plus no login equals parse failure until proven otherwise.
- `npm test` — must stay at **174 passing** (41 legacy: 18 crypto, 9 container, 14 journal; 133 `node:test` checks).
- GitHub Actions runs the same suite on Windows (`.github/workflows/test.yml`).
- `npm run dist && npm run smoke` builds the real `.exe` and drives it with a disposable vault (`.github/workflows/smoke.yml` does the same). A new main-process file must be added to `build.files` in `package.json` or the `.exe` will not start.
- Manual Electron checks: `node test/perf-large-vault.mjs 64 --smoke` (generated vault, real app), `node test/perf-large-vault.mjs 256` (perf) and `node test/bench-store.mjs 1700` (save speed, no Electron). None run in `npm test`.

## Hard rules

1. Never touch `src/vault-crypto.mjs` or `src/container.mjs` without explicit approval.
2. Strict CSP: no `style=` attributes, no inline handlers, no `eval`, no CDN, no new dependencies.
3. PII lives only in encrypted records (`journal`, `secret`, `life` kinds). Caches wipe on `lock()`. `manifest.prefs` is PLAINTEXT — UI prefs only.
4. Sandbox: the renderer gets no `File.path`. Disk paths come only from main-process dialogs.
5. All three themes (cream, `body.theme-mono`, and dark, which is mono plus `html.dark`) and `prefers-reduced-motion` plus manual reduced mode on every change.
6. No emoji in UI. Lucide-style inline SVG only.
7. Port code only from licenses that allow redistribution (not React Bits: Commons Clause), and credit it in `THIRD_PARTY_NOTICES.md`. Keep `PRIVACY.md` true when storage or network behaviour changes.
8. One concern per commit (`feat:`, `fix:`, `docs:`, `style:`, `perf:`). Never push — owner pushes.

## Multi-agent discipline

- One branch per job (`astra/*`, `fable/*`), one PR, never `master`.
- Findings rounds stay code-free with severity `blocker`, `should-fix`, `nit`.
- Read `docs/internal/HANDOFF-FABLE.md` first, then only files it names. Log each round there (§10 or later).

## UI vocabulary

- Tabs and segmented rows: sliding pill (`.v-tabs` plus indicator, snap on hidden, animate on click).
- Binary choices: `role=switch` controls. Three or more options: pills.
- Labels are `JetBrains Mono` uppercase microcopy. Display type is DM Serif italic, and the mono theme uses JetBrains Mono.
- Motion tokens: `--ease`, `--ease-spring`, `--t-fast/med/slow`. Enter animations use `backwards` fill.
- Every rAF loop stops on lock plus tab switch. Every grid stays memory-only (no disk caches).
