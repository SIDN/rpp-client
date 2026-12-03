import type { PatchOperation } from "@/rpp/operations/patch";

const pointerOf = (member: string) => `/${member.replaceAll("~", "~0").replaceAll("/", "~1")}`;

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => same(item, b[index]));
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => same(left[key], right[key]));
}

/**
 * The patch operations (json §5.2) that turn the members of an object as loaded into the members as edited, member by
 * member: `add` for one the object did not have, `remove` for one emptied, `replace` for one changed. Only `members`
 * are compared; both sides are expected in the same form (as a generated form completes them).
 */
export function memberPatch(before: Readonly<Record<string, unknown>>, after: Readonly<Record<string, unknown>>, members: readonly string[]): PatchOperation[] {
  const operations: PatchOperation[] = [];
  for (const member of members) {
    const had = Object.hasOwn(before, member);
    const has = Object.hasOwn(after, member);
    if (!had && !has) continue;
    const path = pointerOf(member);
    if (!has) operations.push({ op: "remove", path });
    else if (!had) operations.push({ op: "add", path, value: after[member] });
    else if (!same(before[member], after[member])) operations.push({ op: "replace", path, value: after[member] });
  }
  return operations;
}
