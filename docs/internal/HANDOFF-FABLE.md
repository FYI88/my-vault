# HANDOFF-FABLE — My Vault UI polish pass (for Fable 5)

Read THIS file plus only the files it names. Latest crash-fix status is in §27; §§21–26 are historical and may contain stale branch names, line numbers, test counts, and "uncommitted" labels. Current branch: `updatingtoV2`. Crypto/container edits still require explicit approval. Grep function names rather than relying on old line anchors.

## 0. Run it (2 min)

1. `cd pcvault` then `npm start` — Electron loads `src/index.html`
2. Create vault, unlock, open Vault / Journal / Secrets tabs
3. Quit fully from tray between CSS edits — Electron caches `styles.css`, `Ctrl+R` is not enough
4. Static checks: `node --check src/renderer.js` plus boot harness `node C:/Users/<user>/AppData/Local/Temp/opencode/bootcheck.mjs` (expect `BOOT OK`, ignore the typeless-package warning)

## 1. Files that matter (only these)

- `src/index.html` (499 lines) — all markup, element IDs below
- `src/renderer.js` (3039 lines) — all UI logic, all crypto calls (WebCrypto, no deps)
- `src/styles.css` (1221 lines) — all styling, cream default plus `body.theme-mono`
- `src/vault-crypto.mjs` — READ ONLY: PBKDF2 600k, AES-256-GCM, BIP-39, key wrap. Do not touch.
- `src/container.mjs` — READ ONLY: `.cvault` file format. Do not touch.
- `main.js`, `preload.js` — Electron bridge (`window.vaultAPI`). Do not touch unless the task says so.
- Gallery modules (`phantom-gallery.mjs`, `phantom-gallery-v2.mjs`, `drift-wall.mjs`, `wormhole.mjs`, `particles.mjs`) — out of scope, do not restyle.

## 2. Invariants — DO NOT BREAK (5)

1. No network, no eval, no `new Function`, no inline event handlers — strict CSP.
2. `manifest.prefs` rides PLAINTEXT in the file header — UI prefs only (theme, gallery style). Never put DOB, secrets, or journal text there.
3. PII lives only in encrypted records: files (`photo`/`video`/`doc`), journal (`kind=journal`), secrets (`kind=secret`), life DOB (`kind=life`, name `__life__`). Plaintext caches (`nameCache`, `journalCache`, `secretsCache`, `lifeCache`) are wiped in `lock()` (`renderer.js:520`).
4. Photos re-encode through canvas on import (EXIF strip, `stripExif`, `renderer.js:642`). Clipboard copies auto-clear in 30 s (`copyWithClear`, `renderer.js:974`).
5. Frameless window: page draws traffic lights plus Win controls, IPC via `data-win` attrs (`initWindowControls`, `renderer.js:2502`).

## 3. UI map (selectors + code anchors)

- Screens: `#screen-welcome #screen-create #screen-seed #screen-locked #screen-unlocked #screen-settings`, switched by `show(name)` (`renderer.js:154`). Sidebar `#sidebarTray` delegates `data-action` clicks; `#addFilesBtn` has its own direct listener.
- Tabs (Phase 1 `.v-tabs`): markup `index.html:122-129` (`#vaultTabs` + `#vaultTabsInd` + 3 `.v-tab` with `aria-selected`). Sliding pill logic `activeTabBtn/setTabsSelected/placeTabsIndicator` (`renderer.js:1809-1830`); screens switch in `showVaultTab/showJournalTab/showSecretsTab` (`renderer.js:1832-1872`). Indicator measures layout — hidden tabs read zero width, so placement snaps on `show(unlocked)`, resize, `fonts.ready`, and animates only on click. Arrow keys cycle tabs. Shortcuts: `Ctrl+1/2/3`, `Ctrl+Tab`.
- Journal toolbar: `#journalYearPrev #journalYearBtn #journalYearNext`, ring SVG `#journalYearRing` (static blood-black `#5c0909` progress arc) + `#journalYearComet` (bright `#e5383b` pulse ping-ponging inside the filled arc only, rAF loop `startRingSweep/stopRingSweep`, `renderer.js:1620-1650`). Loop must stop on lock and tab switch. Label `#journalYearLabel`.
- Year-progress sub-page (inside `#journalPane`): `#journalYearProgress`, close `#yearProgressClose`, stats `#yearProgressStats`, 53-dot grid `#yearWeeksGrid`, `Esc` closes (`toggleYearProgress`, `renderer.js:1615`).
- Life-weeks block (spec: `C:/Users/<user>/Documents/<notes-folder>/life-weeks-page.md`): intro `#lifeIntro #lifeDobIntro #lifeVisualizeBtn`; editor `#lifeMain #lifeDobInput #lifeExpectancyInput(1-130) #lifeClearBtn`; stat cards `#lsLived #lsLeft #lsTotal #lsTotalLabel #lsAge #lsPct #lsBday #lsEnds`; decade ruler `#lifeDecades` (green `#00c853` glow fill); grid `#lifeWeeksGrid` (lived black, current `#6ee7b7`, future white, ring every 520th, built once per DOB and cached via `dataset.key`). Logic `getLifeData/saveLifeData/clearLifeData` (`renderer.js:1087-1125`), render in `renderYearProgress` (`renderer.js:1652`).
- Secrets tab: composer `#secretsLabel #secretsUsername #secretsSecret(+#secretsRevealBtn) #secretsUrl #secretsNotes #secretsSaveBtn #secretsCancelBtn` as search-pill bars (`.secret-field`, lucide glyphs, one-word placeholders, examples in `title`); category plus filter are sliding segmented controls (`#secretsCatTabs/#secretsCatInd`, `#secretsFilterTabs/#secretsFilterInd`, generic `wireSegBar`, seated on tab show plus resize plus fonts). List `#secretsList`. Row actions: eye toggle (lucide SVG icons, never emoji), copy user, copy secret, edit, two-tap delete. Logic `renderer.js:889-1080`.
- Viewer `#itemOverlay`: stage `#viewerStage` (`#itemImg #itemVideo #viewerPlay #itemPdf #itemText #itemDocInfo`), HUD `#viewerTop #viewerBottom`, `#viewerCount`. Zoom/pan state, chrome auto-fade 2.5 s (`renderer.js:80-140`). `Esc` closes, arrows move, `f` fullscreen, `Delete` armed-delete.
- Shortcuts help: generated by `ensureHelpOverlay` (`renderer.js:283`), toggle `Ctrl+?`. Full map lives in the global `keydown` handler at end of `wire()` (`wire()`, `renderer.js:2540`).
- Settings cards in 3 collapsible groups (`#groupLook` appearance, `#groupProtect` protection, `#groupVault` vault plus recovery, danger collapsed by default, backup card pinned visible): `#idlePills`, theme plus `#fontPills` folded in, `#bgPills`, `#galleryStylePills` (grid numbers behind `#pgAdvancedToggle`), `#motionPills`, originals plus privacy `role=switch` controls, forms `#changeForm #rotateForm`, `#revealBtn #backupBtn`. Window-chrome picker card is gone (auto `win`, old picks respected). Group state persists in `LS_SECGROUPS`.

## 4. Design tokens (use these, add nothing competing)

