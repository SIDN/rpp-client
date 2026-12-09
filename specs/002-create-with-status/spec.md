# Feature Specification: Set Statuses When Creating Objects

**Feature Branch**: `002-create-with-status`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "add the option for setting status on the domain, host and contact and organisation create/register screen. multiple statusses are possible and have a due date, reason and identifyer as specified in the data objects draft. and as implmeneted in the proxy."

## Clarifications

### Session 2026-12-09

- Q: Which objects get the status input on create? → A: All four (domain, host, contact, organisation), but the input is shown only where the server's Preset Schema allows `status` on create; elsewhere it is hidden or disabled with the reason.
- Q: Is the due date offered on every object? → A: Yes, on every object where statuses can be set; the server decides whether it accepts it.
- Q: Which labels can be chosen? → A: Only the labels a client may set for that object type, as listed in the data objects draft.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Register a domain name with statuses (Priority: P1)

A registrar registers a domain name and wants it to start with one or more client statuses (for example `clientTransferProhibited`), each optionally with a reason and a due date, instead of having to change the domain after it exists.

**Why this priority**: Domains are the main registry object, and the proxy already accepts client statuses with a reason on domain create.

**Independent Test**: Open the domain register screen against a server whose schema allows `status` on create, add two statuses (one with reason and due date), submit, and check that the request carries both and that the created domain shows them.

**Acceptance Scenarios**:

1. **Given** the register screen of a server that allows statuses on create, **When** the user adds a status, picks a label, enters a reason and a due date and submits, **Then** the request holds that status with exactly those values.
2. **Given** two statuses added, **When** the user submits, **Then** both are sent, each with its own reason and due date.
3. **Given** no status added, **When** the user submits, **Then** the request holds no `status` member, as today.
4. **Given** the server refuses a status or its due date, **When** the answer arrives, **Then** the error is shown near the status that caused it where the location is known, and the other form data stays as entered.

---

### User Story 2 - Create a host, contact or organisation with statuses (Priority: P2)

A registrar creating a host, contact or organisation wants to set the same kind of statuses at creation.

**Why this priority**: Same need as Story 1; the proxy may not yet support it for these objects, so the screens must adapt to what the server allows.

**Independent Test**: Open each create screen against a server that allows statuses on create for that object and one that does not; check that the input appears only for the first.

**Acceptance Scenarios**:

1. **Given** a server whose schema allows `status` on host create, **When** the user adds statuses and submits, **Then** the request carries them.
2. **Given** a server whose schema does not allow `status` on create of an object, **When** the create screen opens, **Then** no status input is offered and the screen says statuses cannot be set at creation here.
3. **Given** the Preset Schema is not available, **When** the create screen opens, **Then** the status input is not offered and the screen says why.

---

### User Story 3 - Choose valid labels and see what each means (Priority: P3)

The user picks a status from the labels a client may set for the object type and sees what the label means, so a wrong label cannot be chosen by accident.

**Why this priority**: Improves correctness and learnability; creating works without it.

**Independent Test**: Open the label choice for each object type and compare the offered labels with the client-settable labels in the data objects draft.

**Acceptance Scenarios**:

1. **Given** a domain create screen, **When** the user opens the label choice, **Then** only client-settable domain labels are offered (not `server…`, `pending…`, `rgp…`, `ok`, `inactive`).
2. **Given** a label already added, **When** the user adds another status, **Then** the same label is not offered a second time.
3. **Given** a label, **When** it is shown, **Then** its protocol identifier is shown as received, with its description alongside.

---

### Edge Cases

- No statuses added: no `status` member is sent.
- The same label added twice: prevented in the form; if it still reaches the server, the server's answer is shown.
- A due date that is empty, malformed or in the past: empty means none; malformed is reported at the field and nothing is sent; a past date is sent as entered and the server decides.
- Reason left empty: not sent.
- The server limits which labels, reasons or due dates it accepts: its refusal is shown, the data stays, and the user can edit and resubmit.
- Preset or server changes while the form is open: the status input follows the current schema; entered values for a status no longer allowed are kept visible and flagged rather than silently dropped.
- Extension-defined status labels: not offered (only the draft's client-settable labels), but a label the server's schema lists for create remains inspectable in the developer views.
- A server that rejects `status` on create although its schema allowed it: the rejection is shown unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The create/register screens for domain names, hosts, contacts and organisations MUST allow the user to add zero or more statuses.
- **FR-002**: Each status MUST have a label (identifier) and MAY have a reason and a due date, as in the status objects of the data objects draft.
- **FR-003**: The input MUST be offered for an object only when the Preset Schema in use allows `status` in the create view of that object; otherwise it MUST be hidden or disabled with a visible explanation.
- **FR-004**: Without a Preset Schema the status input MUST NOT be offered and the screen MUST say why.
- **FR-005**: The labels offered MUST be only those a client may set for that object type, according to the data objects draft; the label is shown as its protocol identifier together with its description.
- **FR-006**: The same label MUST NOT be added twice in one form.
- **FR-007**: The due date MUST be offered for every object where statuses can be set; the server decides whether to accept it. A malformed due date MUST be reported at the field and MUST NOT be sent.
- **FR-008**: The due date MUST be sent in the timestamp format of the specification, and the label, reason and due date MUST be sent as entered, apart from omitting empty values.
- **FR-009**: With no status added, the create request MUST be unchanged from today.
- **FR-010**: The request preview and developer inspection MUST show the statuses as they will be sent.
- **FR-011**: Server errors about a status MUST be shown near the status concerned where the location is known, and always in the structured error view; all entered form data MUST be preserved.
- **FR-012**: After a successful create, the object's statuses as returned by the server MUST be shown by the existing detail view; the client MUST NOT assume the sent statuses were applied.
- **FR-013**: The input MUST be keyboard operable with accessible labels, add and remove controls, and focus moving sensibly when a status is added or removed; all new text MUST be translated per the project's i18n rules.
- **FR-014**: Statuses the client may not set (server-managed) MUST NOT be offered for input.

### Key Entities

- **Status entry**: one status on an object being created: label (protocol identifier), optional reason (text), optional due date (timestamp).
- **Client-settable label list**: per object type (domain name, host, contact, organisation), the labels a client may set, from the data objects draft.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can register a domain with two statuses, each with reason and due date, in a single submission with no follow-up change.
- **SC-002**: For every object type, 100% of the labels offered are client-settable labels of that type, and none is missing.
- **SC-003**: On a server that does not allow statuses on create for an object, 0 users can submit a status for it, and the screen states why.
- **SC-004**: When the server refuses a status, the user sees which status was refused and keeps all other entered data in 100% of cases.
- **SC-005**: Create requests without statuses are identical to those before this feature.

## Assumptions

- The data objects draft's status objects (label, reason, due) are the normative model; label is the status identifier.
- The proxy currently accepts statuses with a reason on domain create but rejects `due` there, and rejects `status` on host and contact create; the client does not hard-code this and follows the Preset Schema, so the proxy's current limits show up as server answers or hidden inputs.
- Whether the organisation create in the proxy accepts statuses is not established; the same schema-driven rule applies.
- Statuses on update/change screens already exist and are out of scope.
- Extension-defined statuses and server-set statuses are out of scope.
- Where the create screen is generated from the Preset Schema, the status input follows the same availability rule as other members.
