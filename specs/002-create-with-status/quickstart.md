# Quickstart: validating statuses on create

## Automated
```sh
npm test -- statuses createStatus RegisterPanel CreatePanel OrganisationDirectory
npm run lint && npm run typecheck
```
Expected: body tests (with/without rows, empty reason/due omitted, due converted to RFC 3339, duplicates refused, label outside the client-settable set refused), gating tests (schema with and without `status` in the create view, no schema), and component tests (add/remove rows, keyboard, preserved values after a server error).

## Manual (against the proxy)
1. Start the proxy with a preset whose Preset Schema declares `status` in `domain.create`; open Domains → Register.
2. Add `clientTransferProhibited` with a reason, submit; the Exchanges screen shows the `status` member in the request; Info shows the statuses the server returned.
3. Add a `due`; the proxy rejects it today for domains: the error appears at the row and the other values stay.
4. Open Hosts and Contacts create against the current proxy: no editor, with the note (their create view has no `status`).
5. Open the organisation create: editor appears only if the schema declares `status`.
6. Disconnect or load a server without a schema: no editor, note shown.
