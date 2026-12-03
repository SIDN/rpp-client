# Tasks: Show JSON per Capability Entry

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/ui-contract.md](./contracts/ui-contract.md)

**Tests**: Included (project rules require protocol-level and component tests).

## Phase 1: Foundational (blocks all stories)

- [x] T001 [P] Add `rawEntryOf(snapshot, kind, reference)` in `src/rpp/discovery/rawEntries.ts`: returns the verbatim member of `snapshot.raw` for kind `profile` (`/profiles`), `preset` (`/presets`) or `extension` (`/extensions`, then each preset's `extensions`), matched on `id` + `version`; `undefined` when absent or `raw` is not an object (no React import)
- [x] T002 [P] Add protocol-level tests in `src/rpp/discovery/rawEntries.test.ts`: each kind found, unknown properties preserved, extension only listed inside a preset, same id with different versions, entry missing, `raw` not an object
- [x] T003 [P] Add translation keys (show-JSON summary label, accessible label with `{kind}`/`{reference}`) to `src/i18n/locales/en.ts`, `src/i18n/locales/nl.ts` and `src/i18n/locales/de.ts` following `docs/agents/i18n.md`
- [x] T004 Create `src/features/capabilities/EntryJson.tsx`: collapsed `<details>`/`<summary>` with a focusable scrollable `<pre>` of `JSON.stringify(entry, null, 2)`, accessible name from the T003 key; renders nothing when the entry is `undefined` (depends on T003)

**Checkpoint**: lookup and disclosure component ready.

## Phase 2: User Story 1 - JSON of a preset or extension (P1) 🎯 MVP

**Goal**: Preset and extension entries each reveal their server JSON.

**Independent Test**: Open the capabilities screen with a preset and an extension; expand each and compare with the document.

- [x] T005 [US1] Render `EntryJson` in `PresetEntry` in `src/features/capabilities/CapabilitiesPage.tsx`, passing the lookup result from `rawEntryOf(snapshot, "preset", preset)` (thread `snapshot` into `PresetEntry`)
- [x] T006 [US1] Render `EntryJson` in `ExtensionEntry` in `src/features/capabilities/CapabilitiesPage.tsx` using `rawEntryOf(snapshot, "extension", advertised)`; also covers client-unsupported extensions
- [x] T007 [US1] Add component tests in `src/features/capabilities/CapabilitiesPage.test.tsx`: hidden by default, shown on toggle with exact JSON including unknown properties, hide again, accessible label identifies the entry

## Phase 3: User Story 2 - JSON of a profile (P2)

**Goal**: Each profile in the server profile list reveals its JSON.

**Independent Test**: Expand a profile in the server section and compare with the document.

- [x] T008 [US2] Extend `References` (or add a profile-specific list) in `src/features/capabilities/CapabilitiesPage.tsx` so the server-level profile list renders `EntryJson` per profile via `rawEntryOf(snapshot, "profile", item)`; keep the preset-level reference lists unchanged
- [x] T009 [US2] Add component test in `src/features/capabilities/CapabilitiesPage.test.tsx`: profile JSON toggles, two profiles with the same id and different versions each show their own JSON

## Phase 4: Polish

- [x] T010 [P] Update `docs/agents/implementation-status.md` (capabilities screen: per-entry JSON for profiles, presets, extensions)
- [x] T011 Run `npm run typecheck`/`npm run lint` (as defined in `package.json`) and `npm test`; walk through [quickstart.md](./quickstart.md) and confirm the whole-document JSON view still works

## Dependencies

- T004 → T003; T005–T006 → T001, T004; T008 → T001, T004; tests follow their implementation tasks.
- US1 and US2 are independent after Phase 1 but edit the same file, so do them sequentially.
- Parallel: T001, T002, T003, T010.

## Strategy

MVP = Phases 1–2 (preset and extension JSON); then add profiles; then polish.
