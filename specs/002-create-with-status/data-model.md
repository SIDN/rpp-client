# Data Model: Set Statuses When Creating Objects

## StatusEntry (form value)
| Field | Type | Rule |
|---|---|---|
| `label` | string | required; one of the client-settable labels of the object type; unique within the form |
| `reason` | string | optional; trimmed-empty is omitted |
| `due` | string (`datetime-local` text) | optional; empty omitted; must parse; sent as RFC 3339 |

## StatusMember (wire)
`{ "@type": "<type>Status", "label": string, "reason"?: string, "due"?: string }`; `status` is the array of these, omitted when empty.

## Object types
| Create definition | `@type` of the entry | Client-settable labels |
|---|---|---|
| `domain.create` | `domainStatus` | clientDeleteProhibited, clientHold, clientRenewProhibited, clientTransferProhibited, clientUpdateProhibited |
| `host.create` | `hostStatus` | clientDeleteProhibited, clientUpdateProhibited |
| `contact.create` | `contactStatus` | clientDeleteProhibited, clientTransferProhibited, clientUpdateProhibited |
| `organisation.create` | `organisationStatus` | hold, terminated, clientLinkProhibited, clientUpdateProhibited, clientDeleteProhibited |

(Source: `STATUS_VOCABULARIES` in `src/rpp/core/status/statuses.ts`, taken from the data objects draft.)

## CreateStatusSupport (derived, not stored)
`available` | `unavailable` (schema loaded, no `status` in the create definition) | `unknown` (schema loading/failed/absent). Only `available` shows the editor.

## Validation
- Label: required, in the offered set, no duplicates.
- Due: parseable timestamp or empty.
- Reason: free text.
- Server-side errors with a JSON Pointer under `/status/<n>/...` map to row `n`.
