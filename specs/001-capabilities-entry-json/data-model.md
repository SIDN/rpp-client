# Data Model

No new persisted or parsed entities.

- **Capability entry**: kind (`profile` | `preset` | `extension`) + `VersionedReference` (`id`, `version`). 
- **Raw entry lookup**: `rawEntryOf(snapshot, kind, reference) → unknown | undefined` — the verbatim member of the retained discovery document; `undefined` when not found (no control rendered).