- Cream: `--cream #fbf6f3 --card #fff --rose-dark #c47b83 --mauve-dark #7a5f74 --sage-dark #6f7a5c --gold-dark #a8853a --text #4a3f42 --text-soft #756568 --border #e9dcd8 --shadow --bg`
- Additive ink and elevation (migrated from Phase 1 kit): `--rose-ink #b3545f --sage-ink #6b7559 --gold-ink #8a6d30 --mauve-ink #8b6681 --rose-fill #b55a64 --border-strong #c4a197 --e1 --e2 --e3` plus motion `--ease --ease-spring --t-fast 120ms --t-med 190ms --t-slow 280ms`
- Mono theme (`body.theme-mono`): near-black on white, GC Beluga Mono 14px, same token names remapped (ink becomes `#111/#555/#666/#2b2b2b`, elevation neutral black). Tab and ring rules carry explicit mono overrides.
- Fonts (bundled offline, never CDN): DM Serif Display italic (display), Cormorant Garamond (body), JetBrains Mono (labels), GC Beluga Mono (mono theme).
- Tabs motion spec: indicator `transform 280ms spring(.34,1.5,.64,1)` plus `width 190ms ease`; press `:active scale(.95)`; all off under `prefers-reduced-motion`.

## 5. Gotchas (learned the hard way)

1. One duplicate `const` anywhere in `renderer.js` = blank app, no login (module fails to parse). Always run `node --check` after edits.
2. Stale CSS: always quit the app fully; the boot harness cannot catch visual regressions.
3. `placeTabsIndicator` on a hidden tablist reads zero — never call it except after visible placement paths listed above.
4. Every rAF loop needs a stop path on `lock()` and tab switch (see `ringSweepRaf` pattern).
5. Life grid is ~4680 nodes — build once per DOB and cache, never rebuild per keystroke.
6. Never store anything sensitive in `localStorage` (legacy `lifeWeeksDOB` keys are migrated into the vault once, then deleted).
7. CSP `style-src 'self'` blocks BOTH `style=` attributes and JS-set `element.style` (verified live in Electron). Animate with classes and keyframes, never inline styles.

## 6. Task for Fable

Polish pass over Vault grid, Journal, Secrets, tabs, and viewer chrome: spacing rhythm, alignment, hover and focus states, empty states, toast placement. Keep every ID, keep all behavior, keep both themes, keep reduced-motion support. No new dependencies, no network, no font changes.

## 7. Done when (15 min verify)

1. `node --check` clean plus harness `BOOT OK` (plus `smoke.mjs` 25/25 in `C:/Users/<user>/AppData/Local/Temp/opencode/` — boot, pills, import plus originals offer, photo kind, viewer open plus Esc close, journal save, secret save plus decrypt, life save, tab shortcuts, wrong-passphrase reject, full lock wipe)
2. Unlock, add file, write journal entry, add secret, set DOB — all persist after relock
3. `Ctrl+1/2/3`, `Ctrl+Tab`, `Esc` stack, arrows in viewer all still work
4. Cream plus mono look intentional, no emoji anywhere in UI
5. Commit message style: `style: ...` or `fix: ...`, one concern per commit. Do not push — owner pushes.
6. Push policy: `review` remote (`VNNS719/vaultreview`) is live; `origin` (FYI88) is backup only — never push or fetch it unless the owner names it.

## 8. Already applied (do not redo)

- Premium motion layer appended at end of `styles.css` (screens stagger, button lift plus sheen, input halo `--ring`, grid arrival, viewer HUD slides, toast spring, calendar pulse, card hover, tray stagger, help pop, full reduced-motion kill).
- Zero inline `style=` left in `index.html` (CSP drops them); use `.secrets-intro` and `.secrets-footnote`.
- `#yearProgressClose` is the `searchClear` line-X SVG, never the `X` glyph.
- `.vault-input` aligns left globally, centered only under `.screen-center` (auth screens).
- `.vault-pills` wraps (`flex-wrap`), so 5-pill rows stack instead of squeezing.
- `#addFilesBtn` visibility is JS-driven per tab (`showVaultTab` shows, journal and secrets hide) — no CSS needed.

## 9. Backlog (later, not this pass)

- Sidebar overlap with `+ add files` on narrow windows — deferred by owner.
- Add-font button or picker (custom user fonts) — deferred by owner.
- `.grid-fade-imgs` plus `img.is-loaded` opt-in still needs JS (only `.is-loading` shimmer got wired).

## 10. Batch 2 applied (Fable 5.1 motion-plus-hooks, uncommitted)

- `show()` is async with a 160 ms `.leaving` exit plus race guard (`showSeq`); no caller awaits it. Unlock beat: `unlockBeat()` blooms the background 460 ms before the swap; auth forms use `setBusy` plus `shake()` (WAAPI) plus `is-wrong` on failure.
- Tray collapse uses `.collapsed`, never `.hidden` (which is `display:none` and kills fades). Viewer close fades via `.closing` (170 ms); photo open waits `img.decode()`; `viewerNav` passes `next` and `prev` for directional entry.
- Grid: `state.newIds` rise once, `.settled` gates the stagger, decrypting cells shimmer (`.is-loading`), thumbs fade via `setCellMedia` plus `img.is-loaded`. Secrets rows settle once; row delete is two-tap arm (`sure?`), no `confirm()`. Calendar months cascade only on year change (`.animate` flag).
- Dead CSS deleted: `.item-stage` block, mono leftovers, `.page-actions`, `.vault-hint`, `.hover-sim`, `.doc-meta-line`, `.vault-head-spacer`, `.cal-month-label`, one duplicate `#galleryToggleBtn.on`, `.sidebar-tray.hidden` base. Kept `.viewer-stage` selectors inside the old mono pdf-scroll rule.
- V1 motion layer replaced wholesale by v2 (do not re-add v1). V2 pairs with the classes above; reduced-motion kills all of it.
- Win-chrome controls sit clear of the full-height body scrollbar (`.title-right` offset, 10 px cream / 6 px mono).
- Year toolbar button is a mini-meridian under the label: 1 px track, mauve gradient fill, rose today-dot, charge on render. The ring plus comet are gone with zero references left. The 53-dot year grid stays in the progress section.
- Journal hero (reversible): big serif year button plus arrows plus full meridian rail with month ticks, names, and dated today-marker; streak demoted beneath. Toolbar trio (prev, year button, next, mini-meridian) deleted with zero references left; prev, next, and toggle wiring reused via kept IDs.
- Secrets chrome unified (uncommitted): filter row is a sliding `.v-tabs` control with a hidden scrollbar; composer category is plain pills again (slider kept only under search); composer inputs are journal-search bars with glyphs and one-word placeholders. No `secretsFilterPills`, `secrets-secret-row`, or `secretsCatTabs` references remain.
- Settings overhaul (uncommitted): grouped collapsible cards, binary switches replace binary pills (3+ options stay pills), chrome card cut, font folded into theme, gallery numbers under Advanced, backup pinned outside the collapsed danger body, `#screen-settings` bottom air.
- `.vault-pills` wraps, so 5-pill rows (font picker) stack instead of squeezing.
- Inner-scroller experiment reverted by owner: `body` scrolls again, `.wrap` is back to padding-only, glass plus both `scrollTo` calls use `window` again. Win-chrome controls keep their scrollbar clearance offset.
- Deviations from the paste: `enterWithDek` and `handleSeedDone` kept their adopt and tamper tails with `unlockBeat()` inserted (no wholesale tail swap); `reducedMotion()` guards `matchMedia` for non-browser harnesses; `shake()` guards `el.animate`; `#secretsPane .vault-input` left-align rule skipped (base `.vault-input` is already left); leftover v1 `.sidebar-tray:not(.hidden)` stagger selectors left dead but harmless.

## 11. Originals (delete-after-import v1, uncommitted)

