# My Vault — Use-case diagrams

Goal-level UML 2.5 use-case diagrams for the shipped My Vault desktop app. The source model is [`../../UML-MODEL.md`](../../UML-MODEL.md) §4; the diagrams were rendered with the `uml-use-case-diagram` skill's bundled `render_usecase.py`.

For the showcase, use the [compact overview](00-my-vault-overview.svg) ([PNG](00-my-vault-overview.png), [PlantUML](00-my-vault-overview.puml)). It combines the major workflows from the seven detailed diagrams around the Vault Owner. File organization includes searching, filtering, and sorting. Workspace personalization covers themes, gallery layout, and animated ASCII backgrounds.

Regenerate the overview with `python $RENDER 00-my-vault-overview.json --compact -o 00-my-vault-overview.svg --plantuml 00-my-vault-overview.puml`.

## Scope

- **Current shipped behavior** in `pcvault/`: Electron 43 and Tauri v2 shells sharing `src/`.
- **System boundary**: the My Vault desktop application. Actors sit outside it.
- **Goal level**: internal steps such as deriving a KEK, reading the manifest, saving the vault, encrypting a record, validating the container, sampling for tampering, enforcing size limits, authorizing paths, and clearing the clipboard are folded into the goal they support. They are not drawn as separate ellipses.
- **Not a flow chart**: ordering, decisions, and error flows belong in `UML-MODEL.md` §4.5, §13, §14, and §15, not here.
- **Planned features excluded**: albums, notes, trash, and Windows Hello quick unlock from `../../../docs/internal/PLAN.md` are not in these diagrams.

## Diagram index

| # | Diagram | Spec | SVG | PNG | PlantUML | UCs | Actors |
|---|---|---|---|---|---|---|---|
| 01 | Vault lifecycle | [JSON](01-vault-lifecycle.json) | [SVG](01-vault-lifecycle.svg) | [PNG](01-vault-lifecycle.png) | [PUML](01-vault-lifecycle.puml) | 12 | 6 |
| 02 | Import and manage files | [JSON](02-import-manage-files.json) | [SVG](02-import-manage-files.svg) | [PNG](02-import-manage-files.png) | [PUML](02-import-manage-files.puml) | 7 | 4 |
| 03 | View media | [JSON](03-view-media.json) | [SVG](03-view-media.svg) | [PNG](03-view-media.png) | [PUML](03-view-media.puml) | 7 | 4 |
| 04 | Journal and life | [JSON](04-journal-life.json) | [SVG](04-journal-life.svg) | [PNG](04-journal-life.png) | [PUML](04-journal-life.puml) | 11 | 4 |
| 05 | Secrets | [JSON](05-secrets.json) | [SVG](05-secrets.svg) | [PNG](05-secrets.png) | [PUML](05-secrets.puml) | 5 | 3 |
| 06 | Gallery | [JSON](06-gallery.json) | [SVG](06-gallery.svg) | [PNG](06-gallery.png) | [PUML](06-gallery.puml) | 4 | 2 |
| 07 | Appearance and UX | [JSON](07-appearance-ux.json) | [SVG](07-appearance-ux.svg) | [PNG](07-appearance-ux.png) | [PUML](07-appearance-ux.puml) | 6 | 5 |

Coverage: **52 of the 60 catalogued use cases**. The remaining eight are system-only services or mandatory internal steps; they are folded into the flows they protect (see below).

## Actor legend

| Actor | Side | Type | Role in these diagrams |
|---|---|---|---|
| Vault Owner | left | person | The human who creates, unlocks, browses, edits, exports, and configures the vault. |
| Inactivity Timer | right | system | Idle timeout that triggers auto-lock. |
| Desktop Shell | right | system | Electron/Tauri host: reveal in file manager, drag events, window controls, screenshot protection. Represents both shells. |
| File System | right | system | Reads and writes the `.cvault`, imports source files, writes exports, deletes originals, loads a custom background. |
| File Dialog | right | system | Native open/save dialogs that mint trusted paths (`Dialog Service` in §4.3). |
| WebCrypto | right | system | PBKDF2, AES-GCM, key wrapping, BIP-39 seed handling, record encryption and decryption. |
| Display / GPU | right | system | Renders the viewer, gallery, theme, background, and motion. |
| Clipboard | right | system | Receives copied secret values; auto-clear is folded into Copy secret. |

`Integrity Worker` and `PDF.js` from `UML-MODEL.md` §4.3 are internal components, not external actors, so they are not drawn. Their behavior is folded into **Unlock/Recover** and **Render PDF**.

## Reading the relationships

- **Solid line** — association: the actor participates in the goal.
- **Dashed `«extend»`** — optional or conditional behavior. The arrow points from the extension to the base use case.
- **No `«include»` arrows** — the includes in `UML-MODEL.md` §4.4 are internal implementation steps (`Derive KEK`, `Read manifest`, `Save vault`, `Encrypt record`), security services (`UC-55`–`UC-60`), conditional viewer variants, or a cross-diagram hand-off (`UC-48` → `UC-18`). The internal and security ones are folded; the conditional ones are normalized to `«extend»`; the hand-off is described in diagram 06's notes.
- **Conditional viewer variants** — `UML-MODEL.md` §4.4 lists `UC-19`, `UC-20`, `UC-22`, `UC-23`, and `UC-24` as includes with conditions such as “Photo kind” and “PDF MIME”. UML `include` is unconditional, so diagram 03 renders the media-type variants as `«extend»`. Navigation and fullscreen remain sibling goals.
- **Generalization** — the model's abstract Unlock parent and the Electron/Tauri shell specialization are documented in §4.4 and §4.6 but are not drawn. The two unlock paths appear as sibling goals, and **Desktop Shell** stands for both shells.
- **Secondary actors** are shown where they perform a user-visible step. Internal persistence, key destruction, and cache wiping stay inside the boundary.

