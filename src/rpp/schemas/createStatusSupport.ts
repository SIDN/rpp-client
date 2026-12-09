import { clientLabelsOf, type CreateStatusObject } from "@/rpp/core/status/createStatus";
import { definitionMembers, definitionPropertySchemas } from "./projection";
import { resolveNode, shapeOf } from "./schemaWalk";

/** Whether a create request for the object may carry statuses, as the Preset Schema in use says. */
export type CreateStatusSupport =
  | { status: "unknown" }
  | { status: "unavailable" }
  | { status: "available"; labels: readonly string[] };

/** The `label` values the schema allows for the statuses of the create view, when it lists them. */
function labelsOfSchema(document: unknown, definition: string): string[] | undefined {
  const property = definitionPropertySchemas(document, definition).get("status") ?? [];
  const items = shapeOf(document, property).items;
  const labels = shapeOf(document, items).properties.get("label") ?? [];
  for (const schema of labels) {
    const resolved = resolveNode(document, schema);
    if (resolved && Array.isArray(resolved.enum)) return resolved.enum.filter((value): value is string => typeof value === "string");
  }
  return undefined;
}

/**
 * Statuses are offered only where `{object}.create` declares `status`. The labels are the client-settable ones of the data
 * objects draft, narrowed to what the schema lists; a label only the schema knows is not offered.
 */
export function createStatusSupport(document: unknown, object: CreateStatusObject): CreateStatusSupport {
  if (document === undefined || document === null) return { status: "unknown" };
  const definition = `${object}.create`;
  if (!definitionMembers(document, definition).includes("status")) return { status: "unavailable" };
  const listed = labelsOfSchema(document, definition);
  const labels = clientLabelsOf(object).filter((label) => listed === undefined || listed.includes(label));
  return { status: "available", labels };
}
