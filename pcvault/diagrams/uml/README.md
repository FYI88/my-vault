# My Vault — UML diagram set

This folder contains one representative schema for each of the 13 non-use-case UML diagram types. The use-case set lives in [`../use-cases/`](../use-cases/README.md). Every diagram is derived from [`../../UML-MODEL.md`](../../UML-MODEL.md) and the shipped app behavior.

## Index

| # | UML type | Diagram | Source | Scenario |
|---:|---|---|---|---|
| 01 | Class | [`01-class-domain.puml`](01-class-domain.puml) | §5, §6 | Domain classes `CLS-01`…`CLS-23`, records, payloads, enums |
| 02 | Object | [`02-object-unlocked-vault.puml`](02-object-unlocked-vault.puml) | §7.1 | Snapshot A: unlocked vault `OBJ-01`…`OBJ-18` |
| 03 | Package | [`03-package-modules.puml`](03-package-modules.puml) | §10 | `PKG-01`…`PKG-12` repository/package structure |
| 04 | Component | [`04-component-architecture.puml`](04-component-architecture.puml) | §8 | `CMP-01`…`CMP-20`, renderer/shell split, artifacts |
| 05 | Composite structure | [`05-composite-vault.puml`](05-composite-vault.puml) | §9.1 | `Vault` parts, ports and connectors |
| 06 | Deployment | [`06-deployment-desktop.puml`](06-deployment-desktop.puml) | §11 | Workstation, Electron/Tauri runtimes, local disk |
| 07 | Profile | [`07-profile-myvault.puml`](07-profile-myvault.puml) | §12 | `MyVaultProfile` stereotypes, tags and constraints |
| 08 | Activity | [`08-activity-unlock.puml`](08-activity-unlock.puml) | §13.2 | `AD-02` unlock with passphrase, six swimlanes |
| 09 | State machine | [`09-state-vault-lifecycle.puml`](09-state-vault-lifecycle.puml) | §14.1 | `SM-01` vault lifecycle |
| 10 | Sequence | [`10-sequence-unlock.puml`](10-sequence-unlock.puml) | §15.3 | `SEQ-02` unlock, Electron indexed path |
| 11 | Communication | [`11-communication-unlock.puml`](11-communication-unlock.puml) | §16.1 | `COM-01` unlock collaboration |
| 12 | Interaction overview | [`12-interaction-overview-unlock.puml`](12-interaction-overview-unlock.puml) | §17.3 | `IOD-03` unlock, with opaque `ref` nodes |
| 13 | Timing | [`13-timing-unlock.puml`](13-timing-unlock.puml) | §18.1 | `TD-01` unlock timing |
| 14 | Use case | [`../use-cases/`](../use-cases/README.md) | §4 | 7 diagrams, 52 goal-level use cases |

Each diagram has a `.puml` source plus rendered `.png` and `.svg`.

## Conventions

- Labels are English and match `UML-MODEL.md`.
- The diagrams are **as-is**. Planned features from `../../../docs/internal/PLAN.md` and `«future»` profile elements are excluded from applied models.
- One representative scenario is drawn per type, not every model instance in §5–§18.
- All 13 diagrams use the Graphviz `dot` layout (Graphviz 16.1.3). The earlier `!pragma layout smetana` lines were removed; they forced a fallback layout that caused overlaps. Keep Graphviz on `PATH` when re-rendering.
- The component diagram uses labelled dependency arrows for ports and a package-level `«IPC»` connector for `VaultAPI`; it does not draw a lollipop for every port. The 31 Electron channels and 13 Tauri commands are summarized on that connector.
- The activity diagram uses six swimlanes and a legend for the integrity-parallelism note.
- The timing diagram uses a numeric 0–300 axis with variable-duration bands for `t_kdf`, `t_sample` and `t_save`; it does not imply a guaranteed unlock time.
- The class diagram shows `CLS-01`…`CLS-23`; `ViewerState` and `GalleryController` are referenced by `VaultSession` but defined in §6/§7.
- The profile diagram defines `«future»` but applies it to no as-is element.
- The use-case diagrams are goal-level and split by subsystem; internal steps and security services are folded into their base flows.

## Regeneration

Render one diagram:

```powershell
python C:\Users\HP\.config\opencode\skills\uml-class-diagram\scripts\render_puml.py 01-class-domain.puml -o . --format png svg
```

Render every diagram in this folder:

```powershell
Get-ChildItem *.puml | ForEach-Object {
  python C:\Users\HP\.config\opencode\skills\uml-class-diagram\scripts\render_puml.py $_.FullName -o . --format png svg
}
```

The shared renderer caches PlantUML 1.2024.7 at `~/.cache/plantuml/plantuml-1.2024.7.jar`. Java 8 or newer is required.

## Related files

- [`../../UML-MODEL.md`](../../UML-MODEL.md) — source model, §5–§18.
- [`../use-cases/README.md`](../use-cases/README.md) — use-case index, actor legend, folded-UC table.
- [`../../../docs/internal/PLAN.md`](../../../docs/internal/PLAN.md) — planned work that is deliberately excluded.
