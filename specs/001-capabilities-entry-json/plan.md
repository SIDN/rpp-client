# Implementation Plan: Show JSON per Capability Entry

**Branch**: `001-capabilities-entry-json` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

## Summary

Add a collapsed-by-default "show JSON" disclosure to each profile (in the server profile list), preset and extension on the capabilities screen. The JSON is the server's original member, looked up in the retained raw discovery document by identifier and version, so nothing is rewritten and unknown properties survive. The lookup lives in the protocol layer (no React); the disclosure is a small presentation component.

## Technical Context

**Language/Version**: TypeScript (strict), React
**Primary Dependencies**: existing only; no new dependencies
**Storage**: N/A
**Testing**: Vitest + React Testing Library (existing `discovery.test.ts`, `CapabilitiesPage.test.tsx`)
**Target Platform**: Browser SPA
**Project Type**: Web application (single project)
**Constraints**: Layering per project instructions; i18n via one file per locale (`docs/agents/i18n.md`); accessible, keyboard operable
**Scale/Scope**: One screen; three entry kinds

## Constitution Check

`.specify/memory/constitution.md` is an unfilled template; the binding rules are the project instructions (CLAUDE/Copilot instructions). Check:

- RPP logic independent of React: PASS (lookup in `src/rpp/discovery`).
- Server data is data, shown verbatim, no code execution: PASS.
- Unknown properties preserved: PASS.
- Protocol-level tests added: PASS (planned).
- Accessible labels, i18n, docs updated (`docs/agents/implementation-status.md`): PASS (planned).

Re-check after design: no violations.

## Project Structure

### Documentation

```text
specs/001-capabilities-entry-json/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/ui-contract.md
└── tasks.md   # /speckit-tasks
```

### Source Code

```text
src/rpp/discovery/rawEntries.ts          # new: rawEntryOf(snapshot, kind, reference)
src/rpp/discovery/discovery.test.ts      # or new rawEntries.test.ts: lookup tests
src/features/capabilities/EntryJson.tsx  # new: <details> disclosure with pre
src/features/capabilities/CapabilitiesPage.tsx  # use in profiles, presets, extensions
src/features/capabilities/CapabilitiesPage.test.tsx
src/i18n/locales/{en,nl,de}.ts           # new keys in every locale file
docs/agents/implementation-status.md
```

**Structure Decision**: Reuse the existing layers; no new packages.

## Complexity Tracking

No violations.
