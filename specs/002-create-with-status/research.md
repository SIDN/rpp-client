# Research: Set Statuses When Creating Objects

## R1. Shape of a status in a create request
- **Decision**: `status` is an array of objects `{ "@type": "<domain|host|contact|organisation>Status", "label", "reason"?, "due"? }`.
- **Rationale**: the status objects of draft-ietf-rpp-data-objects have `label` (1, create-only, enum), `reason` (0-1, create-only) and `due` (0-1, read-write, Timestamp). The proxy's `RPPStatus` DTO (`src/rpp/dto/rpp_status.py`) has `at_type`, `label`, `reason`, `due`. The `@type` is the type name the client already uses in `StatusLabel`.
- **Alternatives**: a bare label list — rejected, loses reason and due.
- **Open**: whether the `@type` is required on input. The client sends it, as for other typed members; the Preset Schema decides, and the schema check reports a mismatch.

## R2. Where the "identifier" is
- **Decision**: the user's "identifier" is the status `label` (the draft calls label the machine-readable enum identifier). There is no separate id member.
- **Alternatives**: none in the draft.

## R3. Gating on server capability
- **Decision**: `definitionMembers(schema, "{type}.create")` must contain `status`; otherwise the editor is replaced by a short note. No schema (failed or loading) → no editor, note says why.
- **Rationale**: spec FR-003/FR-004; AGENTS.md: capabilities come from the server, not the bundle. Reuses `usePresetSchema` and `projection.ts`.
- **Alternatives**: always show and let the server reject — rejected by the user's answer.

## R4. Labels offered
- **Decision**: `STATUS_VOCABULARIES[type].clientSettable`. If the Preset Schema's `status.label` enum for the create view is narrower, offer the intersection; labels the schema adds are not offered (the client does not know their meaning).
- **Rationale**: user answer: only client-settable labels. The existing vocabulary comes from the draft and is already used on the update screens.
- **Note**: the organisation vocabulary includes `hold` and `terminated`, which the draft lists as client-settable.

## R5. Due date input and format
- **Decision**: `datetime-local` input converted with the existing `toTimestamp` (RFC 3339, UTC). An empty value is omitted. An unparsable value is a field error and blocks the submit.
- **Rationale**: same handling as the restore report times on the domain screens.
- **Alternatives**: free text — rejected, error-prone. A date-only input — rejected, the draft says Timestamp.

## R6. What the proxy accepts today (not hard-coded)
- Domain create: client labels with reason; `due` rejected (`reject_set(due=...)`).
- Host and contact create: `status` rejected (`reject_set(status=...)`).
- Organisation create: no status handling found.
- **Decision**: the client follows the Preset Schema. If the proxy's schema still declares `status` on a create view it rejects, its error is displayed (FR-011). Recommend raising the schema/proxy mismatch with the proxy maintainers separately.

## R7. Duplicate labels
- **Decision**: a label already used in another row is removed from the choices of the other rows; the proxy collapses duplicates for domains, so the client prevents them.

## R8. Draft persistence and preview
- **Decision**: statuses are part of the form values, so the existing draft store keeps them across navigation. The request preview shows the body built by the same builder.