- Settings `Originals` card (`#originalsPills`, Keep default): after each import batch the app re-reads the vault file from disk and trial-decrypts every new record (`verifyRecordsFromDisk`). Any failure stops everything and names the file.
- Confirm plus result are native main-process dialogs with the honest label (permanent, no recycle bin, does not defeat SSD recovery). Main refuses paths resolving to the vault file itself (`main.js`, `vault:confirmDeleteOriginals` plus `vault:deleteOriginals`, bridged in `preload.js`).
- Only files imported this session are ever offered (`state.pendingOriginals`, wiped on `lock()`); source paths come from Electron `file.path`, never touch disk. Mode switch back to Keep clears the list.
- Kind detection is extension-based (`EXT_MIME`); unknown extensions import as `doc` (icon only, never renders). Keep the map current — `jfif`/`pjpeg`/`avif`/`heic` gaps caused exactly that.

## 12. Motion toggle plus screenshot shield

- Settings `Privacy` card (`#shieldPills`, default off): `LS_SHIELD` in `localStorage`, `win.setContentProtection()` via `shield:set` bridge, applied at boot plus live on toggle. Blinds capture tools only — cameras, HDMI, kernel scrapers unaffected, documented in the card note.
- Settings `Motion` card (`#motionPills`, System default): `LS_MOTION` in `localStorage`, `body.reduce-motion` class mirrors the OS media-query kill-list (plus `.v-tabs-ind`, ring fill, decade fill). `reducedMotion()` is the single gate for JS motion (sweep, shake, beat, exits); `applyMotion()` runs at boot.
- Sandbox lesson: the renderer runs with `sandbox: true`, so `File.path` is always empty there. `+ add files` opens a main-process dialog (`vault:pickFiles`) that returns real paths; bytes cross the bridge and import runs with a parallel paths array. Hidden input plus drag-drop stay as fallbacks that import without paths and are never offered for deletion.

## 13. Gallery hydration v2

- `populateGallery` runs a pool of 5 parallel decrypt plus thumb jobs instead of one serial loop; stale runs die via `galleryHydrateSeq`.
- Queue is photos first, videos after with a 6 s cap plus one full-budget idle retry; damaged videos stay dark and never retry.
- Gallery thumbs render at 320 px (`thumbUrl(rec, max)`, grid keeps 480) through the shared memory-only `thumbCache`; non-tile record kinds no longer burn decrypt cycles.
- Batches yield to the event loop so the wall keeps animating; lock, exit, or reopen aborts mid-flight.

## 14. Security fixes batch 1 (uncommitted)

- Save guards: journal, secret, and life saves re-check unlocked plus key after encrypting and abort before touching items, cache, or disk.
- Lock scrub: secrets plus journal lists emptied, viewer title plus date cleared, passphrase plus recovery fields cleared. Smoke asserts all three DOM wipes (`32/32`).
- Links plus windows: secret URLs render only for `http(s)`; main denies popups and opens web links in the OS browser.
- Delete grants single-use: confirm stores the exact normalized list, delete honors only its intersection then burns it; vault file refused by resolve.
- Latency batch (uncommitted): id-to-record `Map` for grid hydration (O(1) per cell), 150 ms debounce on vault plus journal search, 6-wide pool for name decrypts. Shipped direct, no toggle — same pixels, suite-guarded.
- Progress pill (`#galleryProgress`, top-center of the stage): `decrypting N of M` plus fill, `videos…` phase label, hides on complete plus exit plus lock. Counts come from a pending-set so damaged files cannot stall it at 99%. `populateGallery` is exported for the harness.

## 15. Security fixes batch 2 (uncommitted)

- Rotation stages on a renderer-side manifest copy; live swaps only on confirm; lock drops the staged copy. Staging lives in the renderer (not the crypto module) because the suite pins `rotateSeed` in-place semantics.
- Replacements encrypt first and swap after (journal, secret, life); a crash mid-save keeps the old record, never a hole.
- Tamper checks full payload bytes for every sampled record plus names; test with `photo` but no `photoLen` field still trips.
- Composer reveal is press-and-hold (the follow-up click is swallowed); keyboard toggling preserved.
- Smoke proves the lock DOM scrub (`32/32`); suites `41/41`.

## 16. Astra playbook (GPT-6 Astra, repo-linked)

- One prompt, one branch (`astra/*`), one PR, never `master`. Findings rounds stay code-free.
- Every prompt opens with: read this handoff first, then only files it names. Never touch `vault-crypto.mjs` or `container.mjs`.
- Every prompt closes with: suites green, both themes, reduced-motion intact, no new deps, no network.
- Good jobs: scoped reviews, test coverage, UI copy, single-area polish. Bad jobs: crypto, container format, multi-area rewrites.
- Verify here before merge: parse, HTML balance, CSS braces, `npm test`, smoke suite, plus manual feel. Log each round in §10 or later.
- Iterate in loops: review artifact, keep list plus kill list back, one variable per round, stop when a round changes nothing worth keeping.
- Repo agent guide lives at `pcvault/AGENTS.md` (commands, hard rules, UI vocabulary). Point every new agent at both files.

## 17. V2 save-order fix (2026-11-01, updatingtoV2)

- `src/save-writer.mjs` serializes encrypted snapshot writes. `saveVault()` captures the destination and bytes at request time; later writes cannot overtake earlier ones. Lock remains immediate and does not cancel encrypted writes already queued.
- Write failures show an unsaved-changes warning and reject the requesting caller. The queue recovers so the next save can persist the current state. No automatic retry, close-time flush, snapshot coalescing, or mutation rollback is implemented in this scoped patch.
- Snapshot-per-request deliberately preserves existing caller completion semantics; reducing full-vault snapshot memory use is deferred rather than combining different vault destinations or silently discarding saves.
- Verification: original 41 tests plus 4 save-writer regressions pass (45 total); JS syntax and `git diff --check` pass. `bootcheck.mjs` and `smoke.mjs` are absent from the documented session-temp location; no live UI smoke claimed.
- Added files: `src/save-writer.mjs`, `test/save-writer.test.mjs`; test command extended in `package.json`. Crypto/container untouched. Existing local handoff and agent-guide changes preserved. Remaining review fixes are not implemented yet.

## 18. V2 lock-session invalidation (2026-11-01, updatingtoV2)

- `state.sessionId` increments on lock; loading another vault locks the previous session first. Pending viewer, PDF loading, name indexing, secret/journal/life decrypts, grid rendering, imports and record saves discard results from earlier sessions, including after an immediate unlock. Viewer close invalidates pending work before its exit animation completes.
- Unlock completion checks its original session before displaying content. Lock also clears recovery words, on-this-day text, and life-stat labels. Gallery run invalidation now happens on lock.
- Thumbnail generation rejects stale results before creating decrypted URLs; video thumbnail source URLs are released in `finally` on success or failure. General viewer URL lifecycle improvements remain deferred.
- Added `test/renderer-session.test.mjs`: executes the renderer with boot/import wiring replaced and mocked DOM/crypto delays. Eight regressions cover late text viewing, immediate unlock, viewer close, normal viewing, stale journal/secret/life/name caches, and stale thumbnail publication.
- Verification: `npm test` passes all 53 tests (original 41 + 4 save-writer + 8 session checks); renderer/test syntax and diff whitespace checks pass. No live Electron, PDF/video rendering, theme, or motion smoke test claimed; external boot/smoke scripts remain unavailable. Crypto/container unchanged. No commit or push.

## 19. V2 remaining review fixes (2026-11-01, updatingtoV2)

