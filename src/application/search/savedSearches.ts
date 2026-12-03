import { isJsonObject } from "@/rpp/core/types/json";
import { SEARCHABLE_OBJECT_TYPES } from "@/rpp/query/searchable";
import { buildQueryObject, type SearchDraft } from "./queryDraft";

/** A search the person kept: the form as it was, so loading it restores the form and it stays editable. Nothing of a server or credentials is in it. */
export interface SavedSearch {
  id: string;
  name: string;
  savedAt: string;
  draft: SearchDraft;
}

export const SAVED_SEARCH_NAME_MAX = 60;
export const SAVED_SEARCH_LIMIT = { min: 1, max: 100, default: 20 } as const;

const STORAGE_KEY = "rpp-client.saved-searches";

export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

const fit = (text: string) => (text.length > SAVED_SEARCH_NAME_MAX ? `${text.slice(0, SAVED_SEARCH_NAME_MAX - 1)}…` : text);

/** A name from the object and the fields used, such as `domainName: name co "shop", status eq ok`. */
export function generateSearchName(draft: SearchDraft): string {
  const used = draft.conditions.map((condition) => {
    const value = condition.value.trim();
    return `${condition.negate ? "not " : ""}${condition.element} ${condition.op}${value === "" ? "" : ` ${/\s/.test(value) ? JSON.stringify(value) : value}`}`;
  });
  return fit(`${draft.objectType}: ${used.length === 0 ? "all" : used.join(", ")}`);
}

/** The name, or the name with the first free number after it, when it is taken. */
export function uniqueName(searches: readonly SavedSearch[], name: string): string {
  const base = fit(name.trim());
  const taken = (candidate: string) => searches.some((known) => sameName(known.name, candidate));
  if (!taken(base)) return base;
  for (let n = 2; ; n += 1) {
    const suffix = ` (${n})`;
    const candidate = `${base.slice(0, SAVED_SEARCH_NAME_MAX - suffix.length)}${suffix}`;
    if (!taken(candidate)) return candidate;
  }
}

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

function parseDraft(value: unknown): SearchDraft | undefined {
  if (!isJsonObject(value)) return undefined;
  const { objectType, combinator, conditions, sort, limit, includeElements } = value;
  if (typeof objectType !== "string" || !(SEARCHABLE_OBJECT_TYPES as readonly string[]).includes(objectType)) return undefined;
  if (combinator !== "and" && combinator !== "or") return undefined;
  if (typeof limit !== "string" || !isStringList(includeElements) || !Array.isArray(conditions) || !Array.isArray(sort)) return undefined;
  const okConditions = conditions.every(
    (item) => isJsonObject(item) && typeof item.id === "string" && typeof item.element === "string" && typeof item.op === "string" && typeof item.value === "string" && typeof item.negate === "boolean",
  );
  const okSort = sort.every((item) => isJsonObject(item) && typeof item.id === "string" && typeof item.element === "string" && (item.direction === "asc" || item.direction === "desc"));
  if (!okConditions || !okSort) return undefined;
  const draft = value as unknown as SearchDraft;
  return buildQueryObject(draft).problems.length === 0 ? draft : undefined;
}

/** The oldest entries go first when there are more than `limit`. Entries are kept newest first. */
export const trimToLimit = (searches: readonly SavedSearch[], limit: number): SavedSearch[] => searches.slice(0, limit);

/** The stored searches, newest first. An entry that is not a saved search, or whose form no longer passes the checks, is left out. */
export function loadSavedSearches(limit: number, storage: Pick<Storage, "getItem"> = localStorage): SavedSearch[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const found: SavedSearch[] = [];
    for (const entry of parsed as unknown[]) {
      if (!isJsonObject(entry) || typeof entry.id !== "string" || typeof entry.name !== "string" || typeof entry.savedAt !== "string") continue;
      const name = entry.name.trim();
      const draft = parseDraft(entry.draft);
      if (name === "" || name.length > SAVED_SEARCH_NAME_MAX || !draft) continue;
      if (found.some((known) => known.id === entry.id || sameName(known.name, name))) continue;
      found.push({ id: entry.id, name, savedAt: entry.savedAt, draft });
    }
    return trimToLimit(found, limit);
  } catch {
    return [];
  }
}

export function persistSavedSearches(searches: readonly SavedSearch[], storage: Pick<Storage, "setItem"> = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(searches));
  } catch {
    // Storage can be unavailable or full; the searches still work until the page is reloaded.
  }
}

const newId = () => `ss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Keeps a search under its name, newest first. A search of that name is replaced. `dropped` is how many of the oldest
 * were dropped because of the limit.
 */
export function storeSearch(
  searches: readonly SavedSearch[],
  entry: { name: string; draft: SearchDraft },
  limit: number,
  now: Date = new Date(),
): { searches: SavedSearch[]; saved: SavedSearch; dropped: number } {
  const name = fit(entry.name.trim());
  const saved: SavedSearch = { id: newId(), name, savedAt: now.toISOString(), draft: entry.draft };
  const all = [saved, ...searches.filter((known) => !sameName(known.name, name))];
  const kept = trimToLimit(all, limit);
  return { searches: kept, saved, dropped: all.length - kept.length };
}

export const removeSearch = (searches: readonly SavedSearch[], id: string): SavedSearch[] => searches.filter((known) => known.id !== id);

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Searches in which every word of `keyword` is in the name, the object type, or a condition's element, operator or value. */
export function filterSavedSearches(searches: readonly SavedSearch[], keyword: string): SavedSearch[] {
  const words = fold(keyword).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...searches];
  return searches.filter((search) => {
    const text = fold([search.name, search.draft.objectType, ...search.draft.conditions.flatMap((c) => [c.element, c.op, c.value])].join(" "));
    return words.every((word) => text.includes(word));
  });
}
