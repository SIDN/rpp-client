import { isJsonObject } from "@/rpp/core/types/json";
import { isResourceType, objectTypeOf, RESOURCE_TYPES } from "@/rpp/core/types/resources";
import { describeObjectType } from "@/rpp/dynamic/objectModel";
import { BUNDLED_EXTENSIONS } from "@/rpp/extensions/ExtensionRegistry";
import type { RppExtensionModule } from "@/rpp/extensions/ExtensionModule";

/** The screens made for an object type, by `@type`; every other type the server offers has the generic screen. */
const SCREENS: Readonly<Record<string, string>> = {
  domainName: "/domains",
  contact: "/contacts",
  host: "/hosts",
  organisation: "/organisations",
  requestContact: "/request-contacts",
};

export interface ObjectLink {
  type: string;
  /** The member of the object that holds its identifier, such as `id` or `hostName`. */
  member: string;
  identifier: string;
  /** The client's route that shows the object, looking it up at once. */
  to: string;
}

/**
 * Where an object embedded in another one can be looked at, such as the planet a satellite references: worked out from
 * its `@type` and the identifier member of the type's reference view (`{type}.reference` of the Preset Schema), or of
 * the drafts for the resources the client knows. Only object types the server offers are linked; an object without its
 * identifier, or of a type with no screen, is not.
 */
export function objectLinkOf(
  value: unknown,
  context: { offered: readonly string[]; schema: unknown; modules?: readonly RppExtensionModule[] },
): ObjectLink | undefined {
  const type = objectTypeOf(value);
  if (type === undefined || !isJsonObject(value) || !context.offered.includes(type)) return undefined;
  const modules = context.modules ?? BUNDLED_EXTENSIONS;
  const known = isResourceType(type) || modules.some((module) => module.objects.includes(type));
  const member = isResourceType(type)
    ? RESOURCE_TYPES[type].identifier
    : context.schema === undefined
      ? undefined
      : describeObjectType(context.schema, type).identifierMember;
  if (member === undefined) return undefined;
  const identifier = value[member];
  if (typeof identifier !== "string" || identifier === "") return undefined;
  const screen = known ? SCREENS[type] : `/objects/${encodeURIComponent(type)}`;
  if (screen === undefined) return undefined;
  return { type, member, identifier, to: `${screen}?name=${encodeURIComponent(identifier)}&tab=info&run=1` };
}
