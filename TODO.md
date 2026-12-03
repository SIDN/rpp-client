# TODO: killer features

Features that would make registrars, registries and developers choose RPP over EPP. Each one uses something EPP cannot
easily offer: plain HTTP and JSON, discovery, standard web authentication, links, and tooling that already exists for
the web.

The client already has a lot of this (search, portfolio check, messages, exchanges, raw requests, schemas, DNSKEY
import, cloning, drafts, registration profiles; see
[docs/agents/implementation-status.md](docs/agents/implementation-status.md)). This list covers only what is missing.

Features marked *depends on server/spec* only work when the RPP drafts define the behaviour and the server advertises
it. They must not be built on assumptions (see [AGENTS.md](AGENTS.md)).

**Impact**: High = a reason on its own to adopt RPP; Medium = a clear improvement for daily work; Low = nice to have.
**Effort** (one experienced developer): S ≤ 1 week, M = 1–3 weeks, L = 3–6 weeks, XL = more than 6 weeks.

## Overview

| # | Feature | Audience | Impact | Effort |
|---|---|---|---|---|
| 1 | EPP ↔ RPP side-by-side view | Developers, registries | High | L |
| 2 | Multi-registry workspace | Registrars | High | XL |
| 3 | OAuth 2.0 / OpenID Connect sign-in | Everyone | High | L |
| 4 | Bulk operations with progress and report | Registrars | High | M |
| 5 | Copy as code (curl, fetch, Python, …) | Developers | High | S |
| 6 | Schema-driven forms for any extension | Registries, developers | High | L |
| 7 | Conformance test runner | Registries, implementers | High | L |
| 8 | Sandbox demo mode with guided tour | Newcomers | High | M |
| 9 | OpenAPI / Postman export from discovery | Developers | High | M |
| 10 | Expiry and renewal planner | Registrars | High | M |
| 11 | DNSSEC key rollover assistant | Registrars | High | M |
| 12 | Safe concurrent edits (ETag / If-Match) | Registrars | Medium | S |
| 13 | Delegation health check | Registrars | Medium | M |
| 14 | Saved searches and watchlists (saved searches done; watchlists open) | Registrars | Medium | S |
| 15 | Object history timeline | Registrars, support | Medium | M |
| 16 | Request collections and environments | Developers | Medium | M |
| 17 | Redacted support bundle export | Support, developers | Medium | S |
| 18 | Full IDN support with LGR validation | Registrars | Medium | M |
| 19 | Real-time notifications | Registrars | Medium | M |
| 20 | Fee and price transparency | Registrars | Medium | M |

Suggested order: quick wins first (5, 12, 14, 17), then the adoption drivers (1, 8, 4, 3), then the larger bets (2, 6,
7).

## Features

### 1. EPP ↔ RPP side-by-side view
Show next to every RPP exchange the equivalent EPP XML command and response: the same operation in both protocols.
- **Why it convinces**: migration teams see how much smaller and more readable RPP is, and can map their existing EPP
  code operation by operation.
- **Impact**: High. **Effort**: L. Needs a mapping per object and operation, with extensions mapped where the
  extension defines its EPP origin. Label the EPP side as illustrative, not as what the server sent.

### 2. Multi-registry workspace
Connect to several RPP servers at once (for example .nl, .de and a gTLD registry) with one portfolio, one search and
one message inbox across all of them.
- **Why it convinces**: this is the promise of a common HTTP protocol. With EPP every registry needs its own session
  handling, certificates and quirks.
- **Impact**: High. **Effort**: XL. Needs a session per server, keys and caches scoped per server, capability-aware
  aggregation, and clear labels showing which server each result came from.

### 3. OAuth 2.0 / OpenID Connect sign-in
Sign in with the registrar's identity provider: PKCE, scopes, token refresh, and role-limited staff accounts.
- **Why it convinces**: EPP has one shared login per registrar. RPP can use ordinary web identity: SSO, MFA,
  least-privilege tokens, and revoking a single person's access.
- **Impact**: High. **Effort**: L. *Depends on server/spec*: follow the OAuth profile and issuer metadata the
  deployment publishes. Tokens stay in memory only.

### 4. Bulk operations with progress and report
Renew, update name servers or contacts, transfer in, or delete many domains from a CSV or a search result. Includes
throttling, pause/resume, per-item outcome and a downloadable report.
- **Why it convinces**: bulk work is where EPP clients are most painful. HTTP makes it parallel and observable.
- **Impact**: High. **Effort**: M. Builds on the existing portfolio check. Confirm the batch before sending and show
  partial failures clearly.

### 5. Copy as code
Export any exchange or form submission as curl, JavaScript `fetch`, Python `requests` or HTTPie, with the
credentials replaced by placeholders.
- **Why it convinces**: "it is just HTTP" becomes concrete. A developer has a working script in seconds.
- **Impact**: High. **Effort**: S. Reuses the existing redaction, so no secrets are ever exported.

