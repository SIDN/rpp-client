import { useMemo } from "react";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { defaultPreset, extensionsOfPreset } from "@/rpp/discovery/capabilities";
import { BUNDLED_EXTENSIONS } from "@/rpp/extensions/ExtensionRegistry";
import { extensionObjectFields, type ExtensionObjectFieldGroup } from "@/rpp/extensions/extensionObjectFields";
import { usePresetSchema } from "./presetSchema";

export interface PresetObjectExtensionFields {
  status: "ready" | "loading" | "failed";
  groups: ExtensionObjectFieldGroup[];
  note: string | undefined;
  signature: string;
}

/** The generic UI fields contributed by extensions active under the effective preset. */
export function usePresetObjectExtensionFields(objectType: string, view: "create" | "read" | "update"): PresetObjectExtensionFields {
  const connection = useConnection();
  const discovery = useDiscoveryState();
  const snapshot = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot : undefined;
  const preset = connection.resolvedPreset?.chosen ?? (snapshot ? defaultPreset(snapshot) : undefined);
  const activeExtensions = snapshot && preset ? extensionsOfPreset(snapshot, preset) : undefined;
  const needsSchema = activeExtensions?.some((extension) =>
    BUNDLED_EXTENSIONS.some(
      (module) =>
        module.id === extension.id &&
        module.supportedVersions.includes(extension.version) &&
        module.schemaDefinitions?.[objectType]?.[view] !== undefined,
    ),
  ) ?? false;
  const { query } = usePresetSchema(needsSchema);

  const groups = useMemo(
    () =>
      activeExtensions && query.data?.problem === undefined
        ? extensionObjectFields(query.data?.document, objectType, view, activeExtensions)
        : [],
    [activeExtensions, query.data?.document, query.data?.problem, objectType, view],
  );
  const status =
    needsSchema && preset && connection.session && query.isPending
      ? "loading"
      : needsSchema && preset && connection.session && (query.isError || query.data?.problem !== undefined)
        ? "failed"
        : "ready";
  const note = query.isError ? query.error.message : query.data?.problem;
  const signature = JSON.stringify([
    preset?.id,
    preset?.version,
    groups.map((group) => [group.id, group.name, group.fields.map((field) => [field.name, field.kind])]),
  ]);
  return { status, groups, note, signature };
}
