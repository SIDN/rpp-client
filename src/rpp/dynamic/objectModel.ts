import { isJsonObject } from "../core/types/json";
import type { ProcessDefinition, ProcessOperation, ResourceDefinition } from "../operations/definitions";
import { definitionsOf, referencedDefinition, resolveNode, shapeOf } from "../schemas/schemaWalk";

/**
 * What the client can work out about an object type it has no code for, from the type's identifier (the `objects` of
 * the Discovery document) and the Preset Schema alone:
 *
 * - the collection segment, by core §16.1.1 Rule 1 (`plural()` of the identifier);
 * - the operations, by core Rule 2: create, read, update and delete exist when the schema has the definitions
 *   `{type}.create`, `{type}.read` and `{type}.update` (json §7 names definitions `{identifier}.{view}`); availability
 *   when it has the Availability Object `{type}Availability.read`;
 * - the member that identifies an instance, from the reference view `{type}.reference`;
 * - the processes, by core Rules 3 to 6, when the read view has the Direct Access element `processes`: one per member of
 *   `processes.read`, with the extended operations (Rule 5) the schema has a definition for (`{process}.{operation}`).
 *
 * An object an extension defines has its definitions under the extension's prefix (json §7), such as
 * `ext.release.releaseProcess.create` for the `releaseProcess` of the extension `release`; its `@type` is the identifier
 * without the prefix.
 *
 * The schema does not say which process types a server offers for which object, nor every extended operation (one
 * without content has no definition, such as `transferApprove`): those are offered, and the server's answer decides.
 */
export interface DynamicProcessModel {
  /** The Direct Access element of `processes`, such as `transferProcess`. */
  element: string;
  /** The process collection segment, plural() of the element (Rule 3). */
  segment: string;
  /** The `@type` of the process object, such as `transferProcess` or `releaseProcess`. */
  objectType: string;
  /** The prefix of its definitions, such as `transferProcess` or `ext.release.releaseProcess`. */
  schemaPrefix: string;
  definitions: { create?: string; read?: string; update?: string };
  /** Extended operations (Rule 5) that the schema has a request definition for. */
  extendedOperations: { id: string; definition: string }[];
}

export interface DynamicObjectModel {
  type: string;
  /** The prefix of the type's definitions: the type, or the extension's prefix and the type (json §7). */
  schemaPrefix: string;
  collection: string;
  /** The member that holds the unique identifier; undefined when the reference view does not say. */
  identifierMember: string | undefined;
  definitions: { create?: string; read?: string; update?: string; reference?: string };
  /** The `@type` of the Availability Object, when the schema has one. */
  availabilityType: string | undefined;
  processes: DynamicProcessModel[];
}

const STANDARD_VIEWS = new Set(["create", "read", "update", "reference", "query"]);

/**
 * core Rule 1: "appends an s or es to the identifier as per English language rules". Identifiers that end in s, x, z,
 * ch or sh take "es"; all others "s". An irregular plural is defined by the data object specification, which the client
 * cannot read from the schema, so the caller passes those it knows.
 */
export function pluralOf(identifier: string, irregular: Readonly<Record<string, string>> = {}): string {
  const known = irregular[identifier];
  if (known !== undefined) return known;
  return /(s|x|z|ch|sh)$/.test(identifier) ? `${identifier}es` : `${identifier}s`;
}

const has = (document: unknown, name: string) => Object.hasOwn(definitionsOf(document), name);
const ifDefined = (document: unknown, name: string) => (has(document, name) ? name : undefined);

const EXTENSION_PREFIX = /^ext\.[^.]+\./;

/** The `@type` an object of definitions with this prefix has: the identifier without an extension's prefix. */
export const typeOfSchemaPrefix = (prefix: string) => prefix.replace(EXTENSION_PREFIX, "");

/** Whether a definition fixes `@type` to the type, itself or in one of its `allOf` branches. */
function fixesType(document: unknown, definition: string, type: string): boolean {
  const schemas = shapeOf(document, [{ $ref: `#/$defs/${definition}` }]).properties.get("@type") ?? [];
  return schemas.some((schema) => resolveNode(document, schema)?.const === type);
}

/**
 * The prefix of a type's definitions: the type itself when the schema has `{type}.{view}`; otherwise that of an
 * extension which defines the object, `ext.{extension}.{type}.{view}` fixing `@type` to the type. Another extension's
 * definition that only adds members to that object (such as `ext.rri.releaseProcess.create`) does not fix `@type`.
 */
export function schemaPrefixOf(document: unknown, type: string): string {
  const views = ["read", "create", "reference"];
  if (views.some((view) => has(document, `${type}.${view}`))) return type;
  for (const name of Object.keys(definitionsOf(document))) {
    const match = /^(ext\.[^.]+\.)(.+)\.(read|create|reference)$/.exec(name);
    if (match && match[2] === type && fixesType(document, name, type)) return `${match[1]}${type}`;
  }
  return type;
}

/** The member of the reference view besides `@type`, when there is exactly one required. */
function identifierMemberOf(document: unknown, reference: string | undefined): string | undefined {
  if (reference === undefined) return undefined;
  const shape = shapeOf(document, [{ $ref: `#/$defs/${reference}` }]);
  const candidates = [...shape.properties.keys()].filter((key) => key !== "@type" && shape.required.has(key));
  return candidates.length === 1 ? candidates[0] : undefined;
}

/**
 * The definition prefixes the schemas refer to with a view, such as `transferProcess` and `domainTransferProcess` for
 * the `.reference` views an element of `processes.read` names.
 */
