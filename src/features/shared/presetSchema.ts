import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import type { Session } from "@/application/connection/session";
import type { VersionedReference } from "@/rpp/discovery/capability-types";
import { defaultPreset } from "@/rpp/discovery/capabilities";
import { fetchPresetSchema } from "@/rpp/schemas/presetSchemaLoader";
import { createSchemaRegistry, SchemaDocumentError } from "@/rpp/schemas/SchemaRegistry";

export interface PresetSchemaResult {
  /** As the server sent it. */
  document: unknown;
  /** Why the schema registry would refuse the document, if it would. */
  problem: string | undefined;
  /** The preset the document is the schema of. */
  preset: VersionedReference;
}

/** The query of a preset's schema, read once per connection; the Schemas screen and the Change screens share it. */
export function presetSchemaQuery(session: Session | undefined, preset: VersionedReference | undefined, enabled = true) {
  return queryOptions({
    queryKey: ["preset-schema", session?.id, preset?.id, preset?.version] as const,
    queryFn:
      session && preset && enabled
        ? async ({ signal }: { signal: AbortSignal }): Promise<PresetSchemaResult> => {
            const key = { id: preset.id, version: preset.version };
            const document = await fetchPresetSchema({ transport: session.transport, preset: key, signal });
            // Whatever the server sent is kept; the registry says whether it is a document this client would validate with.
            let problem: string | undefined;
            try {
              createSchemaRegistry().addPresetSchema(document, key);
            } catch (error) {
              problem = error instanceof SchemaDocumentError ? error.message : String(error);
            }
            return { document, problem, preset: key };
          }
        : skipToken,
    staleTime: Infinity,
  });
}

/**
 * The schema of the preset requests are made under (the chosen one, else the server's default). Read only when `enabled`.
 * A failed read is not repeated each time another form that uses the schema appears: that request would be shown as part
 * of whatever the person is doing on the screen. The Schemas screen reads it again.
 *
 * When another preset is chosen, the schema of the previous one stays in use, with that preset, until the new one has
 * been read: screens keep their forms, and what was typed into them, and then follow the new schema.
 */
export function usePresetSchema(enabled = true) {
  const connection = useConnection();
  const discovery = useDiscoveryState();
  const snapshot = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot : undefined;
  const preset = connection.resolvedPreset?.chosen ?? (snapshot ? defaultPreset(snapshot) : undefined);
  const sessionId = connection.session?.id;
  const query = useQuery({
    ...presetSchemaQuery(connection.session, preset, enabled),
    retryOnMount: false,
    // Only the schema of the same connection stands in; another server's means nothing here.
    placeholderData: (previous, previousQuery) => (enabled && sessionId !== undefined && previousQuery?.queryKey[1] === sessionId ? previous : undefined),
  });
  const shown = query.isPlaceholderData ? query.data?.preset : undefined;
  return { preset: shown ? (snapshot?.presets.find((offered) => offered.id === shown.id && offered.version === shown.version) ?? preset) : preset, query };
}
