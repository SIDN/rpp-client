# Research

## Where does per-entry JSON come from?
- **Decision**: Look it up in `snapshot.raw` (the unmodified document) by section and `id`+`version`, rather than adding raw fields to the parsed types.
- **Rationale**: Parsed entries drop unknown properties and invalid entries; raw guarantees verbatim content (FR-002, SC-002). Avoids changing parser types and every test fixture.
- **Alternatives**: Store `raw` on each parsed entry (wider type change, duplicated data); re-serialise parsed entries (loses unknown members – rejected).

## Extensions listed only inside presets
- **Decision**: Search top-level `extensions` first, then each preset's `extensions`; use the first match.
- **Rationale**: The page already shows the union of both (`advertisedExtensions`), so every shown extension must have JSON (FR-006).

## Duplicate id+version
- Parser dedupes top-level extensions with a warning; the first match shown is the one kept. Profiles/presets are not deduped; first match is used and `key` collisions are an existing concern.

## Disclosure widget
- **Decision**: Native `<details>/<summary>` as already used for the whole-document JSON: keyboard operable, collapsed by default, no new dependency.

## Entries that are not objects
- Parser ignores them (with a warning), so they are not listed and have no control; raw view remains the place to see them. Satisfies the "bare string" edge case via the existing raw view.
