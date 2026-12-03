import { describe, expect, it } from "vitest";
import { emptyDraft, newCondition, type SearchDraft } from "./queryDraft";
import { filterSavedSearches, generateSearchName, loadSavedSearches, persistSavedSearches, storeSearch, uniqueName, type SavedSearch } from "./savedSearches";

const draftOf = (value: string, element = "name"): SearchDraft => {
  const base = emptyDraft("domainName");
  return { ...base, conditions: [{ ...newCondition(base), element, op: "co", value }] };
};

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe("saved searches", () => {
  it("names a search after the object and the fields used, and makes the name unique", () => {
    const draft = draftOf("shop");
    expect(generateSearchName(draft)).toBe("domainName: name co shop");
    expect(generateSearchName(emptyDraft("host"))).toBe("host: all");
    const { searches } = storeSearch([], { name: generateSearchName(draft), draft }, 20);
    expect(uniqueName(searches, "DOMAINNAME: name co shop")).toBe("domainName: name co shop (2)".replace("domainName", "DOMAINNAME"));
  });

  it("keeps newest first, replaces by name and drops the oldest over the limit", () => {
    let list: SavedSearch[] = [];
    for (const v of ["a", "b", "c"]) list = storeSearch(list, { name: v, draft: draftOf(v) }, 20).searches;
    expect(list.map((s) => s.name)).toEqual(["c", "b", "a"]);
    list = storeSearch(list, { name: "A", draft: draftOf("z") }, 20).searches;
    expect(list.map((s) => s.name)).toEqual(["A", "c", "b"]);
    const result = storeSearch(list, { name: "d", draft: draftOf("d") }, 3);
    expect(result.searches.map((s) => s.name)).toEqual(["d", "A", "c"]);
    expect(result.dropped).toBe(1);
  });

  it("round-trips through storage and leaves out invalid entries", () => {
    const storage = memory();
    const { searches } = storeSearch([], { name: "one", draft: draftOf("x") }, 20);
    persistSavedSearches(searches, storage);
    expect(loadSavedSearches(20, storage)).toEqual(searches);
    storage.setItem("rpp-client.saved-searches", JSON.stringify([...searches, { id: "bad", name: "bad", savedAt: "x", draft: { objectType: "nope" } }, 5]));
    expect(loadSavedSearches(20, storage)).toEqual(searches);
    storage.setItem("rpp-client.saved-searches", "{not json");
    expect(loadSavedSearches(20, storage)).toEqual([]);
  });

  it("filters on every keyword in name, object type and conditions, ignoring case and accents", () => {
    let list: SavedSearch[] = [];
    list = storeSearch(list, { name: "Café domains", draft: draftOf("shop") }, 20).searches;
    list = storeSearch(list, { name: "other", draft: { ...emptyDraft("host") } }, 20).searches;
    expect(filterSavedSearches(list, "").length).toBe(2);
    expect(filterSavedSearches(list, "CAFE").map((s) => s.name)).toEqual(["Café domains"]);
    expect(filterSavedSearches(list, "domainname shop").length).toBe(1);
    expect(filterSavedSearches(list, "shop host").length).toBe(0);
  });
});
