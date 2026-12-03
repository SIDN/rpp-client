import { isJsonObject } from "../core/types/json";
import {
  definitionRef,
  definitionsOf,
  pointerKeys,
  resolveNode,
  shapeOf,
  typeConstantOf,
  type SchemaNode,
} from "./schemaWalk";
import type { ValidationIssue } from "./validation";
import { issueTarget } from "./validation";

/**
 * A definition of a Preset Schema made into the schema a form generator renders, and the way back from what the form
 * holds to the value that is sent. The form never shows `@type`: an object's type is fixed by its schema, so it is
 * taken out of the form and written back from the schema's `const` (see `completeValue`). Read-only members are not
 * input and are left out. Everything else is the server's schema as it is: the form may only offer what the schema
 * allows, and the value is validated against the original definition, never against the form's copy.
 */

/** Keywords added to the form's copy of the schema; they carry no meaning for validation. */
export const MEMBER_KEYWORD = "x-rpp-member";
export const ORIGIN_KEYWORD = "x-rpp-origin";

export interface FormSchemaOptions {
  /** A title for a member the schema gives none, for display; the identifier itself when absent. */
  label?: (member: string) => string;
}

const WALKED_MAPS = ["properties", "patternProperties", "$defs", "dependentSchemas"] as const;
const WALKED_LISTS = ["allOf", "anyOf", "oneOf", "prefixItems"] as const;
const WALKED = ["items", "additionalProperties", "unevaluatedProperties", "then", "else", "not", "contains"] as const;

function prepare(node: unknown, options: FormSchemaOptions): void {
  if (Array.isArray(node)) return node.forEach((item) => prepare(item, options));
  if (!isJsonObject(node)) return;
  if (isJsonObject(node.properties)) {
    const removed = new Set<string>();
    for (const [key, value] of Object.entries(node.properties)) {
      if (key === "@type" || (isJsonObject(value) && value.readOnly === true)) {
        delete node.properties[key];
        removed.add(key);
      } else if (isJsonObject(value)) {
        value[MEMBER_KEYWORD] = key;
        if (value.title === undefined && options.label) value.title = options.label(key);
      }
    }
    if (Array.isArray(node.required)) node.required = node.required.filter((key) => typeof key !== "string" || !removed.has(key));
  } else if (Array.isArray(node.required)) {
    node.required = node.required.filter((key) => key !== "@type");
  }
  for (const keyword of WALKED_MAPS) {
    const map = node[keyword];
    if (isJsonObject(map)) Object.values(map).forEach((value) => prepare(value, options));
  }
  for (const keyword of WALKED_LISTS) if (Array.isArray(node[keyword])) prepare(node[keyword], options);
  for (const keyword of WALKED) prepare(node[keyword], options);
}

/** The form's copy of the document's definitions; works on a copy. */
function formDefinitions(document: unknown, options: FormSchemaOptions): SchemaNode {
  const defs = structuredClone(definitionsOf(document));
  prepare({ $defs: defs }, options);
  return defs;
}

/** The form schema of one definition, such as `planet.create`. */
export function formSchemaOf(document: unknown, definition: string, options: FormSchemaOptions = {}): SchemaNode {
  if (!Object.hasOwn(definitionsOf(document), definition)) throw new Error(`The schema has no definition ${definition}`);
  return { $defs: formDefinitions(document, options), ...definitionRef(definition) };
}

/**
 * Where each top-level member of a definition comes from: the definition an `allOf` branch referenced, when that is
 * another definition than the one asked for, such as `ext.atmosphere.planet.create` for an extension's member.
 */
export function memberOrigins(document: unknown, definition: string): Map<string, string> {
  const shape = shapeOf(document, [definitionRef(definition)]);
  const origins = new Map<string, string>();
  for (const [member, origin] of shape.declaredIn) if (origin !== definition && member !== "@type") origins.set(member, origin);
  return origins;
}

/** The members a definition declares that are input (neither `@type` nor read-only). */
export function inputMembers(document: unknown, definition: string): string[] {
  const shape = shapeOf(document, [definitionRef(definition)]);
  return [...shape.properties.entries()]
    .filter(([member, schemas]) => member !== "@type" && !schemas.some((schema) => resolveNode(document, schema)?.readOnly === true))
    .map(([member]) => member);
}

/**
 * The form schema for some members of a definition only, such as those of an extension that a screen made for the
 * object does not know. Required stays required. Undefined when none of the members is in the definition.
 */
export function formSchemaForMembers(
  document: unknown,
  definition: string,
  members: readonly string[],
  options: FormSchemaOptions = {},
): SchemaNode | undefined {
  const shape = shapeOf(document, [definitionRef(definition)]);
  const properties: SchemaNode = {};
  for (const member of members) {
    const schemas = shape.properties.get(member);
    if (!schemas || schemas.length === 0) continue;
    const merged = schemas.length === 1 ? structuredClone(schemas[0]) : { allOf: structuredClone(schemas) };
    properties[member] = merged;
  }
  if (Object.keys(properties).length === 0) return undefined;
  const root: SchemaNode = {
    $defs: definitionsOf(document),
    type: "object",
    properties,
    required: members.filter((member) => shape.required.has(member) && member in properties),
  };
  const copy = structuredClone(root);
  prepare(copy, options);
  return copy;
}

const isEmptyObject = (value: unknown) => isJsonObject(value) && Object.keys(value).length === 0;

/** Leaves out what a form holds without a value: undefined members and objects that end up empty. */
export function pruneFormValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(pruneFormValue);
  if (!isJsonObject(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, member] of Object.entries(value)) {
    const pruned = pruneFormValue(member);
    if (pruned === undefined || isEmptyObject(pruned)) continue;
    result[key] = pruned;
  }
  return result;
}