- File navigation, viewer counts, open/export/delete guards use file-only records; journal/secret/life records stay out. Imports add known filenames directly to the name cache, and name indexing excludes internal records.
- Full-size viewer media URLs are revoked on navigation and viewer close. Video-thumbnail source cleanup from §18 remains in place. Export aborts if the view/session changes before the save-dialog result returns.
- Clipboard expiry moved to Electron main (`clip:copySecret`, `clip:clearSecret`, preload bridge). A digest identifies copied text; expiry at 30 seconds, lock, and normal quit clear only matching clipboard text. Different newer text is preserved. OS clipboard errors are best-effort; force-killing the app cannot run quit cleanup, and clipboard history is not erased.
- One `saveSettings()` merges existing settings and writes vault path plus background together. Removed duplicate background load. No crypto/container edits, dependencies, network calls, theme/CSS changes, commits, or pushes.
- Added four renderer regressions and four main-process tests (mock Electron, clipboard, filesystem). `npm test`: 61 passing total. JS syntax checks pass; no live Electron/OS clipboard or visual smoke claimed. Existing local handoff and AGENTS changes preserved.

## 20. Large-vault unlock memory reduction (2026-11-02)

- User reports freeze after password entry. Earlier process snapshot showed an unresponsive window at ~3 GB working set. Read-only metadata inspection found a 1.77 GB vault, 431 records, including 25 videos totaling ~1.64 GB. No content decrypted during investigation. Exact real-password freeze has not been reproduced under instrumentation.
- Regression first failed: ordinary `enterWithDek()` serialized all file payloads to persist the tiny tamper cursor. New Electron `writeManifestAtomic` IPC streams a temporary copy with a replaced JSON manifest, preserving raw payload bytes and atomic rename. New `vault-header.js` is explicitly packaged. Same renderer write queue orders header and full writes; older bridges retain full-save fallback. Integrity sampling and crypto/container modules remain unchanged.
- Unlock now combines preference adoption and cursor persistence into one write; legacy life-record migration still uses a full save. This reduces memory/IPC copies, not total disk I/O: a streamed copy of the complete vault still occurs. Initial loading, full data saves, and large-record integrity sampling remain memory-heavy.
- `src/thumbnail-queue.mjs` bounds grid/gallery thumbnail work to two concurrent jobs; queued stale-session jobs are discarded. Added actual queue tests plus renderer unlock regression and disk-backed header/payload preservation tests.
- Verification: 67 tests pass; syntax and whitespace checks pass. 256 MiB synthetic streaming check: ~1005 ms, ~38 MiB peak RSS increase. Synthetic file deleted; real vault untouched by tests. User must fully quit/reopen before testing unlock; an existing Electron instance was observed and was not force-closed. No live unlock success claimed, no commit/push.

## 21. Current delivery status (2026-11-02)

- Owner explicitly authorized the GitHub push. `updatingtoV2` tracks `origin/updatingtoV2` at `1006b7a` in `FYI88/my-vault`. Commits: `9464633` (fixes/performance/regression tests), `1006b7a` (both READMEs). Default `master` was not merged or renamed. No PR created. No GitHub Actions runs were present for this branch when checked.
- Delivered: ordered saves; stale-session guards; file-only navigation/count/export/delete; immediate imported-name search; viewer/video-thumbnail URL cleanup; two-job thumbnail budget; Electron clipboard expiry/lock/normal-quit cleanup; shared settings writer; Electron streamed manifest persistence on unlock.
- Latest verification: 67 automated tests pass. Main/renderer tests mock Electron/DOM and do not demonstrate live desktop correctness. Real-vault unlock after the memory changes remains unverified. Streamed manifest persistence still copies the whole vault on disk; initial load and normal content saves still buffer large amounts of data. Password derivation and integrity checks were not weakened.
- Root `README.md` and `pcvault/README.md` now describe V2 as in testing, document shell differences and large-vault limits, and report the current test count. Tauri lacks the new clipboard handlers and uses full-save fallback.
- `pcvault/AGENTS.md` is pre-existing untracked local work. This handoff contains pre-existing owner changes plus session notes; neither was included in the push. Preserve both. The current instruction is to review the next plan and update this handoff, not implement or push another feature yet.

## 22. Reviewed next-work plan — clean unlock stages first

### Owner preference and scope

Owner likes step-by-step unlock feedback ("checking password…", then each real stage), provided it is clean and fits the existing design. Implement this first in a follow-up task; the other easy wins follow afterward. This section records the reviewed plan only.

### First slice: understated unlock status

- Use one reserved-height status line inside the existing locked-screen form area, shared with recovery-word unlock. Keep the current layout, wordmark, and button style. Reuse bundled JetBrains Mono microcopy, theme text tokens, and existing spacing. A small CSS-only activity mark is optional; no modal, large checklist, new font, fake percentage, or artificial minimum delay.
- Real stages, driven by actual operation boundaries: `checking password…` (or `checking recovery words…`) → `checking vault integrity…` → `saving vault state…` → `opening your vault…`. Integrity is sampled, so never label it "all files verified". Show migration/preparation copy only if that work actually runs. Do not use a timer to advance stages.
- Relevant files: `src/index.html` (`screen-locked`, both auth forms), `src/styles.css` (existing form/microcopy/busy/theme/reduced-motion patterns), `src/renderer.js` (`handleUnlock`, `handleSeedRecovery`, `enterWithDek`, `show`, `renderGrid`). Grep current symbols; anchors above predate V2.
- Preserve `authBusy`, duplicate-submit prevention, session invalidation, cryptographic parameters, and save ordering. Use the originating session/request identity for status changes, including `finally`, so old requests cannot clear a new request's status. Publish each stage before its work starts; yield for a paint where synchronous work would otherwise hide it. No password, recovery words, filenames, or decrypted text in status/logging.
- Errors replace the active stage with the existing specific error message; stop the busy state, restore usable controls, and allow retry. Integrity failure stays locked. Handle failed persistence explicitly: never show a successful unlock/saved state after a rejected required save. Lock, vault switch, and canceled recovery reset status and invalidate pending updates.
- Accessibility: persistent `role="status"`, `aria-live="polite"`, `aria-atomic="true"`; mark the active form busy; keep errors separate. Use text as the primary signal. Both cream/mono and OS/manual reduced motion must work with no layout jump, inline styles, inline handlers, new dependency, or network call.
- Completion semantics: `renderGrid()` is asynchronous today and is not awaited. Decide its completion boundary explicitly: show the unlocked shell promptly, clear the auth status on the actual screen handoff, and let the existing thumbnail/gallery loading feedback handle media. Do not keep authentication busy waiting for every video preview or claim the grid is finished before it is.
- Verify: real function-flow regressions for ordered stages, password/seed failure, integrity rejection, write failure, successful retry, lock/switch mid-operation, and no stale status updates. Run `npm test` plus syntax checks. Live-check both auth methods, themes, reduced motion, and narrow windows; report untested cases honestly. Progress improves feedback; it does not prove the large-vault freeze is fixed.

### Follow-up order and corrections to the easy-win list

1. **Import preflight (small, substantive):** main checks file size before reading bytes, then imports one file at a time. The current dialog path buffers the whole selection before the renderer's size guard. Re-check the actual opened file/byte count to handle changes after selection; keep drag/drop behavior and originals-verification guarantees.
2. **Persistent save status:** one compact `saving… / saved / couldn't save` indicator tied to the real queue. A completed older save must not say "saved" while a newer one remains pending; retain failures until recovery. Retry uses current encrypted state and the correct destination. Close-time flushing is a separate change, not an implied guarantee.
3. **On-demand video previews (needs UX care):** keep a film placeholder and an explicit preview affordance; opening the video still works immediately. Loading previews only when visible is already partly implemented through IntersectionObserver, so that alone is not a new fix. Apply the policy consistently in grid and gallery, deduplicate concurrent requests, and keep the shared two-job limit. Do not silently make gallery videos disappear.
4. **GitHub test automation:** add a minimal Windows workflow for push/PR, `npm ci`, syntax checks, and `npm test`; prefer installing dependencies without Electron binary download when only Node tests run. Treat live app smoke and release builds as separate jobs/tasks. Current source: `package.json`; proposed file: `.github/workflows/test.yml`.

