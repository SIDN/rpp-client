# Feature Specification: Show JSON per Capability Entry

**Feature Branch**: `001-capabilities-entry-json`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "show json for profile, preset and extension on the capabilities screen"

## Clarifications

### Session 2026-12-02

- Q: Where should the profile JSON be shown? → A: A per-profile control next to each profile in the existing profile list (no new section).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inspect the JSON of a single preset or extension (Priority: P1)

A developer looking at the capabilities screen sees a preset or an extension the server advertises and wants to see exactly what the server said about that one entry, without scrolling through the whole discovery document.

**Why this priority**: Core value of the developer-workbench mode; presets and extensions carry the most detail and are the entries most often debugged.

**Independent Test**: Open the capabilities screen against a server that advertises at least one preset and one extension; reveal the JSON for each and compare it with the corresponding part of the server's discovery response.

**Acceptance Scenarios**:

1. **Given** a loaded capabilities screen with a preset listed, **When** the user reveals its JSON, **Then** the exact server-provided JSON for that preset is shown, including properties the client does not understand.
2. **Given** a listed extension (supported or unsupported by the client), **When** the user reveals its JSON, **Then** the server-provided JSON for that extension is shown.
3. **Given** revealed JSON, **When** the user hides it, **Then** the entry returns to its normal view.

---

### User Story 2 - Inspect the JSON of a profile (Priority: P2)

A developer wants to see the raw JSON of each advertised profile in the same way as for presets and extensions.

**Why this priority**: Same need as Story 1, but profiles carry less data.

**Independent Test**: Reveal the JSON for a listed profile and compare with the discovery response.

**Acceptance Scenarios**:

1. **Given** a server that advertises profiles, **When** the user reveals the JSON of a profile, **Then** the server-provided JSON for that profile is shown.

---

### Edge Cases

- A profile, preset or extension is advertised as a bare identifier or string rather than an object: show it as received.
- The server advertises an entry the client does not recognise: JSON is still available.
- Entries share an identifier but differ in version: each shows its own JSON.
- Discovery failed or is empty: no JSON controls are shown; existing error/empty states are unchanged.
- Very large entries: JSON remains readable (scrollable) without breaking the page layout.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Each profile (next to it in the existing profile list), preset and extension entry on the capabilities screen MUST offer a way to show and hide its JSON.
- **FR-002**: The JSON shown MUST be the unmodified server-provided data for that entry, pretty-printed, including unknown properties; the client MUST NOT add, remove or rewrite values.
- **FR-003**: JSON MUST be hidden by default so the screen's current appearance is preserved.
- **FR-004**: The control MUST be keyboard operable and have an accessible label identifying its entry; all new text MUST be translated per the project's i18n rules.
- **FR-005**: The existing whole-document raw JSON view MUST remain available.
- **FR-006**: JSON MUST be offered for every advertised entry regardless of whether the client has specialised support for it.
- **FR-007**: Entries known only from client-side knowledge (not server-advertised) MUST NOT be presented as server JSON.

### Key Entities

- **Capability entry**: A profile, preset or extension advertised by the server, with its original JSON as received.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can view the JSON of any single advertised profile, preset or extension in at most 2 interactions from the capabilities screen.
- **SC-002**: For 100% of advertised entries, the displayed JSON is identical in content to the matching portion of the server response.
- **SC-003**: The screen's default (collapsed) appearance is unchanged for users who do not use the feature.

## Assumptions

- The capabilities screen already keeps the original server response available, so per-entry JSON is derived from it.
- Only the existing capabilities screen is in scope.
- Copy-to-clipboard and editing are out of scope.
- Discovery data contains no secrets; no extra redaction beyond the existing whole-document view is needed.
