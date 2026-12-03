import { t } from "@/i18n";
import { invalidRequest } from "@/rpp/operations/paths";

/** Members an extension adds to a base object. They never replace a member of the base object. */
export type ExtensionMembers = Readonly<Record<string, unknown>>;

/** Adds extension members to a create body, refusing to overwrite a core member. */
export function withExtensionMembers<T extends object>(body: T, members: ExtensionMembers | undefined): T {
  if (!members) return body;
  const clash = Object.keys(members).find((key) => Object.hasOwn(body, key));
  if (clash !== undefined) throw invalidRequest(t("extensions.errors.memberClash", { member: clash }));
  return { ...body, ...members };
}
