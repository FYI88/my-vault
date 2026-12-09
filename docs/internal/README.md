# Internal development notes

These files are historical working notes kept for project transparency. They are
**not** user documentation and may describe features, measurements, or plans that
have changed or were never shipped.

- `HANDOFF.md` / `HANDOFFV1.md` — shipped-feature history and design decisions
- `HANDOFF-FABLE.md` — UI implementation map and contributor notes
- `PLAN.md` — roadmap snapshot (not a commitment)
- `BACKGROUNDANN` — background-effect research notes
- `findings.json` / `hits.json` / `audit/` — security-audit artifacts

Local machine paths in these files were redacted before publication. Vault data,
recovery seeds, and passphrases were never part of this repository.

## Removed third-party asset

The earlier development builds bundled **GC Beluga Mono Demo** by Glyphonic.
That font is commercial ("All rights reserved") and has been removed. The mono
theme and the font picker now use the SIL OFL licensed **JetBrains Mono**.
