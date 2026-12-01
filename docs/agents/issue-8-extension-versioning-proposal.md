# Proposal: version-aware, schema-driven extension fields

Related: [SIDN/rpp-client#8](https://github.com/SIDN/rpp-client/issues/8)

## Problem

The client currently activates a bundled extension only when the server advertises
an exact version present in that module's `supportedVersions`. When an extension
version differs, the extension's object types and added members are not treated
as implemented. This leaves extension-provided fields out of task-oriented
forms, and an extension object such as `requestContact` may be shown as
unrecognized even when discovery and the selected preset schema describe it.

The current DENIC RRI module supports `0.2.0`; issue #8 reports a server
advertising `0.4.0`.

## Relevant protocol rules

- [RPP core, Section 12.3](https://ietf-wg-rpp.github.io/draft-ietf-rpp-core/draft-ietf-rpp-core.txt)
  requires clients to use discovery's extension version to determine support
  and use the correct extension version. It does not define a client-side
  compatibility range.
- [RPP JSON, Section 6.2.12](https://ietf-wg-rpp.github.io/draft-ietf-rpp-json/draft-ietf-rpp-json.txt)
  requires an extension version to use Semantic Versioning syntax.
- [RPP JSON, Section 7.2](https://ietf-wg-rpp.github.io/draft-ietf-rpp-json/draft-ietf-rpp-json.txt)
  defines the effective preset schema as the composition of the base schema
  and applicable extensions. The preset schema is therefore the server's
  authoritative description of the fields it accepts.
- Semantic Versioning describes the significance of version changes; it does
  not by itself prove that a particular client implementation supports a
  version. In particular, a `0.x` minor version may contain breaking changes.

## Proposed approach

Keep schema-defined data fields separate from version-specific extension
behavior:

1. **Use the selected preset schema to shape existing resource forms.** For
   core resources that already have a client workflow, derive additional
   editable fields from their effective create/update schema definitions.
   Apply them only when the selected preset's schema includes them.
2. **Use schema annotations as help text.** Render a property's `title` as its
   label and `description` as field help, falling back to the protocol property
   name when annotations are absent. Support a bounded set of JSON Schema
   controls; preserve visibility of properties whose schemas cannot yet be
   rendered rather than silently dropping them.
3. **Keep the schema authoritative for validation.** Reuse the loaded preset
   schema and existing Ajv validation path. Do not copy schema rules into
   hand-written UI validation, infer values from schema metadata, or execute
   server-provided content. Unsupported schema constructs should be reported
   in diagnostics and must not silently bypass validation.
4. **Preserve extension data through reads and edits.** Unknown response
   members should remain available when a user changes other fields. Do not
   submit fields that the active preset schema does not define.
5. **Keep specialized extension operations gated on tested support.** Continue
   to show an extension module as incompatible unless that module explicitly
   declares the advertised version compatible. A generic JSON Schema does not
   define operation paths, semantics, or UI workflows, so it cannot make an
   unknown object such as `requestContact` safe to create, update, or delete.
   Such operations require a reviewed extension implementation.
6. **Handle versions explicitly, not by guessing a range.** Validate
   SemVer-format values where the specifications require it, preserve the
   server's raw value for diagnostics, and keep preset/profile references
   bound to the exact advertised identifier and version. Extension modules
   should declare versions they have actually been tested against; a future
   range-based declaration must be explicit and backed by extension-specific
   compatibility evidence.

This makes new extension fields usable in established workflows without
claiming that an older specialized module implements a newer extension. For
the reported RRI `0.4.0` case, the server's effective schema can expose fields
it defines on supported core resources, while RRI-specific object operations
remain unavailable until the client has a reviewed implementation for `0.4.0`.

## Implementation outline

1. Expose read-only schema metadata from the protocol schema registry to the
   application layer, without exposing Ajv internals or adding a React
   dependency to `src/rpp`.
2. Add a reusable presentation component for schema-defined fields, starting
   with string, number, boolean, enum, and arrays of supported primitive types.
   Include `title`/`description`, accessible labels, and clear handling for
   unsupported types.
3. Integrate the component only into existing create/update workflows, with
   values serialized as the schema defines and validated by the existing
   preset-schema validator.
4. Add protocol-level tests for metadata extraction and schema compatibility
   handling, plus UI tests for field rendering, annotations, preservation of
   unknown values, and unsupported schema constructs.
5. Keep extension-specific operations and screens behind the current
   capability/preset checks until a compatible module version is implemented
   and tested.

## Acceptance criteria

- A preset schema that adds a property to a supported core resource makes that
  property available in the relevant form only under that preset.
- Schema `title` and `description` appear as the field label and help text.
- Submitted values are validated against the server-published effective
  schema; invalid values are not silently rewritten or sent.
- Editing a resource does not discard unknown extension members.
- A newer advertised extension version does not activate untested specialized
  operations merely because its SemVer version appears compatible.
- Unknown extension object types remain visible and diagnosable, but the client
  does not invent their HTTP operations.

## Open questions for implementation

- Which JSON Schema keywords and compound types should the first generic field
  renderer support, and how should unsupported schemas be edited?
- Does the target server's RRI `0.4.0` effective schema include `requestContact`
  definitions and field annotations? The issue reports the discovery version,
  but does not include that schema.
- Are preset and profile `version` values intended to follow SemVer in the
  target server contract? The current drafts use exact identifiers in
  references, but do not define a general compatibility-range rule for these
  values.