### 6. Schema-driven forms for any extension
Generate forms and validation from the Preset Schema, so a newly advertised extension can be used without new client
code.
- **Why it convinces**: registry-specific EPP extensions need custom code in every client. With RPP, discovery plus
  schemas can make new features usable the day they launch.
- **Impact**: High. **Effort**: L. Treat schemas as data and never run code from them. Label generated forms as
  generic.

### 7. Conformance test runner
Run a suite against a server and report, per draft section, what is supported, missing or deviating: discovery,
status codes, problem details, content types, headers.
- **Why it convinces**: registries can prove they are RPP-ready, and registrars can compare implementations. EPP has
  no such shared, self-service check.
- **Impact**: High. **Effort**: L. Read-only by default. Write tests only against a server marked as a test
  environment.

### 8. Sandbox demo mode with guided tour
A built-in mock server with fixtures and a step-by-step tour: discover, register, transfer, renew, read messages.
- **Why it convinces**: anyone can try RPP in a minute, with no account and no certificates.
- **Impact**: High. **Effort**: M. Demo data is labelled clearly everywhere and is never mixed with a live connection.

### 9. OpenAPI / Postman export from discovery
Generate an OpenAPI document or Postman collection for the connected server from its discovery document and Preset
Schemas, including its extensions.
- **Why it convinces**: integrators can use their usual tools (code generators, API gateways, testing) right away.
- **Impact**: High. **Effort**: M.

### 10. Expiry and renewal planner
A calendar of upcoming expiries, filters by registry and contact, renew in one action, and export to iCal or CSV.
- **Why it convinces**: it prevents lost domains, the most expensive registrar mistake, using the dates RPP already
  returns.
- **Impact**: High. **Effort**: M. Uses search where the server supports it; otherwise works on the local portfolio.

### 11. DNSSEC key rollover assistant
A guided KSK rollover: fetch the new DNSKEY from DNS, add the DS, wait for TTLs, check validation, then remove the old
DS. Status is shown at each step.
- **Why it convinces**: DNSSEC rollovers are error-prone, and a broken chain takes a domain offline.
- **Impact**: High. **Effort**: M. Builds on the existing DNSKEY import. Check the result through the configured DoH
  resolver.

### 12. Safe concurrent edits (ETag / If-Match)
Send `If-Match` on changes and show a clear conflict screen with a diff when someone else changed the object first.
- **Why it convinces**: EPP has no standard optimistic locking. HTTP gives it for free.
- **Impact**: Medium. **Effort**: S. *Depends on server/spec*: only when the server returns ETags.

### 13. Delegation health check
Before and after a name server change: do the name servers answer, are they authoritative, are the glue records
right, does the DS match the DNSKEY.
- **Why it convinces**: it catches broken delegations before the registry publishes them.
- **Impact**: Medium. **Effort**: M. A browser can only check through DoH, so state that limitation in the UI.

### 14. Saved searches and watchlists
Save a query, run it again with one click, and mark the objects that changed since the last run (status, expiry,
contacts).
- **Why it convinces**: server-side search is new compared with EPP, and saving queries makes it part of daily work.
- **Impact**: Medium. **Effort**: S.

### 15. Object history timeline
A per-object timeline of every change made from this client, with the request, outcome and diff.
- **Why it convinces**: it answers "who changed this and when" without asking the registry.
- **Impact**: Medium. **Effort**: M. Stored redacted, with explicit retention, and the user can clear it.
  *Depends on server/spec* for any server-side history.

### 16. Request collections and environments
Save, parameterise and re-run requests against test and production servers, like Postman but aware of RPP
(transaction ids, presets, validation).
- **Why it convinces**: developers get one tool to explore, test and debug.
- **Impact**: Medium. **Effort**: M. Builds on the existing raw request screen.

### 17. Redacted support bundle export
Export selected exchanges, the discovery snapshot and the client version as one file to attach to a support ticket.
- **Why it convinces**: support cases get faster, with no secrets leaked.
- **Impact**: Medium. **Effort**: S. Reuses the existing redaction. Show the user a preview before export.

### 18. Full IDN support with LGR validation
Convert between U-labels and A-labels, validate a name against the label generation rules the server advertises
(`idnLgr`) before sending, and warn about lookalike characters and variants.
- **Why it convinces**: fewer rejected registrations, and help with spotting phishing names.
- **Impact**: Medium. **Effort**: M. The Register screen already reads which LGRs are offered; this adds the
  validation itself. *Depends on server/spec* for which LGR applies.

### 19. Real-time notifications
Desktop or in-app alerts for new messages, finished processes (transfers, restores) and transfer requests that need
a decision.
- **Why it convinces**: EPP polling is invisible to users. Here the registrar sees events as they happen.
- **Impact**: Medium. **Effort**: M. Uses polling now; push (SSE or webhooks) only when the drafts define it and the
  server advertises it.

### 20. Fee and price transparency
Show price and currency before register, renew, transfer and restore, and confirm the amount explicitly.
- **Why it convinces**: no surprises on the invoice, and fees can be compared across registries.
- **Impact**: Medium. **Effort**: M. *Depends on server/spec*: only when a fee extension is advertised. Never guess
  prices.
