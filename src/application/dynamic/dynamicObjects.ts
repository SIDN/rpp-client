import { humanizeIdentifier } from "@/lib/humanize";
import type { CapabilitySnapshot } from "@/rpp/discovery/capability-types";
import { isResourceType } from "@/rpp/core/types/resources";
import { BUNDLED_EXTENSIONS } from "@/rpp/extensions/ExtensionRegistry";
import type { RppExtensionModule } from "@/rpp/extensions/ExtensionModule";
import { bareObjectModel, describeObjectType, resourceDefinitionOf, type DynamicObjectModel, type DynamicProcessModel } from "@/rpp/dynamic/objectModel";
import type { ResourceDefinition } from "@/rpp/operations/definitions";
import type { RppClient } from "@/rpp/operations/RppClient";
import type { ProcessOperations, ResourceOperations } from "@/rpp/operations/resourceOperations";
import { createSchemaRegistry, SchemaDocumentError, type PresetSchemaKey } from "@/rpp/schemas/SchemaRegistry";
import type { ValidationResult } from "@/rpp/schemas/validation";

/**
 * Object types the server lists in its Discovery document that no screen of this client is made for: neither a
 * resource of the drafts nor an object of a bundled extension. They are handled by the generic screens, which build
 * their forms from the Preset Schema.
 */
export function unknownObjectTypes(snapshot: CapabilitySnapshot, modules: readonly RppExtensionModule[] = BUNDLED_EXTENSIONS): string[] {
  return snapshot.objects.filter((type) => !isResourceType(type) && !modules.some((module) => module.objects.includes(type)));
}

/** Whether the generic screens handle an object type of the server (it is listed and not known to the client). */
export function isUnknownObjectType(snapshot: CapabilitySnapshot, type: string, modules: readonly RppExtensionModule[] = BUNDLED_EXTENSIONS): boolean {
  return unknownObjectTypes(snapshot, modules).includes(type);
}

/** The model of an object type, from the Preset Schema when there is one. */
export function objectModelOf(type: string, schema: unknown): DynamicObjectModel {
  return schema === undefined ? bareObjectModel(type) : describeObjectType(schema, type);
}

export interface DynamicObjectWorkflows {
  readonly model: DynamicObjectModel;
  readonly operations: ResourceOperations<unknown, unknown, unknown>;
  process(element: string): ProcessOperations | undefined;
}

export function createDynamicObjectWorkflows(client: RppClient, model: DynamicObjectModel): DynamicObjectWorkflows {
  const operations = client.objects(resourceDefinitionOf(model));
  return {
    model,
    operations,
    process: (element) => operations.dynamicProcesses[element],
  };
}

/**
 * The processes of an object type the client has a screen for that the screen has no workflow for, such as those an
 * extension adds (`releaseProcess`): as the generic screens offer them, at the resource's own collection. Undefined when
 * the schema names no other process.
 */
export function furtherProcessWorkflows(
  client: RppClient,
  resource: ResourceDefinition,
  model: DynamicObjectModel,
  handled: readonly string[],
): DynamicObjectWorkflows | undefined {
  const processes = model.processes.filter((process) => !handled.includes(process.element));
  if (processes.length === 0) return undefined;
  const scoped: DynamicObjectModel = { ...model, collection: resource.collection, processes };
  const operations = client.objects({ ...resource, dynamicProcesses: resourceDefinitionOf(scoped).dynamicProcesses });
  return { model: scoped, operations, process: (element) => operations.dynamicProcesses[element] };
}

/** A display label for a process, from its element: `releaseProcess` → "Release", `authInfoIssueProcess` → "Auth info issue". */
export function processLabelOf(element: string): string {
  return humanizeIdentifier(element.replace(/(?<=.)Process$/, ""));
}

/** The schema prefix of a process an extension defines (such as `ext.release.releaseProcess`); undefined for the core's. */
export function processOriginOf(process: DynamicProcessModel): string | undefined {
  return process.schemaPrefix.startsWith("ext.") ? process.schemaPrefix : undefined;
}

/** The process models whose definitions a form can be built from, and every other one. */
export function processByElement(model: DynamicObjectModel, element: string): DynamicProcessModel | undefined {
  return model.processes.find((process) => process.element === element);
}

/** Validates form values against definitions of one Preset Schema, as the request would be checked. */
export interface FormValidator {
  /** Why the document cannot be used for validation; undefined when it can. */
  problem: string | undefined;
  validate(definition: string, value: unknown): ValidationResult;
}

export function createFormValidator(document: unknown, preset: PresetSchemaKey | undefined): FormValidator {
  const registry = createSchemaRegistry();
  let key: PresetSchemaKey | undefined;
  let problem: string | undefined;
  try {
    key = registry.addPresetSchema(document, preset);
  } catch (error) {
    problem = error instanceof SchemaDocumentError ? error.message : String(error);
  }
  return {
    problem,
    validate: (definition, value) =>
      key ? registry.validate(key, definition, value) : { status: "unavailable", reason: problem ?? "No schema is loaded" },
  };
}
