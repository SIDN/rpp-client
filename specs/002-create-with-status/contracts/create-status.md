# Contract: statuses in create requests

## Wire (outbound)
`POST` create of domain name, host, contact, organisation, with the existing body plus, only when at least one row was filled:

```json
"status": [
  { "@type": "domainStatus", "label": "clientTransferProhibited", "reason": "Under dispute", "due": "2027-01-31T12:00:00.000Z" },
  { "@type": "domainStatus", "label": "clientUpdateProhibited" }
]
```

- No rows: no `status` member; the body is byte-identical to today's.
- Empty `reason` and `due` are omitted. Values are otherwise sent as entered.
- The body is validated against `{type}.create` of the Preset Schema before sending, like other create bodies.

## Wire (inbound)
Unchanged. The created object is read back and its statuses are shown by the detail view as the server returns them (FR-012).

## UI
- Editor placement: in the create form after the main fields and before extension fields, as a labelled group "Statuses".
- Each row: label choice (protocol identifier shown with its description), reason, due date, remove button with an accessible name naming the row; an Add status button. Adding moves focus to the new row's label; removing moves focus to the Add button or the previous row.
- Unavailable: a note instead of the editor ("This server does not accept statuses when creating a {object}."); unknown: a note that the schema is not available.
- Errors: field-level next to the row; structured view as for other errors.
- All text through `t()`, keys in en, nl, de.
