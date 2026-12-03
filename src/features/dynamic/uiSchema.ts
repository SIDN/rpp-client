import type { UiSchema } from "@rjsf/utils";
import { memberOrigins } from "@/rpp/schemas/formSchema";

/** The `ui:options` key that names the definition a member comes from. */
export const ORIGIN_OPTION = "rppOrigin";

/** The `ui:options` that mark the members an extension's branch of the definition adds. */
export function originUiSchema(document: unknown, definition: string): UiSchema {
  const ui: UiSchema = {};
  for (const [member, origin] of memberOrigins(document, definition)) ui[member] = { "ui:options": { [ORIGIN_OPTION]: origin } };
  return ui;
}