function referencedProcessTypes(document: unknown, schemas: readonly unknown[], view = ".reference"): string[] {
  const found: string[] = [];
  const visit = (node: unknown) => {
    const name = referencedDefinition(node);
    if (name !== undefined) {
      const type = name.endsWith(view) ? name.slice(0, -view.length) : undefined;
      if (type && !found.includes(type)) found.push(type);
      return;
    }
    const schema = resolveNode(document, node);
    if (!schema) return;
    if (isJsonObject(schema.items)) visit(schema.items);
    for (const keyword of ["oneOf", "anyOf", "allOf"] as const) {
      const list = schema[keyword];
      if (Array.isArray(list)) list.forEach(visit);
    }
  };
  schemas.forEach(visit);
  return found;
}

function processesOf(document: unknown, readDefinition: string | undefined, irregular: Readonly<Record<string, string>>): DynamicProcessModel[] {
  if (readDefinition === undefined) return [];
  const read = shapeOf(document, [{ $ref: `#/$defs/${readDefinition}` }]);
  if (!read.properties.has("processes") || !has(document, "processes.read")) return [];
  const processes = shapeOf(document, [{ $ref: "#/$defs/processes.read" }]);
  const names = Object.keys(definitionsOf(document));
  const models: DynamicProcessModel[] = [];
  for (const [element, schemas] of processes.properties) {
    if (element === "@type") continue;
    const prefixes = referencedProcessTypes(document, schemas);
    // The generic process object, named like the element, applies to an object type the process was not made for.
    const schemaPrefix = prefixes.find((candidate) => typeOfSchemaPrefix(candidate) === element) ?? prefixes[0];
    if (schemaPrefix === undefined) continue;
    const prefix = `${schemaPrefix}.`;
    models.push({
      element,
      segment: pluralOf(element, irregular),
      objectType: typeOfSchemaPrefix(schemaPrefix),
      schemaPrefix,
      definitions: {
        create: ifDefined(document, `${schemaPrefix}.create`),
        read: ifDefined(document, `${schemaPrefix}.read`),
        update: ifDefined(document, `${schemaPrefix}.update`),
      },
      extendedOperations: names
        .filter((name) => name.startsWith(prefix) && !STANDARD_VIEWS.has(name.slice(prefix.length)))
        .map((name) => ({ id: name.slice(prefix.length), definition: name })),
    });
  }
  return models;
}

export function describeObjectType(
  document: unknown,
  type: string,
  options: { irregularPlurals?: Readonly<Record<string, string>> } = {},
): DynamicObjectModel {
  const irregular = options.irregularPlurals ?? {};
  const schemaPrefix = schemaPrefixOf(document, type);
  const reference = ifDefined(document, `${schemaPrefix}.reference`);
  const read = ifDefined(document, `${schemaPrefix}.read`);
  return {
    type,
    schemaPrefix,
    collection: pluralOf(type, irregular),
    identifierMember: identifierMemberOf(document, reference),
    definitions: {
      create: ifDefined(document, `${schemaPrefix}.create`),
      read,
      update: ifDefined(document, `${schemaPrefix}.update`),
      reference,
    },
    availabilityType: has(document, `${type}Availability.read`) ? `${type}Availability` : undefined,
    processes: processesOf(document, read, irregular),
  };
}

/**
 * The message types the schema allows as the `data` of a message (`message.read`), such as `domainStatusMessage` of
 * an extension, by the `@type` of their read views.
 */
export function messageTypesOf(document: unknown): string[] {
  if (!has(document, "message.read")) return [];
  const data = shapeOf(document, [{ $ref: "#/$defs/message.read" }]).properties.get("data") ?? [];
  return referencedProcessTypes(document, data, ".read").map(typeOfSchemaPrefix);
}

/** The read view of a type in the schema, such as `contact.read` or `ext.verification.domainStatusMessage.read`. */
export function readDefinitionOf(document: unknown, type: string | undefined): string | undefined {
  if (document === undefined || type === undefined || type === "") return undefined;
  const name = `${schemaPrefixOf(document, type)}.read`;
  return Object.hasOwn(definitionsOf(document), name) ? name : undefined;
}

/** The read view of a type when an extension defines the type (`ext.{extension}.{type}.read`); undefined otherwise. */
export function extensionDefinitionOf(document: unknown, type: string | undefined): string | undefined {
  const definition = readDefinitionOf(document, type);
  return definition?.startsWith("ext.") ? definition : undefined;
}

/** A model for an object type when no schema is available: only what the identifier gives (Rule 1 and 2). */
export function bareObjectModel(type: string, options: { irregularPlurals?: Readonly<Record<string, string>> } = {}): DynamicObjectModel {
  return {
    type,
    schemaPrefix: type,
    collection: pluralOf(type, options.irregularPlurals ?? {}),
    identifierMember: undefined,
    definitions: {},
    availabilityType: undefined,
    processes: [],
  };
}

/** The resource definition the generic operations use. Every process operation is allowed: the server decides. */
export function resourceDefinitionOf(model: DynamicObjectModel): ResourceDefinition {
  const processes: Record<string, ProcessDefinition> = {};
  for (const process of model.processes) {
    const operations: ProcessOperation[] = ["list", "create", "read", "delete", "extended"];
    if (process.definitions.update) operations.push("update");
    processes[process.element] = { segment: process.segment, objectType: process.objectType, schemaPrefix: process.schemaPrefix, operations };
  }
  return {
    type: model.type,
    schemaPrefix: model.schemaPrefix,
    collection: model.collection,
    availabilityType: model.availabilityType,
    aLabelIdentifier: false,
    processes: {},
    dynamicProcesses: processes,
  };
}
