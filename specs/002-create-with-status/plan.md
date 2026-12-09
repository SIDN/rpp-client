# Implementation Plan: Set Statuses When Creating Objects

**Branch**: `002-create-with-status` (no branch created yet; work is on `main`) | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-create-with-status/spec.md`

## Summary

Add a status editor (label, optional reason, optional due date, several rows) to the domain register, host create, contact create and organisation create forms. The editor is shown only when the server's Preset Schema declares `status` in the `{type}.create` definition. The request body gets `status: [{ "@type": "<type>Status", label, reason?, due? }]` and nothing when no row is filled. Statuses stay out of the update screens, which already have their own client-status handling. The protocol layer builds the member and the application layer carries it in the create inputs. The UI uses one shared field component.

## Technical Context

**Language/Version**: TypeScript (`strict`), React, Vite

**Primary Dependencies**: React Hook Form, Ajv, TanStack Query, Tailwind/shadcn (all existing; none added)

**Storage**: none (drafts through the existing `useDraftForm`)

**Testing**: Vitest + React Testing Library (unit/component); protocol-level tests for the create bodies

**Target Platform**: browser SPA; backend: ietf-rpp-api-epp-proxy-python

**Project Type**: web application (single project)

**Performance Goals**: none beyond normal form responsiveness

**Constraints**: the protocol layer must not import React; no hard-coding of the proxy's limits (follow the Preset Schema); UI text in en/nl/de locale files

**Scale/Scope**: 4 create screens, 1 shared field component, 4 create-body builders

## Constitution Check

`.specify/memory/constitution.md` is still the unfilled template, so the gates are the rules in `AGENTS.md`:

| Gate | Result |
|---|---|
| Layers kept apart (UI, application, `src/rpp`) | Pass: label list and the status member in `src/rpp`/`src/application`; field component in `src/features/shared` |
| Capability/schema decides availability | Pass: input appears only when `{type}.create` declares `status` |
| Unknown values not mapped to known ones | Pass: only client-settable labels are offered; server answers are shown as received |
| No data rewriting; validation reports location | Pass: values sent as entered except omitted empties; due is a timestamp conversion required by the protocol |
| Protocol tests required | Pass: body tests per object plus schema-gating tests |
| No new dependency | Pass |
| i18n, accessibility | Pass: keys in all locales; labelled, keyboard-operable rows |

No violations; Complexity Tracking not needed. Re-check after Phase 1: still passes.

## Project Structure

### Documentation (this feature)

```text
specs/002-create-with-status/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── create-status.md
└── tasks.md             # /speckit-tasks, not created here
```

### Source Code (repository root)

```text
src/
├── rpp/
│   ├── core/status/statuses.ts            # existing STATUS_VOCABULARIES (clientSettable); no change expected
│   ├── core/status/createStatus.ts        # new: StatusEntryInput, statusMembersOf(type, entries) -> body members, validation
│   └── schemas/projection.ts              # existing definitionMembers(document, "{type}.create") reused to gate
├── application/
│   ├── domains/domainWorkflows.ts         # RegisterInput.statuses
│   ├── hosts/hostWorkflows.ts             # CreateHostInput.statuses, createBody
│   ├── contacts/contactWorkflows.ts       # CreateContactInput.statuses, createBody
│   └── organisations/organisationData.ts  # CreateOrganisationInput.statuses, createBody
├── features/
│   ├── shared/
│   │   ├── CreateStatusFields.tsx         # new: repeatable rows (label select, reason, due datetime-local, remove) + add
│   │   └── useCreateStatusSupport.ts      # new: reads Preset Schema -> { status: "available" | "unavailable" | "unknown", reason }
│   ├── domains/RegisterPanel.tsx          # mount field, map values -> RegisterInput
│   ├── hosts/CreatePanel.tsx
│   ├── contacts/CreatePanel.tsx
│   └── organisations/OrganisationDirectory.tsx   # OrganisationCreateForm (live; synthetic demo form unchanged and labelled demo)
├── i18n/locales/{en,nl,de}.ts
tests next to each file (*.test.ts, *.test.tsx)
docs/agents/implementation-status.md       # updated
```

**Structure Decision**: single project, the existing layering. The only new modules are the status member builder (protocol side), the shared field component and the schema-support hook (presentation).

## Phase outputs

- [research.md](./research.md) — decisions
- [data-model.md](./data-model.md) — entities and rules
- [contracts/create-status.md](./contracts/create-status.md) — wire and UI contract
- [quickstart.md](./quickstart.md) — validation guide