- Bigger, deferred work: streaming ordinary saves, lazy record loading, and changing container parsing. These are not "easy wins" and require a separate compatibility/data-safety plan; crypto/container approval rules remain in effect.

## 23. Unlock status implemented (2026-11-02, local/uncommitted)

- First slice of §22 implemented in `src/index.html`, `src/styles.css`, and `src/renderer.js`: one reserved-height, static JetBrains Mono status line below the auth controls using existing theme text color. No spinner, fake percentage, artificial dwell time, new dependency, inline style, or crypto/container edit.
- Password/recovery handlers report their real initial stage, then `enterWithDek` reports integrity check, required state save, and opening. Two animation frames allow status to paint before the next operation. Auth ends at the awaited unlocked-screen handoff, not completion of every media thumbnail.
- Request identity plus session id prevent an old completion/finally from altering newer status/controls. Lock and active recovery cancellation reset the request. Auth forms expose `aria-busy`; shared status uses polite atomic announcements; existing error regions now have alert roles.
- Required-save failures leave the vault locked, show disk/file-access retry guidance, and never report opening. Recovery form remains visible until success so its errors stay visible. DEK/unlocked state is published only after required persistence succeeds.
- Verification: 74 automated tests pass (seven new auth-flow tests: password/recovery stages and failures, tamper rejection, write-failure/retry, stale-request completion). Renderer syntax passes. Live appearance, actual password/recovery unlock, theme/reduced-motion/narrow-window checks remain pending; no live freeze-resolution claim.
- Other §22 follow-ups (import preflight, persistent save indicator, on-demand video previews, GitHub workflow) are not implemented. GitHub remains at `1006b7a`; no new commit or push for this slice.

## 24. Large-vault performance roadmap (reviewed 2026-11-02, plan only)

Goal: the password screen, typing, and unlock stay responsive for multi-GB vaults. This roadmap supersedes the §22 follow-up order where they conflict. No product code changed for this section.

### Evidence

- Owner's vault: 1,774,782,375 bytes, 431 records, 25 videos totaling ~1.64 GB, largest record ~276 MB (metadata only; nothing decrypted). Owner reports lag before typing the password, then a freeze after submitting it. Earlier frozen renderer measured ~3.1 GB working set.
- **Hard ceiling, verified:** Electron's Node 24.18.1 `fs.promises.readFile` rejects files over 2 GiB (`ERR_FS_FILE_TOO_LARGE`, tested on a temporary 2 GiB file, then deleted). Headroom is ~355 MiB, about one more large video. A failed silent boot load calls `forgetPath()`, and saves can still produce an over-limit file. Files remain on disk, but the app cannot reopen them.
- Opening (code inspection): main reads the whole file, then `new Uint8Array(buf)` copies it; IPC transfers it; `parseVault` copies every payload with `slice`. Synthetic test: the parser added 128 MiB for a 64 MiB payload. Together, those transient copies plausibly explain the pre-password lag. The combined Electron path has not been measured.
- Every content save serializes the whole vault in the renderer, sends it over IPC, and copies it again in main via `Buffer.from(bytes)`. Every unlock now streams a full ~1.77 GB rewrite to disk for the tamper cursor (§20): memory-light, but heavy disk I/O. The tamper sample may decrypt up to three large videos. Originals verification re-reads the entire vault.
- Tauri bridge base64-encodes whole files; by inspection this exceeds JavaScript string limits for this vault. Not run.

### Review of the previous four-step plan

- Measurement must come first, not third.
- Parser `subarray` removes one renderer copy but leaves the main-process copies and the 2 GiB ceiling. It becomes throwaway work if index loading follows.
- A worker targets CPU time, while the evidence points at memory and copies. With index loading, parsing becomes small. Drop the worker unless measurements still show long UI stalls.
- It missed the 2 GiB ceiling, the main-side copies, the unlock-time full rewrite, and the full re-read during originals verification.

### Phase 0 — Safety and baseline (small; do first)

1. **Size guard plus import preflight:** main checks the selected files' sizes before reading them. Refuse imports that would push the vault past a safety margin below 2 GiB (proposed 1.9 GiB), with a clear message; warn when the vault gets close. Never forget the vault path on a too-large read; show a specific message instead. Add regression tests.
2. **Benchmark harness:** a synthetic encrypted vault (~1.5 GB, test password, random content) in an isolated profile, so the real vault and settings are never touched. Record time to the password screen, peak memory per process, UI long tasks while typing, unlock time, and vault bytes written per unlock.
3. **CI:** a Windows workflow running `npm ci` (skipping the Electron binary download) plus `npm test`, to protect the riskier phases.

Exit: guard tested; baseline numbers recorded here.

### Phase 1 — Quick wins (small; no format change)

1. Main returns the read Buffer directly and wraps incoming bytes in `writeFileAtomic` and `writeFile` without copying.
2. **Unlock writes nothing:** keep the tamper cursor in local per-vault settings, falling back to the manifest value (owner decision). This retires the unlock-time full rewrite and the "saving vault state…" stage.
3. Optional: parser `subarray`, only if Phase 2 is postponed. Needs container approval and documented shared-buffer ownership.

Exit: the baseline rerun shows fewer full-size copies at open and zero vault bytes written per unlock.

### Phase 2 — Index-only loading (largest step; on-disk format unchanged; needs approval as format-level code)

1. Main streams an index (record metadata, offsets, lengths) with the same validation as `parseVault`: `MAX_RECORDS`, truncation, invalid lengths. It records file identity (size plus modification time).
2. `vault:readRecord(id)` returns one indexed ciphertext and refuses if the file changed since the index was built.
3. Renderer records carry no payload by default. A shared loader fetches payloads for the viewer, thumbnails, export, and the tamper sample. Small journal/secret/life records are prefetched after unlock. Session guards are preserved.
4. **Streamed save plan:** the renderer sends the manifest plus ordered records (keep an existing byte range, or new ciphertext). Main copies kept ranges from the old file into a temp file, appends new data, renames, and returns a fresh index. Cross-test byte-for-byte against `serializeVault`. This removes the 2 GiB vault ceiling; the per-file import guard remains.
5. Originals verification reads only the new records. Bridges without these handlers (Tauri) keep full loading plus the size guard.

Exit: password-screen memory no longer grows with vault size (target: renderer well under 500 MB for this vault). Save memory is bounded by the largest new item. Backups and older app versions still open files written by the new path.

### Phase 3 — Smooth after unlock (small/medium)

- On-demand video previews in grid and gallery, deduplicated, on the shared queue.
- Persistent save status: whole-file disk rewrites still take seconds.
- One-file-at-a-time imports.
- Measure the tamper-sample cost; if large videos dominate, the owner decides on byte-budget sampling (crypto-module approval).

### Phase 4 — Only if measurements require

Append-friendly container v2, so saves stop rewriting the whole file (format change, migration, phone-vault compatibility); worker parsing; Tauri parity with streamed commands.

### Owner decisions pending

1. Block imports near the 2 GiB limit (Phase 0.1)?
2. Keep the tamper cursor per machine (Phase 1.2)?
3. Approve the Phase 2 format-level reader/writer (no on-disk format change)?

## 25. Phase 0 import safety guard (local/uncommitted)

