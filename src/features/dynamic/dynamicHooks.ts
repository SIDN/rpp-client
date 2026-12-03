import { createContext, useContext, useMemo } from "react";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import {
  createDynamicObjectWorkflows,
  createFormValidator,
  furtherProcessWorkflows,
  isUnknownObjectType,
  objectModelOf,
  unknownObjectTypes,
  type DynamicObjectWorkflows,
  type FormValidator,
} from "@/application/dynamic/dynamicObjects";
import type { VersionedReference } from "@/rpp/discovery/capability-types";
import type { ResourceDefinition } from "@/rpp/operations/definitions";
import { usePresetSchema } from "../shared/presetSchema";

/** The object types of the connected server that only the generic screens handle; empty before discovery. */
export function useUnknownObjectTypes(): string[] {
  const discovery = useDiscoveryState();
  return discovery.status === "ready" || discovery.status === "partial" ? unknownObjectTypes(discovery.snapshot) : [];
}

/** Everything a generic screen of one object type works with. */
export interface DynamicObjectContextValue {
  type: string;
  workflows: DynamicObjectWorkflows;
  /** The Preset Schema as the server sent it; undefined when there is none to build forms from. */
  document: unknown;
  validator: FormValidator | undefined;
  preset: VersionedReference | undefined;
}

export const DynamicObjectContext = createContext<DynamicObjectContextValue | undefined>(undefined);

export function useDynamicObject(): DynamicObjectContextValue {
  const value = useContext(DynamicObjectContext);
  if (!value) throw new Error("useDynamicObject needs a DynamicObjectContext");
  return value;
}

export type DynamicObjectState =
  | { status: "not-connected" }
  | { status: "discovering" }
  | { status: "discovery-failed"; message: string }
  /** The server does not list the type, or this client has a screen made for it. */
  | { status: "not-generic"; listed: boolean }
  | { status: "schema-loading" }
  | {
      status: "ready";
      context: DynamicObjectContextValue;
      schemaFailure: unknown;
    };

/** The state of a generic screen: discovery, then the Preset Schema, then the operations. */
export function useDynamicObjectState(type: string): DynamicObjectState {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  const snapshot = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot : undefined;
  const generic = snapshot ? isUnknownObjectType(snapshot, type) : false;
  const { preset, query } = usePresetSchema(generic);
  const document = query.data?.document;

  const context = useMemo<DynamicObjectContextValue | undefined>(() => {
    if (!session || !generic || query.isPending) return undefined;
    const model = objectModelOf(type, document);
    return {
      type,
      workflows: createDynamicObjectWorkflows(session.client, model),
      document,
      validator: document === undefined ? undefined : createFormValidator(document, preset && { id: preset.id, version: preset.version }),
      preset,
    };
  }, [session, generic, query.isPending, type, document, preset]);

  if (discovery.status === "not-started" || !session) return { status: "not-connected" };
  if (discovery.status === "loading") return { status: "discovering" };
  if (discovery.status === "failed") return { status: "discovery-failed", message: discovery.error.message };
  if (!generic)
    return {
      status: "not-generic",
      listed: snapshot?.objects.includes(type) ?? false,
    };
  if (!context) return { status: "schema-loading" };
  return { status: "ready", context, schemaFailure: query.error ?? undefined };
}

/**
 * The processes of the Preset Schema that a screen made for an object type has no workflow for, such as those an
 * extension adds; undefined while there is no schema, or when it names no other process.
 */
export function useFurtherProcesses(resource: ResourceDefinition, handled: readonly string[]): DynamicObjectContextValue | undefined {
  const { session } = useConnection();
  const { preset, query } = usePresetSchema();
  const document = query.data?.document;
  const key = handled.join(" ");
  return useMemo(() => {
    if (!session || document === undefined) return undefined;
    const workflows = furtherProcessWorkflows(session.client, resource, objectModelOf(resource.type, document), key === "" ? [] : key.split(" "));
    if (!workflows) return undefined;
    return {
      type: resource.type,
      workflows,
      document,
      validator: createFormValidator(document, preset && { id: preset.id, version: preset.version }),
      preset,
    };
  }, [session, document, resource, key, preset]);
}
