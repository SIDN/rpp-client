import { isJsonObject } from "../core/types/json";
import type { ServerExtension } from "../discovery/capability-types";
import type { RppExtensionModule } from "./ExtensionModule";
import { BUNDLED_EXTENSIONS } from "./ExtensionRegistry";
import { definitionPropertySchemas } from "../schemas/projection";
import type { PatchOperation } from "../operations/patch";

type Schema = Record<string, unknown>;

export type ExtensionFieldKind = "string" | "string-map" | "unsupported";

export interface ExtensionObjectField {
  name: string;
  kind: ExtensionFieldKind;
}

export interface ExtensionObjectFieldGroup {
  id: string;
  name: string;
  fields: readonly ExtensionObjectField[];
}

export interface ExtensionMapEntry {
  key: string;
  value: string;
}

export interface ExtensionFormValues {
  extensionStrings: string[][];
  extensionMaps: ExtensionMapEntry[][][];
  extensionDisabled: boolean[][];
}

export interface ExtensionFormInput {
  extensionStrings?: readonly (readonly (string | undefined)[] | undefined)[];
  extensionMaps?: readonly (ExtensionMapInputGroup | undefined)[];
  extensionDisabled?: readonly (readonly (boolean | undefined)[] | undefined)[];
}

interface ExtensionMapInputEntry {
  key?: string;
  value?: string;
}

type ExtensionMapInputField = readonly (ExtensionMapInputEntry | undefined)[] | undefined;
type ExtensionMapInputGroup = readonly (ExtensionMapInputField | undefined)[] | undefined;

const DEFS = "#/$defs/";

function resolve(document: Schema, node: unknown, seen: Set<string>): Schema[] {
  if (!isJsonObject(node)) return [];
  const schemas: Schema[] = [];
  if (typeof node.$ref === "string" && node.$ref.startsWith(DEFS) && !seen.has(node.$ref)) {
    const ref = node.$ref;
    const defs = isJsonObject(document.$defs) ? document.$defs : {};
    schemas.push(...resolve(document, defs[ref.slice(DEFS.length).replaceAll("~1", "/").replaceAll("~0", "~")], new Set([...seen, ref])));
  }
  const { $ref: _ref, allOf, ...rest } = node;
  void _ref;
  if (Object.keys(rest).length > 0) schemas.push(rest);
  if (Array.isArray(allOf)) {
    for (const branch of allOf) schemas.push(...resolve(document, branch, seen));
  }
  return schemas;
}

function isStringSchema(document: Schema, schemas: readonly Schema[]): boolean {
  const resolved = schemas.flatMap((schema) => resolve(document, schema, new Set()));
  return resolved.length > 0 && resolved.every((schema) => schema.type === "string");
}

function isStringMapSchema(document: Schema, schemas: readonly Schema[]): boolean {
  const resolved = schemas.flatMap((schema) => resolve(document, schema, new Set()));
  return resolved.some(
    (schema) =>
      schema.type === "object" &&
      isJsonObject(schema.additionalProperties) &&
      isStringSchema(document, [schema.additionalProperties]),
  );
}

function fieldKind(document: Schema, schemas: readonly Schema[]): ExtensionFieldKind {
  if (isStringSchema(document, schemas)) return "string";
  if (isStringMapSchema(document, schemas)) return "string-map";
  return "unsupported";
}

/**
 * Fields are tied to the exact extension-owned definitions and active preset references. No schema reference is inferred
 * from an extension identifier, and unsupported JSON Schema shapes stay visible as raw object data elsewhere.
 */
export function extensionObjectFields(
  document: unknown,
  objectType: string,
  view: "create" | "read" | "update",
  activeExtensions: readonly ServerExtension[],
  modules: readonly RppExtensionModule[] = BUNDLED_EXTENSIONS,
): ExtensionObjectFieldGroup[] {
  if (!isJsonObject(document)) return [];
  const groups: ExtensionObjectFieldGroup[] = [];
  for (const extension of activeExtensions) {
    const module = modules.find((candidate) =>
      candidate.id === extension.id && candidate.supportedVersions.includes(extension.version),
    );
    const definition = module?.schemaDefinitions?.[objectType]?.[view];
    if (!module || !definition) continue;

    const properties = definitionPropertySchemas(document, definition);
    const fields = (module.addedMembers[objectType] ?? [])
      .filter((name) => properties.has(name))
      .map((name) => ({ name, kind: fieldKind(document, properties.get(name) ?? []) }));
    if (fields.length > 0) {
      groups.push({
        id: extension.id,
        name: extension.name ?? module.displayName,
        fields,
      });
    }
  }
  return groups;
}