/** The alternative of a `oneOf`/`anyOf` whose members cover those of the value; the first one otherwise. */
function chooseAlternative(document: unknown, alternatives: readonly unknown[], value: Record<string, unknown>): unknown {
  const keys = Object.keys(value).filter((key) => key !== "@type");
  const declared = value["@type"];
  return (
    alternatives.find((alternative) => typeof declared === "string" && typeConstantOf(document, [alternative]) === declared) ??
    alternatives.find((alternative) => {
      const members = shapeOf(document, [alternative]).properties;
      return keys.every((key) => members.has(key));
    }) ??
    alternatives[0]
  );
}

function complete(document: unknown, schemas: readonly unknown[], value: unknown, root: boolean): unknown {
  if (Array.isArray(value)) {
    const items = shapeOf(document, schemas).items;
    return items.length === 0 ? value : value.map((item) => complete(document, items, item, false));
  }
  if (!isJsonObject(value)) return value;
  let shape = shapeOf(document, schemas);
  let applying = [...schemas];
  for (const alternatives of shape.alternatives) {
    const chosen = chooseAlternative(document, alternatives, value);
    if (chosen !== undefined) applying = [...applying, chosen];
  }
  if (applying.length > schemas.length) shape = shapeOf(document, applying);

  const result: Record<string, unknown> = {};
  const type = typeConstantOf(document, applying);
  // An object gets its type when it holds anything, or when it is the value itself.
  if (type !== undefined && value["@type"] === undefined && (root || Object.keys(value).length > 0)) result["@type"] = type;
  for (const [key, member] of Object.entries(value)) {
    const memberSchemas = shape.properties.get(key);
    result[key] = memberSchemas ? complete(document, memberSchemas, member, false) : member;
  }
  return result;
}

/**
 * The value to send for what a form holds: emptied members and objects left out, and `@type` written into every object
 * whose schema fixes it with `const`, the value itself included. Values the schema says nothing about stay as they are.
 */
export function completeValue(document: unknown, definition: string, formValue: unknown): unknown {
  return complete(document, [definitionRef(definition)], pruneFormValue(formValue ?? {}), true);
}

/** Like `completeValue`, for a form made with `formSchemaForMembers`: the members are those of the definition. */
export function completeMembers(document: unknown, definition: string, formValue: unknown): Record<string, unknown> {
  const pruned = pruneFormValue(formValue ?? {});
  if (!isJsonObject(pruned)) return {};
  const shape = shapeOf(document, [definitionRef(definition)]);
  const result: Record<string, unknown> = {};
  for (const [key, member] of Object.entries(pruned)) {
    const schemas = shape.properties.get(key);
    result[key] = schemas ? complete(document, schemas, member, false) : member;
  }
  return result;
}

/** One step of the way to a value inside an object: a member, or an element of an array (index from 0). */
export type LocationStep = { kind: "member"; key: string; title: string | undefined } | { kind: "element"; index: number; title: string | undefined };

/** The steps to the member an issue is about, with the schema's titles where it has them. */
export function locationOf(document: unknown, definition: string, keys: readonly string[]): LocationStep[] {
  const steps: LocationStep[] = [];
  let schemas: unknown[] = [definitionRef(definition)];
  for (const key of keys) {
    const shape = shapeOf(document, schemas);
    if (/^\d+$/.test(key) && shape.items.length > 0) {
      schemas = shape.items;
      steps.push({ kind: "element", index: Number(key), title: titleOf(document, schemas) });
      continue;
    }
    const alternatives = shape.alternatives.flat();
    const member = shape.properties.get(key) ?? shapeOf(document, alternatives).properties.get(key) ?? [];
    schemas = member;
    steps.push({ kind: "member", key, title: titleOf(document, member) });
  }
  return steps;
}

function titleOf(document: unknown, schemas: readonly unknown[]): string | undefined {
  for (const schema of schemas) {
    const direct = isJsonObject(schema) && typeof schema.title === "string" ? schema.title : undefined;
    const resolved = resolveNode(document, schema);
    const title = direct ?? (resolved && typeof resolved.title === "string" ? resolved.title : undefined);
    if (title !== undefined) return title;
  }
  return undefined;
}

/** The keys of the member an issue is about: for a missing or not allowed member, that member. */
export const issueKeys = (issue: ValidationIssue): string[] => pointerKeys(issueTarget(issue));

/**
 * The issues worth showing a person, as the reference form of the Domain Connect registry does: an `if` issue only
 * says its branch failed, and the branch's own issues are listed; a failed `oneOf`/`anyOf` also reports every
 * alternative that does not fit (`must be object`), which is noise while another issue at or below it explains the
 * failure. Issues alike are listed once.
 */
export function relevantIssues(issues: readonly ValidationIssue[]): ValidationIssue[] {
  const seen = new Set<string>();
  const unique = issues.filter((issue) => {
    const key = JSON.stringify([issue.keyword, issueTarget(issue), issue.message]);
    if (issue.keyword === "if" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const branches = new Set(unique.filter((issue) => issue.keyword === "oneOf" || issue.keyword === "anyOf").map((issue) => issue.instancePath));
  const noise = (issue: ValidationIssue) => branches.has(issue.instancePath) && ["oneOf", "anyOf", "type", "const"].includes(issue.keyword);
  const explained = new Set(
    [...branches].filter((path) =>
      unique.some((issue) => !noise(issue) && (issue.instancePath === path || issue.instancePath.startsWith(`${path}/`))),
    ),
  );
  return unique.filter((issue) => !(noise(issue) && explained.has(issue.instancePath)));
}
