# Tasks: Set Statuses When Creating Objects

**Input**: Design documents from `/specs/002-create-with-status/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/create-status.md, quickstart.md

**Tests**: Included. The project rules require protocol-level tests for every protocol feature and component tests for UI behaviour.

**Organization**: Grouped by user story. US1 (domain) delivers the shared pieces and is the MVP. US2 reuses them for host, contact and organisation. US3 adds label guidance and duplicate prevention.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3

## Phase 1: Setup

- [X] T001 Confirm the baseline is green before changing anything: run `npm test`, `npm run lint` and `npm run typecheck` and note existing failures in the session (no file changes)

## Phase 2: Foundational (blocks all stories)

**Purpose**: the status member builder, the schema gate, the shared editor and the i18n keys. No create screen changes yet.

- [X] T002 [P] Create `src/rpp/core/status/createStatus.ts` with `StatusEntryInput` (`label`, `reason`, `due` as in data-model.md `StatusEntry.label`, `StatusEntry.reason`, `StatusEntry.due`), `CREATE_STATUS_TYPES` (object type → `@type` and client-settable labels from `STATUS_VOCABULARIES`, per data-model.md "Object types"), `statusMembersOf(objectType, entries)` returning the `status` array of data-model.md `StatusMember` or `undefined` when no entry is filled (empty reason and due omitted, due converted to RFC 3339), and `validateStatusEntries(objectType, entries)` returning errors by row and field (label required, in the client-settable set and unique; due must parse). No React import.
- [X] T003 [P] Create `src/rpp/core/status/createStatus.test.ts`: member shape per contracts/create-status.md; no entries → `undefined`; empty reason/due omitted; due as RFC 3339; label outside the client-settable set refused; duplicate label refused; malformed due refused; reason and label sent as entered.
- [X] T004 [P] Add `createStatusSupport(document, objectType)` to `src/rpp/schemas/createStatusSupport.ts` returning `available`, `unavailable` or `unknown` (data-model.md `CreateStatusSupport`) from `definitionMembers(document, "{type}.create")` in `src/rpp/schemas/projection.ts`; when the schema narrows the `status` `label` enum, return the intersection with the client-settable labels (research.md R4). Add `src/rpp/schemas/createStatusSupport.test.ts` for a schema with `status`, one without, no document, and a narrowed enum.
- [X] T005 Create `src/features/shared/useCreateStatusSupport.ts` wrapping `usePresetSchema` (`src/features/shared/presetSchema.ts`) and `createStatusSupport` into `{ support, labels, note }` where `note` says why the editor is missing (loading, failed, not allowed for this object). Depends on T004.
- [X] T006 Create `src/features/shared/CreateStatusFields.tsx`: a labelled "Statuses" group of repeatable rows (label choice showing the protocol identifier with its `describeStatus` description, reason input, `datetime-local` due input, remove button with an accessible name naming the row) and an "Add status" button; uses React Hook Form field arrays from the surrounding `FormProvider`; moves focus to the new row's label on add and to the previous row or the Add button on remove; shows the note instead of the editor when support is not `available`. Depends on T002, T005.
- [X] T007 [P] Add the UI keys (group title, add/remove, row names, label/reason/due labels, due hint, duplicate and malformed-due errors, notes for unavailable and unknown schema, per-object "not accepted at creation" text) to `src/i18n/locales/en.ts`, `src/i18n/locales/nl.ts` and `src/i18n/locales/de.ts`, following `docs/agents/i18n.md`; run `src/i18n/i18n.test.ts`.
- [X] T008 [P] Create `src/features/shared/CreateStatusFields.test.tsx`: add and remove rows, keyboard operation, focus moves, used labels disappear from other rows (US3 covers the duplicate check; here only rendering and the note for `unavailable` and `unknown`). Depends on T006, T007.

**Checkpoint**: builder, gate and editor exist and are tested; no screen uses them yet.

## Phase 3: User Story 1 - Register a domain name with statuses (P1) 🎯 MVP

**Goal**: a domain can be registered with several statuses, each with reason and due date.

**Independent Test**: against a Preset Schema that declares `status` in `domain.create`, add two statuses (one with reason and due), submit; the request holds both and Info shows what the server returned.

- [X] T009 [P] [US1] Add `statuses?: readonly StatusEntryInput[]` to `RegisterInput` in `src/application/domains/domainWorkflows.ts` and put `statusMembersOf("domain", …)` in the register body (no `status` member when none).
- [X] T010 [P] [US1] Extend `src/application/domains/domainWorkflows.test.ts`: body with two statuses, with none (body identical to today), empty reason/due omitted, invalid entry rejected before sending.
- [X] T011 [US1] Add statuses to the form values and mapping in `src/features/domains/formValues.ts` and mount `CreateStatusFields` in `src/features/domains/RegisterPanel.tsx` (after the main fields, before the extension fields); statuses persist in the draft with the other values and are included in the request preview. Depends on T006, T009.
- [X] T012 [US1] Map server errors whose pointer is under `/status/<n>` to row `n` in the register form (`src/features/domains/RegisterPanel.tsx`, using the existing issue mapping in `src/features/dynamic/formIssues.ts` where it fits); the entered values must remain after the error.
- [X] T013 [US1] Extend `src/features/domains/DomainsPage.test.tsx`: editor shown with a schema declaring `status`, hidden with the note otherwise; submit sends the `status` array; a server refusal of `due` shows at the row and keeps the form data.

**Checkpoint**: US1 works alone and is demonstrable (MVP).

## Phase 4: User Story 2 - Host, contact and organisation (P2)

**Goal**: the same editor on the other three create screens, shown only where the schema allows `status`.

**Independent Test**: for each object, a schema with and without `status` in its create view: the editor appears only with it; the request carries the statuses.

- [X] T014 [P] [US2] Host: add `statuses` to `CreateHostInput` and `createBody` in `src/application/hosts/hostWorkflows.ts`; test in `src/application/hosts/hostWorkflows.test.ts`.
- [X] T015 [P] [US2] Contact: add `statuses` to `CreateContactInput` and `createBody` in `src/application/contacts/contactWorkflows.ts`; test in `src/application/contacts/contactWorkflows.test.ts`.
- [X] T016 [P] [US2] Organisation: add `statuses` to `CreateOrganisationInput` and `createBody` in `src/application/organisations/organisationData.ts`; add a body test next to it (create `src/application/organisations/organisationData.test.ts` if none exists).
- [X] T017 [US2] Mount `CreateStatusFields` and map values in `src/features/hosts/CreatePanel.tsx` (add `status` to the form values and clone handling there). Depends on T006, T014.
- [X] T018 [US2] Mount `CreateStatusFields` and map values in `src/features/contacts/CreatePanel.tsx` and its values in `src/features/contacts/formValues.ts`. Depends on T006, T015.
- [X] T019 [US2] Mount `CreateStatusFields` in `OrganisationCreateForm` in `src/features/organisations/OrganisationDirectory.tsx` for the live screen (`src/features/organisations/LiveOrganisations.tsx` passes the input through); leave the synthetic demo form (`SyntheticOrganisations.tsx`) unchanged. Depends on T006, T016.
- [X] T020 [P] [US2] Extend `src/features/hosts/HostsPage.test.tsx`, `src/features/contacts/ContactsPage.test.tsx` and `src/features/organisations/OrganisationsPage.test.tsx`: editor present only when the schema's create view declares `status`, note otherwise, request carries the statuses, entered data kept after a server refusal.

**Checkpoint**: all four create screens follow the schema.

## Phase 5: User Story 3 - Valid labels and their meaning (P3)

**Goal**: only client-settable labels, no duplicates, each with its description.

**Independent Test**: open the label choice for each object type and compare it with data-model.md "Object types".

- [X] T021 [US3] In `src/features/shared/CreateStatusFields.tsx` remove labels already used by another row from that row's choices and show the description from `describeStatus` next to the chosen label; unknown labels the schema allows are not offered (research.md R4).
- [X] T022 [US3] Extend `src/features/shared/CreateStatusFields.test.tsx`: per object type the offered labels equal the client-settable set of `STATUS_VOCABULARIES` (none missing, no server-managed ones); a used label is not offered twice; description shown; a narrowed schema enum limits the choice.

## Phase 6: Polish and cross-cutting

- [X] T023 [P] Update `docs/agents/implementation-status.md`: the create statuses (what is shown when, the schema gate, due-date handling, the proxy limits recorded in research.md R6, and that update screens are unchanged).
- [X] T024 [P] Check accessibility by keyboard only through each create screen (add, fill, remove, submit) and the i18n completeness of the new keys in all three locales.
- [X] T025 Run `npm test`, `npm run lint`, `npm run typecheck` and the manual steps in `specs/002-create-with-status/quickstart.md` against the proxy; record results and any proxy-schema mismatch to report upstream.

## Dependencies and order

- Phase 1 → Phase 2 → stories. Inside Phase 2: T002, T003, T004, T007 in parallel; T005 after T004; T006 after T002 and T005; T008 after T006 and T007.
- US1 (T009–T013) needs Phase 2 and delivers the MVP.
- US2 (T014–T020) needs Phase 2 only, so it can start in parallel with US1; T014–T016 are independent of each other.
- US3 (T021–T022) edits the shared component and follows T006; it can run after or alongside US2 but not alongside other edits of `CreateStatusFields.tsx`.
- Polish last.

## Parallel examples

- Phase 2: T002, T003, T004, T007 together.
- US1: T009 and T010 together, then T011.
- US2: T014, T015, T016 together; then T017, T018, T019 together (separate files).

## Implementation strategy

1. MVP: Phases 1, 2 and US1; validate with the quickstart against the domain screen.
2. Add US2 per object; each can ship on its own because the editor is schema-gated.
3. Add US3, then polish and documentation.

## Format check

All 25 tasks use `- [ ] T### [P?] [US?] description with file path`. Setup, foundational and polish tasks carry no story label.
