# Test fixtures

- `rri-preset-schema.json`: the Preset Schema of `de.denic.rpp.preset.rri` 1.0 as the
  [proxy](https://github.com/pawel-kow/ietf-rpp-api-epp-proxy-python) composes it (`compose()` of
  `src/rpp/schema/effective_schema.py`, without `$id`), generated on 2026-11-26. It holds every base definition and those
  of the DENIC RRI extension. Regenerate it when the drafts or the extension change.
- `rri-0.4-preset-schema.json`: the Preset Schema of `de.denic.rpp.preset.rri` 1.0 as a proxy with RRI 0.4.0 and the
  messages, domain-lock, registry-changes, authinfo, release and verification extensions served it on 2026-12-02. Its
  extensions add processes (`releaseProcess`, `authInfoProcess`, `authInfoIssueProcess`, `verificationProcess`) whose
  definitions carry the extension's prefix, and members to contacts (`verifications`).
- `planets-preset-schema.json`: the Preset Schema of the planets demo (`org.example.rpp.preset.planets-complete` 1.0).