- Owner said "go" to start Phase 0 with the size guard. Added `src/vault-limits.mjs`: allocation-light serialized-size counting, conservative import preflight, 1.9 GiB import ceiling and 1.7 GiB warning threshold.
- Electron `importFileSize` authorizes only dialog-picked paths and stats before bytes are read. Renderer checks projected selection size before read, returned byte count afterward, and exact encrypted-record size before adding a record. Drag/drop checks capacity before reading/encrypting. Refused records are never offered for originals deletion.
- Main rejects reads above the existing 2 GiB API ceiling before allocating. Too-large vault-load failures retain the remembered path and show specific guidance. These guards do not make large vault loading faster and do not constitute a global hard limit on every non-import mutation/save. Concurrent import snapshots and file growth between stat/read remain follow-up hardening; the existing readFile API still buffers a selected file after stat.
- Older bridges without size preflight refuse dialog imports safely rather than buffering without a check. Tauri drag/drop retains renderer checks. Existing selection buffering is unchanged; one-file-at-a-time import is not implemented.
- Added six regression tests: exact serialized-size counting, capacity boundaries, main read refusal before allocation, import size-path authorization, preserving remembered paths, and drag/drop refusal before bytes are read. `npm test`: 80 total passing. Container/crypto unchanged. No real vault modified by tests. No commit/push.
- Phase 0 baseline Electron harness and CI remain pending. Phase 1 local tamper-cursor storage and Phase 2 index loading are not approved by this narrow size-guard instruction and remain unimplemented.

## 26. Isolated Electron measurements and narrow fixes (local/uncommitted)

- Added manual harness: `node test/perf-large-vault.mjs 256` (32–1800 MiB accepted). Generates actual encrypted synthetic 32 MiB document records with a test-only password, launches `test/perf-electron.cjs` in a marker-checked temporary userData profile, samples Electron process RSS and renderer heartbeat/long tasks, submits synthetic credentials, and deletes generated vault/profile afterward. No real vault/password/settings used. Not part of `npm test`.
- Baseline valid 256 MiB run: password screen ready 2967 ms, unlock 3181 ms; main peak 674844 KiB (~659 MiB), renderer peak 1390776 KiB (~1358 MiB); longest sampled heartbeat gap ~1297 ms, longest observed task 215 ms. This reproduces a UI pause at smaller scale, not the owner's exact crash. No 1.5 GiB run attempted yet because renderer memory already exceeded 1 GiB at 256 MiB.
- Early harness runs falsely submitted before a manifest was loaded: the locked screen is shown by `tryLoad`'s initial `lock()` while read/parse is still pending. This also exposes an actual user-facing race. Added loading status/disabled unlock and guards on password/recovery submission until manifest loading completes. Harness now requires both locked screen and loaded manifest.
- Removed main-side `new Uint8Array(buf)` read copy; export/full-write paths wrap existing byte views with offset/length rather than copying. No container/crypto edit. No cursor-storage or format change.
- One after-run at 256 MiB: password screen 2378 ms, unlock 3467 ms; main peak 358048 KiB (~350 MiB), renderer peak 1314192 KiB (~1283 MiB); heartbeat gap ~1113 ms. Main peak decreased ~47%; renderer remains large and unlock is not faster in this run. Single-run results are directional, not statistical proof or real-vault success.
- `npm test`: 83 passing; syntax and whitespace checks pass. Three added regressions cover no-copy read, byte-view export, and ignoring auth while loading. Big remaining bottleneck is renderer/IPC whole-file buffering. Next: approve/index-only loading, or explicit container approval for a temporary zero-copy parser improvement. No claim the lag is solved. Nothing committed/pushed.

## 27. Large-vault freeze reproduction and indexed I/O fix (local/uncommitted)

### Scope and evidence

- Owner requested "test and fix it" after reports of actual closure and Windows "ne répond pas". Windows Application events previously confirmed AppHangB1/Application Hang (Nov 1) and AppHangTransient (Nov 2), not a proven out-of-memory crash exception.
- The isolated 1700 MiB baseline **failed before ready to unlock**: renderer ~2731 MiB, main ~1795 MiB at 8.37 s. Harness stopped at its renderer-memory limit and removed only its generated vault/profile. External 120 s/4 GiB process-tree watchdog added; no real vault, passphrase, or settings were used.
- Goal: eliminate whole-vault loading into the UI, keep existing CVLT v1 format and cryptographic checks, and verify save/reopen instead of optimizing only startup. No edits to `src/container.mjs` or `src/vault-crypto.mjs`; their approval rules remain intact.

### Implemented

- New `vault-store.js` indexes bounded JSON metadata and skips ciphertext at open, returning only metadata plus a random file-session token. `openIndexed`/`readRecordChunk`/`saveIndexed` handlers and preload bridge enforce the currently selected vault. A chunk is at most 4 MiB with its own backing buffer. Index rejects invalid lengths, duplicates, truncation, excessive metadata/record counts. File identity (dev/inode/size/nanosecond mtime/ctime) checked before/after reads and before atomic save commit; external changes require reopening.
- Streamed saves keep unchanged ciphertext on disk, writing it through one reused 4 MiB buffer into an exclusive temp file. New records carry only their new ciphertext. Flush/close/rename, refresh main-side offsets, release exactly the committed in-memory payloads. Shared queues preserve save order and stable record ids across offset changes. Failure cleanup and original-file preservation tested. Packaged file list includes `vault-store.js`.
- `src/record-access.mjs` supplies bounded on-demand reads for viewer, thumbnails, export, journal, secrets, life data, and originals verification. Verification of originals reads committed disk bytes, not unsaved memory. Size-count guard counts lazy `photoLen`. Older bridges retain the legacy whole-file path; 1.9 GiB import guard remains deliberately in place.
- Indexed integrity sampling selects the same sorted ids, count (up to 3), and next cursor as `tamperSample`, and calls the existing full-payload/name checker one record at a time. New `integrity-client.mjs`/`integrity-worker.mjs` move each sampled record into a short-lived worker with the non-extractable CryptoKey cloned, not exported. Encrypted chunks transferred, worker terminated after each record or on lock/failure/timeout. CSP adds only `worker-src 'self'`; no blob workers, eval, network, dependencies, skipped checks, or changed KDF costs.
- Actual test exposed an additional indefinite wait: `authStage` awaited two rAF callbacks, which Windows may suspend for covered/minimized windows. Regression first timed out; now paint opportunity has a 100 ms fallback and clears timers/frames. Lock/load cancellation releases busy controls and rejects stale indexes.
- Automatic previews of videos over 32 MiB are skipped to prevent a new post-unlock full-video decrypt burst. Grid keeps clickable film/play placeholders; gallery uses local `src/video-placeholder.svg`. Full viewer playback remains available, small video/photo previews still run. Shared two-job preview budget remains.

### Verification so far