## Folded system use cases

| UC | Name | Folded into | Reason |
|---|---|---|---|
| `UC-15` | Strip Photo EXIF | Import files via dialog / drag-and-drop | Mandatory preprocessing; no separate user goal. |
| `UC-27` | Verify Imported Records | Delete originals | Mandatory verification before source deletion. |
| `UC-55` | Tamper Check | Unlock with passphrase / Recover with seed | Security service; the warning is an alternate flow. |
| `UC-56` | Wipe Plaintext on Lock | Lock the vault / Auto-lock | Security service. |
| `UC-57` | Clipboard Auto-Clear | Copy secret | Security service. |
| `UC-58` | Enforce Size Limits | Import files via dialog / drag-and-drop | Security service. |
| `UC-59` | Authorize Paths | Import, export, backup, background | Security service. |
| `UC-60` | Validate Vault Structure | Open a vault | Security service. |

`UC-15` and `UC-27` are system goals in the catalogue; the diagrams keep them inside the import and delete flows. `UC-55`–`UC-60` are the `«system»` services from §4.6; the diagrams do not draw them as user-initiated ellipses.

## Diagram notes

**01 — Vault lifecycle.** The owner is the primary actor. Auto-lock extends Lock; the inactivity timer triggers it. Open includes container validation, and the two unlock paths include the tamper check, but both are folded. Change passphrase and rotate recovery seed are separate goals because they have different preconditions and different observable results. Desktop Shell supports Reveal; File System and File Dialog support create/open/backup; WebCrypto supports create, unlock, recover, change passphrase, and rotate seed.

**02 — Import and manage files.** Delete originals extends Import files via dialog, matching §4.4: after a verified import, the owner may remove the source files. EXIF stripping and size limits are folded into both import paths. Search and reorder are local UI goals. File System, File Dialog, and WebCrypto appear only where they perform a step; the shell's drag-event plumbing is internal to the drop path.

**03 — View media.** Open media viewer is the base goal. Zoom/pan, play/pause, render PDF, and view text extend it because they are conditional on the media kind. Navigate viewer and toggle fullscreen are sibling goals. The owner, display, shell, and crypto associations are drawn on the base and the sibling goals; the extensions inherit the viewer context.

**04 — Journal and life.** Eleven goals, associations only. The model's `UC-29` include of `UC-34` (streak) is a display relationship, not a shared mandatory step, so the streak is shown as a sibling goal. Set/clear life data are separate goals because one writes a record and the other deletes it.

**05 — Secrets.** Add/edit encrypts through WebCrypto. The secrets list is decrypted through WebCrypto when it renders, so reveal and copy operate on the decrypted cache; copy also uses the Clipboard. Clipboard auto-clear is folded into Copy secret. Delete needs no secondary actor because key destruction and the vault save are internal.

**06 — Gallery.** Toggle gallery is the base. Choose style, adjust grid, and open item extend it because they are optional actions available inside the gallery. Opening an item continues in diagram 03 (`UC-48` includes `UC-18`); the cross-diagram include is not drawn so each diagram stays self-contained.

**07 — Appearance and UX.** Theme, background, and motion use the display. A custom background also needs the file dialog and file system. Screenshot shield and window controls use the desktop shell. Show keyboard shortcuts is an owner-only goal. Open settings in diagram 01 is the entry point; this diagram covers the actions performed there.

## Regenerate

The JSON spec is the source of truth. Edit it and re-render; do not hand-edit the SVG, PNG, or PlantUML.

```powershell
$SKILL = "C:\path\to\uml-use-case-diagram"
$RENDER = "$SKILL\scripts\render_usecase.py"

# Validate one spec
python $RENDER 01-vault-lifecycle.json --check

# Render SVG + PlantUML
python $RENDER 01-vault-lifecycle.json -o 01-vault-lifecycle.svg --plantuml 01-vault-lifecycle.puml
```

The renderer tries `cairosvg`, `rsvg-convert`, then `inkscape` for `--png`. None was available on the build machine, so the PNGs were captured from the SVGs with headless Chrome at 2× scale:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=2 `
  --window-size=902,1154 `
  --screenshot="01-vault-lifecycle.png" `
  "file:///C:/Users/HP/Documents/VAULT/my-vault/pcvault/diagrams/use-cases/01-vault-lifecycle.svg"
```

All seven specs pass `--check` with Python 3.14.0. The SVGs are the canonical vector outputs; the PNGs are convenience previews.

## Traceability

| Diagram | Use cases |
|---|---|
| 01 | `UC-01`–`UC-12` |
| 02 | `UC-13`, `UC-14`, `UC-16`, `UC-17`, `UC-25`, `UC-26`, `UC-28` |
| 03 | `UC-18`–`UC-24` |
| 04 | `UC-29`–`UC-39` |
| 05 | `UC-40`–`UC-44` |
| 06 | `UC-45`–`UC-48` |
| 07 | `UC-49`–`UC-54` |

All rows derive from `UML-MODEL.md` §4.2 (catalogue), §4.3 (actors), §4.4 (relationships), and §4.5 (detailed scenarios). The cross-cutting traceability matrix is in §20.

## Known limitations

- Layout is automatic. Edge crossings are possible; the SVGs are generated, not hand-tuned.
- The diagrams are goal-level. They do not show order, decisions, or exceptions; use §4.5, §13, and §15 for that.
- Electron and Tauri differences are not shown. **Desktop Shell** represents both.
- `Open settings` is an entry goal; the settings actions are in diagram 07.
- The model's conditional viewer includes are intentionally normalized to extends; see “Reading the relationships”.