/** Turns the loaded object into values the generic extension editor can preserve and edit. */
export function extensionFormValuesOf(
  object: Record<string, unknown>,
  groups: readonly ExtensionObjectFieldGroup[],
): ExtensionFormValues {
  const extensionStrings: string[][] = [];
  const extensionMaps: ExtensionMapEntry[][][] = [];
  const extensionDisabled: boolean[][] = [];

  for (const group of groups) {
    const strings: string[] = [];
    const maps: ExtensionMapEntry[][] = [];
    const disabled: boolean[] = [];
    for (const field of group.fields) {
      const current = object[field.name];
      if (field.kind === "string") {
        strings.push(typeof current === "string" ? current : "");
        maps.push([]);
        disabled.push(current !== undefined && typeof current !== "string");
      } else if (field.kind === "string-map") {
        const valid = current === undefined || (isJsonObject(current) && Object.values(current).every((value) => typeof value === "string"));
        strings.push("");
        maps.push(valid && isJsonObject(current)
          ? Object.entries(current).flatMap(([key, value]) => typeof value === "string" ? [{ key, value }] : [])
          : []);
        disabled.push(!valid);
      } else {
        strings.push("");
        maps.push([]);
        disabled.push(true);
      }
    }
    extensionStrings.push(strings);
    extensionMaps.push(maps);
    extensionDisabled.push(disabled);
  }

  return { extensionStrings, extensionMaps, extensionDisabled };
}

/** Top-level members to add to an object's create request from valid extension form values. */
export function extensionCreateMembers(
  groups: readonly ExtensionObjectFieldGroup[],
  values: ExtensionFormInput,
): Record<string, unknown> {
  const members: Record<string, unknown> = {};
  groups.forEach((group, groupIndex) => {
    group.fields.forEach((field, fieldIndex) => {
      if (values.extensionDisabled?.[groupIndex]?.[fieldIndex]) return;
      if (Object.hasOwn(members, field.name)) {
        throw new Error(`Multiple active extensions define the create member ${field.name}`);
      }
      if (field.kind === "string") {
        const value = values.extensionStrings?.[groupIndex]?.[fieldIndex] ?? "";
        if (value !== "") members[field.name] = value;
        return;
      }
      if (field.kind !== "string-map") return;
      const entries = (values.extensionMaps?.[groupIndex]?.[fieldIndex] ?? [])
        .filter((entry): entry is ExtensionMapInputEntry => entry !== undefined);
      if (new Set(entries.map(({ key }) => key)).size !== entries.length) {
        throw new Error(`Duplicate property name in extension field ${field.name}`);
      }
      if (entries.length > 0) {
        members[field.name] = Object.fromEntries(entries.map(({ key, value }) => [key ?? "", value ?? ""]));
      }
    });
  });
  return members;
}

const pointerToken = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1");

/** JSON Patch operations for the extension-owned fields currently exposed by a Change form. */
export function buildExtensionFieldPatch(
  current: Record<string, unknown>,
  groups: readonly ExtensionObjectFieldGroup[],
  values: ExtensionFormInput,
): PatchOperation[] {
  const operations: PatchOperation[] = [];
  groups.forEach((group, groupIndex) => {
    group.fields.forEach((field, fieldIndex) => {
      if (values.extensionDisabled?.[groupIndex]?.[fieldIndex]) return;
      const path = `/${pointerToken(field.name)}`;
      const hasCurrent = Object.hasOwn(current, field.name);
      const before = current[field.name];

      if (field.kind === "string") {
        const wanted = values.extensionStrings?.[groupIndex]?.[fieldIndex] ?? "";
        if (wanted === before) return;
        if (wanted === "") {
          if (hasCurrent) operations.push({ op: "remove", path });
        } else {
          operations.push({ op: hasCurrent ? "replace" : "add", path, value: wanted });
        }
        return;
      }

      if (field.kind !== "string-map") return;
      const entries = (values.extensionMaps?.[groupIndex]?.[fieldIndex] ?? [])
        .filter((entry): entry is ExtensionMapInputEntry => entry !== undefined);
      if (new Set(entries.map(({ key }) => key)).size !== entries.length) return;
      const wanted = Object.fromEntries(entries.map(({ key, value }) => [key ?? "", value ?? ""]));
      if (hasCurrent && isJsonObject(before) && sameMap(before, wanted)) return;
      if (Object.keys(wanted).length === 0) {
        if (hasCurrent) operations.push({ op: "remove", path });
      } else {
        operations.push({ op: hasCurrent ? "replace" : "add", path, value: wanted });
      }
    });
  });
  return operations;
}

function sameMap(before: Record<string, unknown>, wanted: Record<string, string>): boolean {
  const beforeEntries = Object.entries(before);
  const wantedEntries = Object.entries(wanted);
  return beforeEntries.length === wantedEntries.length &&
    beforeEntries.every(([key, value]) => typeof value === "string" && wanted[key] === value);
}