- `npm test`: **111 passing** (original 41 + 70 node:test checks). Added real disk-backed index/save compatibility, >2 GiB metadata read, zero payload bytes on open, authorization/session, exact chunk ownership, queue/failure/rename/cleanup, original sampler equivalence, cancellation, staged-auth and loading regressions. Syntax and diff whitespace checks pass. Count is current here; AGENTS.md's original 41 count is historical and the owner's untracked file remains preserved.
- `node test/perf-large-vault.mjs 1700`: index-only version completed; ordinary 32 MiB records used ~270–350 MiB renderer peak instead of multi-GB whole-file copies. No whole-file `readFile` call on indexed path.
- Harder case `1700 --record-mib=264`: before worker, ~59 s unlock and ~1507 MiB peak; after worker, repeated successful runs ~19.5–22.4 s unlock and ~1352–1476 MiB peak (workers share renderer-process RSS). Latest recorded run: ready 712 ms, password-screen renderer ~80 MiB/main ~95 MiB, unlock 20.07 s; visible heartbeat gap ~105 ms, max long task 62 ms. These are synthetic single-run ranges, not real-vault guarantees.
- `64 --smoke`: real Electron app passes lazy photo/video/document decoding, importing text, readback, journal/secret saves, full lock wipe, index reopen and persisted text/journal/secret reload. This uses generated media (ffmpeg needed only for optional media smoke) and real bridge/worker/CSP, not mock DOM.
- `32 --tamper`: flipped one synthetic payload byte; real worker rejects it, stays locked, and writes zero bytes. Crypto checks are retained.
- Final `1700 --record-mib=264 --video-records`: **passed**. Password screen ready 559 ms (~72 MiB renderer/~94 MiB main at that point), unlock 18.43 s; peak renderer including integrity workers ~1418 MiB, main ~162 MiB. Seven clickable placeholders, no automatic full-video loads, no retained record ciphertext; followed for 10 s after unlock. Largest visible heartbeat gap ~97 ms; longest task 53 ms. Generated vault/profile removed, real vault untouched.

### Limits / next verification

- Opening now scales with metadata, not vault payload. Big sampled records still temporarily consume memory in a worker; full playback/export still decrypt one whole record. Save and tamper-cursor persistence still rewrite the entire vault on disk; moving the cursor outside the vault has NOT been approved or implemented. Temp disk space remains necessary.
- Indexed path can read metadata above 2 GiB; legacy Node whole-file and Tauri base64 paths cannot. Keep the conservative import ceiling until a separate compatibility decision. Small metadata safety caps can reject unusually huge metadata. External file-change refusal is intentional; no silent overwrites.
- No real-vault unlock tested, no original modified, no migration, no new commit/push. Default branch and GitHub remain unchanged. Next user check should use a backup COPY first, not the original. CI, close-time save flushing, metadata identity locking across separate app processes, and broader performance refactors remain separate work.

## 28. Clipboard expiry investigation (2026-11-03, local/uncommitted)

- Owner confirmed the updated app works, but a secret copied using the row button remained available via BOTH Ctrl+V and Win+V after ten minutes. Never requested/read/logged their secret.
- Actual Electron 32-second test through `vaultAPI.copySecret` used harmless synthetic text: copy correct, current clipboard empty at 32004 ms, formats empty. Thus normal expiry passed in isolation; owner's exact persistent-paste failure not reproduced.
- Failing deterministic regression proved an actual weakness: a transient OS clipboard read/clear error caused cleanup to discard its digest permanently. Main now retries once/second up to 60 times, verifies clear took effect, preserves the digest for later lock/quit attempts, and never clears different later clipboard text. Two new regressions pass; 113 total tests pass, syntax/whitespace checks pass.
- Win+V is a separate security limitation. Experimentally Electron `writeBuffer` for Windows history-exclusion flags REPLACED text instead of adding a safe flag, so this approach was rejected. No unsupported native flags, external dependencies, or global history deletion shipped. Updated copy toast explicitly says Windows history may retain the copied value. Existing history entries cannot be selectively purged through the implemented bridge; user should remove sensitive entries from Win+V and consider disabling clipboard history/cloud sync.
- `test/clipboard-electron.cjs` is a manual real-OS clipboard test (32s, synthetic text, isolated profile); it REPLACES current clipboard contents and must only run with informed user consent. Normal Ctrl+C is not managed by row-button expiry. Updated cleanup live retest passed at 32041 ms: current clipboard empty, synthetic value absent, formats empty. This does not prove history deletion or reproduce the owner's original contention. Changes require full app restart; no commit/push.

## 29. Easy-wins delivery (2026-12-01, chore/easy-wins)

- GitHub issue #1: wrong-passphrase copy is now `Incorrect passphrase. Please try again.`, and the renderer regression asserts the exact string. No auth, crypto, KDF, retry, or logging changes.
- Added Windows CI (`.github/workflows/test.yml`): pushes to `master`/`updatingtoV2`, pull requests, and manual dispatch; Node 24, `npm ci` without the Electron binary, `node --check`, then `npm test`. Both READMEs carry the workflow badge.
- Docs refresh: both READMEs and `AGENTS.md` report 113 passing tests (41 legacy + 72 `node:test`) and describe index-only opening, streamed saves, the 1.9 GiB import guard, the 32 MiB automatic-preview cutoff, and Tauri limits. `UML-MODEL.md` and `diagrams/` are now tracked.
- The §23–§28 "local/uncommitted" labels are historical: that work shipped in `9464633` and `7c62104`. `updatingtoV2` was level with `origin/updatingtoV2` at `7c62104` before this branch.
- Verification: `npm test` 113 passing; the renderer regression drives the real async flow with mocked DOM/Electron. No real-vault unlock, live theme, live reduced-motion, or live clipboard-history check claimed. Crypto/container modules untouched.

## 30. ASCII landscapes and file browsing (astra/ascii-vault)

- Added three local ASCII landscapes for authentication, plus prints in the empty state, document fallback and shortcuts dialog. Saved background choices take precedence. The artwork redraws on resize or selection.
- Search, file type and sort order apply to the grid, gallery and viewer. Lock clears these controls. Choose manual order to drag files. Added keyboard activation for tiles and a sidebar shortcuts button.
- Verified 113 tests, JS syntax, a separate renderer harness check for filtering and sorting, Electron previews in both themes with reduced motion, the generated 64 MiB smoke suite and a 256 MiB benchmark. Tauri remains unverified.

## 31. Vault UX polish and offline tools (astra/ascii-vault, 2026-12-23)

