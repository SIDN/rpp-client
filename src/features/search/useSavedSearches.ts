import { useCallback, useState } from "react";
import { useSettings } from "@/app/settings-context";
import { loadSavedSearches, persistSavedSearches, removeSearch, storeSearch, type SavedSearch } from "@/application/search/savedSearches";
import type { SearchDraft } from "@/application/search/queryDraft";

/** The saved searches of this browser. Persisted on every change; the limit setting applies when saving and loading. */
export function useSavedSearches() {
  const { settings } = useSettings();
  const limit = settings.savedSearchLimit;
  const [searches, setSearches] = useState<SavedSearch[]>(() => loadSavedSearches(limit));

  const save = useCallback(
    (name: string, draft: SearchDraft) => {
      const result = storeSearch(searches, { name, draft }, limit);
      setSearches(result.searches);
      persistSavedSearches(result.searches);
      return result;
    },
    [searches, limit],
  );
  const remove = useCallback(
    (id: string) => {
      const next = removeSearch(searches, id);
      setSearches(next);
      persistSavedSearches(next);
    },
    [searches],
  );
  return { searches, save, remove };
}
