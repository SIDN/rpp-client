import { isJsonObject } from "../core/types/json";

/**
 * Reading a self-contained schema document (a Preset Schema) as data: local references are followed and `allOf`
 * branches merged, so that the members of an object, their schemas and what is required can be listed. Nothing in the
 * document is run, and only references into the document itself (`#/$defs/...`) are followed.
 */
export type SchemaNode = Record<string, unknown>;

const DEFS = "#/$defs/";

export const pointerToken = (key: string) => key.replaceAll("~", "~0").replaceAll("/", "~1");
export const fromPointerToken = (token: string) => token.replaceAll("~1", "/").replaceAll("~0", "~");

/** The keys of a JSON Pointer, such as `/atmosphere/pressure`; "" is the value itself. */
export const pointerKeys = (pointer: string): string[] => (pointer === "" ? [] : pointer.slice(1).split("/").map(fromPointerToken));

export const definitionRef = (definition: string): SchemaNode => ({ $ref: `${DEFS}${pointerToken(definition)}` });

/** The name of the definition a local reference points to, if it is one. */
export function referencedDefinition(node: unknown): string | undefined {
  if (!isJsonObject(node) || typeof node.$ref !== "string" || !node.$ref.startsWith(DEFS)) return undefined;
  return fromPointerToken(node.$ref.slice(DEFS.length));
}

export function definitionsOf(document: unknown): SchemaNode {
  return isJsonObject(document) && isJsonObject(document.$defs) ? document.$defs : {};
}

/** The schema a node stands for, with a local reference followed; undefined for a reference that cannot be followed. */
export function resolveNode(document: unknown, node: unknown, seen: ReadonlySet<string> = new Set()): SchemaNode | undefined {
  if (!isJsonObject(node)) return undefined;
  const name = referencedDefinition(node);
  if (name === undefined) return node;
  if (seen.has(name)) return undefined;
  const target = resolveNode(document, definitionsOf(document)[name], new Set([...seen, name]));
  const { $ref: _ref, ...rest } = node;
  void _ref;
  return target && Object.keys(rest).length > 0 ? { allOf: [target, rest] } : target;
}

export interface ObjectShape {
  /** Every schema that applies to each declared member, in the order met. */
  properties: Map<string, SchemaNode[]>;
  required: Set<string>;
  /** Where a member was declared: the name of the definition an `allOf` branch referenced, if any. */
  declaredIn: Map<string, string>;
  /** Alternatives (`oneOf`, `anyOf`) met on the way; the value takes the shape of one of them. */
  alternatives: unknown[][];
  /** Schemas for the elements of an array. */
  items: SchemaNode[];
  /** `const` values met, such as the `@type` of an object. */
  constants: unknown[];
}

/** The members, required members and item schemas of a schema, its `allOf` branches merged. */
export function shapeOf(document: unknown, schemas: readonly unknown[]): ObjectShape {
  const shape: ObjectShape = { properties: new Map(), required: new Set(), declaredIn: new Map(), alternatives: [], items: [], constants: [] };
  const visit = (node: unknown, seen: ReadonlySet<string>, origin: string | undefined) => {
    const name = referencedDefinition(node);
    const nextSeen = name === undefined ? seen : new Set([...seen, name]);
    const schema = resolveNode(document, node, seen);
    if (!schema) return;
    const from = name ?? origin;
    if (isJsonObject(schema.properties)) {
      for (const [key, value] of Object.entries(schema.properties)) {
        if (!isJsonObject(value)) continue;
        shape.properties.set(key, [...(shape.properties.get(key) ?? []), value]);
        if (from !== undefined && !shape.declaredIn.has(key)) shape.declaredIn.set(key, from);
      }
    }
    if (Array.isArray(schema.required)) for (const key of schema.required) if (typeof key === "string") shape.required.add(key);
    if (isJsonObject(schema.items)) shape.items.push(schema.items);
    if ("const" in schema) shape.constants.push(schema.const);
    for (const keyword of ["oneOf", "anyOf"] as const) {
      const list = schema[keyword];
      if (Array.isArray(list)) shape.alternatives.push(list);
    }
    if (Array.isArray(schema.allOf)) for (const branch of schema.allOf) visit(branch, nextSeen, referencedDefinition(branch) ?? from);
  };
  for (const schema of schemas) visit(schema, new Set(), undefined);
  return shape;
}

/** The `@type` a schema fixes with `const`, if it does. */
export function typeConstantOf(document: unknown, schemas: readonly unknown[]): string | undefined {
  const shape = shapeOf(document, schemas);
  for (const schema of shape.properties.get("@type") ?? []) {
    const resolved = resolveNode(document, schema);
    if (resolved && typeof resolved.const === "string") return resolved.const;
  }
  return undefined;
}