- Added a command palette (`Ctrl+P` / `#paletteBtn`) that filters vault files and actions (tabs, add files, gallery, search, today's journal, settings, theme, shortcuts, lock) with keyboard navigation. Added a full-window ASCII drop overlay while dragging files over the window.
- Journal composer shows a rotating writing-prompt line with a shuffle button. Secrets page gained an on-device generator (WebCrypto rejection sampling + Fisher-Yates, length 8–64, uppercase/digits/symbols toggles, live entropy estimate) that fills the secret field and never persists until saved.
- Added ASCII prints to the journal and secrets empty states and refreshed prints on theme change. Fixed viewer stacking above the HUD, gallery teardown on tab switch/lock, `.has-query` clear buttons for journal/secrets search, global `[hidden]` rule, `#vaultPathLine` reveal button, mono-theme color leaks, `aria-pressed` on pills, input labels, null-bridge guards and busy states, and removed dead `.grid-hover-names` CSS.
- Every new surface follows strict CSP (no inline styles/handlers, no new deps), Lucide-style inline SVG only, both themes, and OS + manual reduced motion. `vault-crypto.mjs` and `container.mjs` untouched.
- Verified: `node --check` on `renderer.js` and `ascii.mjs`; `npm test` 113 passing (18 crypto + 9 container + 14 journal + 72 `node:test`); ID reference check (no missing/duplicate IDs); no inline style/handler matches; `git diff --check` clean. Playwright/headless Chrome preview against the dev server with a mocked `window.vaultAPI` covered welcome, empty, palette, journal, secrets, generated secret, drop overlay and help in mono and cream themes with zero console errors/warnings (screenshots in temp, not committed). Not pushed.

## 32. Animated ASCII scenery (astra/ascii-vault)

- Added Summit, Constellation and Orbit. The welcome and lock screens cycle scenes with the same saved preference as the Settings picker. Canvas artwork in the shortcuts overlay, document fallback and vault empty state also animates.
- A shared frame loop pauses when the document is hidden or reduced motion applies. Hidden canvases leave the loop. Switching to custom media destroys the previous canvas controller.
- Verified 113 tests and checked scene motion, persistence, reduced motion, settings selection and the original particles option in an isolated Electron window. Built the portable Windows executable under `pcvault/dist/animated-showcase`.

## 33. In-place saves and larger vaults (2026-12-31, local/uncommitted)

- `vault-store.js` saves vaults over 1 MiB in place: new records are appended, and a removed record's space is overwritten by padding the next record's JSON with spaces. CVLT v1, `container.mjs` and `vault-crypto.mjs` are unchanged; the existing parser reads the result.
- New `vault-journal.js` (packaged) flushes the old bytes to `<vault>-journal` first. An interrupted save is undone at the next open. Payload anchors stop a leftover journal from being applied to a replaced vault.
- Full atomic rewrites remain for reorders, holes over 4 MiB, slack over 16 MiB or 1/8 of the file, and replaced tails over 8 MiB.
- Backups run through the store queue. Electron now allows a single running instance.
- Indexed sessions import up to 20 GiB (was 1.9). Dialog imports read one file at a time and save every 256 MiB.
- Measured on synthetic 1700 MiB vaults: small saves 12-15 s before, 13-20 ms after. Electron unlock at 1024 MiB: 6.8 s before, 2.1 s after (single runs). `64 --smoke` and `32 --tamper` pass. 139 tests pass, including a simulated crash at every disk operation.
- Not verified: Tauri (no Rust toolchain here; it still rewrites the whole file and does not know about the journal), real vaults, real power loss, and vaults above 5 GiB.

## 34. ASCII films and save-on-close (2026-12-31, optimising)

- The ASCII scenes are now GLSL films (`ascii-scenes.mjs`) drawn by one shared offscreen WebGL2 renderer (`ascii-gpu.mjs`): scene at 2x3 samples per cell, best-fitting glyph out of 95, then ink. `ascii.mjs` keeps the mounting API and frame loop. Saved scene ids still work; Tide and Metropolis are new, and `constellation` is labelled Galaxy.
- Runs at 30 fps. Reduced motion paints one still and stops. Shaders compile in the background. Slow graphics hardware gets larger characters. Without WebGL2 the background stays plain.
- Electron finishes a running save before its window closes. Tests now kill a real process mid-save (issue #28).
- Checked in Electron on one machine, both themes. Not checked: Tauri, other GPUs, and the landing demo bundles, which were not rebuilt.

## 35. Monochrome landing page (2026-12-31, optimising)

- `landing/` is rebuilt on the app's mono theme: JetBrains Mono, ink, paper and greys. The scenes and the live encryption panel import `ascii.mjs` and `vault-crypto.mjs` from the app, so run `npm run build` in `landing/` after changing either.
- The colour photo wall, its three.js scene and `art.js` are gone; `site.js` went from 5.1 MB to about 30 KB. The gallery is still reachable inside the sample vault.
- App change: the file search field now uses JetBrains Mono in the mono theme, like the other inputs.
- `npm test` in `landing/` checks the sample, the encryption panel, that no element has a coloured style, and overflow from 320 px. The page is not hosted anywhere, and its download link still points to v0.2.1, which predates §33 and §34.

## 36. Phantom v5, Journal and Secrets (2026-12-31, optimising)

- `phantom-gallery.mjs` is now Phantom v5: one instanced WebGL2 draw call, photos keep their proportions, at most 96 on the GPU. `phantom-gallery-v2.mjs` is gone. Saved `phantom-v2` preferences open as `phantom`; without WebGL2 the drift wall is used.
- Journal: autosave (900 ms), year map, search and tags across years, to-dos, same day in other years, files added that day. A year that can't be decrypted is never overwritten. User and idle locks wait up to 2.5 s for unsaved words (`lockSafely`).
- Secrets: list and detail panel, separate editor, offline 2FA codes (`otp.mjs`), weak and reused warnings. A new optional `otp` field lives inside the encrypted secret JSON; older versions drop it if they edit that secret. Damaged records are listed instead of hidden.
- Landing: the same Phantom engine in greyscale above the sample vault, and a fuller sample.
- One review run ended without its last gallery screenshot and without an error. Later runs did not repeat it; cause unknown.
- Not checked: Tauri, other GPUs, real vaults.

## 37. Item viewer (2026-12-31, duo/fix/viewer-overlaps)

- The viewer is now rows: file bar, stage, toolbar. Controls no longer cover the file. Only a fullscreen photo or video lets the bars float and fade.
- `viewer.mjs` holds the photo view (zoom to pointer, bounded drag, rotate), the player (video and audio) and the PDF view (continuous scroll; only pages near the view are drawn). The renderer keeps decryption and cleanup (`clearStage`).
- An armed Delete is disarmed when the file changes; before, it carried over to the next file.
- The screens behind an open viewer are inert. Tab, search and settings shortcuts close it first.
- Checked in Electron at 1280x860 mono and 620x760 cream with reduced motion. Not checked: Tauri, very large videos, real vaults.

## 38. Dark theme (2026-12-31, duo/fix/viewer-overlaps)

- App: Settings has a third theme, dark. It is mono with `html.dark` on top; its rules are the last block in `styles.css`. ASCII scenes use light ink inside any `.dark` element.
- Landing: a light/dark switch in the menu. It follows the system until used, is remembered, and is passed to the sample vault. Page text is no longer selectable; the encryption box still is. The scrollbar is the system's own, slim and in theme colours.
- Not checked: Tauri, browsers other than Chrome.

## 39. Stars and the scroll story (2026-12-31, duo/fix/viewer-overlaps)

- `sky.mjs` draws a sparse 2D star field behind the unlocked vault (at 60% strength) and the landing page. 24 fps, at most 420 stars, one still frame under reduced motion, and it rests while a file or the gallery covers it.
- Landing: `story.js` is a pinned scroll section. Items break into cipher characters, pack into one file, and return as an open vault. Reduced motion or Pause shows three stills. The photo wall moved below the sample vault.
- Measured in headless Chrome with software rendering: 53-60 fps while scrolling the story.
- The sample vault now fills the screen, with its tabs in the window bar. It grows into place on scroll where `animation-timeline` is supported; elsewhere it is simply full size.

## 40. Release 0.3.0 (2026-12-31, duo/update/release-0.3.0)

- Version is 0.3.0 in the app, Tauri and Cargo files. The landing download now points to v0.3.0, so publish that release before hosting the page.
- Run `npm ci` before `npm run dist`: a stale `node_modules` silently packaged Electron 45.7.0 instead of 45.8.2.
- The portable exe was opened twice on a synthetic vault: unlock, photo, import and journal, with a forced kill between runs. Not checked: real vaults, Tauri.

## 41. Licensing and policies, 0.3.1 (2026-12-31, duo/fix/licensing-and-policies)

- `drift-wall.mjs` was a port of React Bits code (MIT with Commons Clause, no redistribution of ports). Removed. `photo-grid.mjs` is new code; saved `drift` settings open it.
- Removed the unused Framer port at `pcvault/phantom-gallery.mjs`. Both files remain in Git history and in releases up to 0.3.0.
- Wormhole and particles are MIT-based and now credited in `THIRD_PARTY_NOTICES.md`. License, notices and policies ship inside the app package.
- Spellcheck is off: Electron can download dictionaries. A complete network log of two short sessions showed no outside hosts.
- Update `PRIVACY.md` whenever storage or network behaviour changes.
