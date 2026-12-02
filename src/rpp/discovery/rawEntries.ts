import type { VersionedReference } from "./capability-types";

export type EntryKind = "profile" | "preset" | "extension";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const matches = (entry: unknown, reference: VersionedReference): boolean =>
  isObject(entry) && entry.id === reference.id && entry.version === reference.version;

const listOf = (object: Record<string, unknown>, key: string): unknown[] => {
  const value = object[key];
  return Array.isArray(value) ? value : [];
};

/**
 * The member of the discovery document as received for a profile, preset or extension, found by identifier and version.
 * Extensions are looked up in the document's list first, then in the lists of its presets. Undefined when not present.
 */
export function rawEntryOf(raw: unknown, kind: EntryKind, reference: VersionedReference): unknown {
  if (!isObject(raw)) return undefined;
  const key = kind === "profile" ? "profiles" : kind === "preset" ? "presets" : "extensions";
  const direct = listOf(raw, key).find((entry) => matches(entry, reference));
  if (direct !== undefined || kind !== "extension") return direct;
  for (const preset of listOf(raw, "presets")) {
    if (!isObject(preset)) continue;
    const nested = listOf(preset, "extensions").find((entry) => matches(entry, reference));
    if (nested !== undefined) return nested;
  }
  return undefined;
}
