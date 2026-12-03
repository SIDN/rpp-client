import { useId, useState } from "react";
import { Play, Trash2, Upload } from "lucide-react";
import { useSettings } from "@/app/settings-context";
import { filterSavedSearches, type SavedSearch } from "@/application/search/savedSearches";
import { EmptyState } from "@/components/common/layout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { formatDateTime } from "@/lib/dateTime";
import { t } from "@/i18n";

/** The searches kept in this browser, with a keyword filter. Run and Load hand the search back to the Search tab. */
export function SavedSearchesPanel({
  searches,
  onRun,
  onLoad,
  onDelete,
}: {
  searches: readonly SavedSearch[];
  onRun(search: SavedSearch): void;
  onLoad(search: SavedSearch): void;
  onDelete(id: string): void;
}) {
  const { settings } = useSettings();
  const id = useId();
  const [keyword, setKeyword] = useState("");
  const [confirming, setConfirming] = useState<string>();
  const shown = filterSavedSearches(searches, keyword);
  const asking = searches.find((search) => search.id === confirming);

  return (
    <div className="flex flex-col gap-4">
      <Field label={t("search.saved.filterLabel")} hint={t("search.saved.filterHint")} className="max-w-md">
        {(control) => <Input {...control} type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} />}
      </Field>
      {searches.length === 0 ? (
        <EmptyState title={t("search.saved.empty")} />
      ) : (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            {t("search.saved.count", { shown: shown.length, total: searches.length })}
          </p>
          {shown.length === 0 && <p className="text-sm">{t("search.saved.noMatch", { keyword: keyword.trim() })}</p>}
          <ul className="flex flex-col gap-2">
            {shown.map((search) => (
              <li key={search.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium">{search.name}</p>
                  <p className="text-sm text-muted-foreground">{t("search.saved.savedOn", { date: formatDateTime(search.savedAt, settings.timeDisplay) })}</p>
                </div>
                <Button size="sm" aria-label={t("search.saved.runLabel", { name: search.name })} onClick={() => onRun(search)}>
                  <Play aria-hidden />
                  {t("search.saved.run")}
                </Button>
                <Button variant="secondary" size="sm" aria-label={t("search.saved.loadLabel", { name: search.name })} onClick={() => onLoad(search)}>
                  <Upload aria-hidden />
                  {t("search.saved.load")}
                </Button>
                <Button variant="ghost" size="sm" aria-label={t("search.saved.deleteLabel", { name: search.name })} onClick={() => setConfirming(search.id)}>
                  <Trash2 aria-hidden />
                  {t("search.saved.delete")}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {asking && (
        <div role="group" aria-labelledby={`${id}-confirm`} className="flex max-w-xl flex-col gap-3 rounded-md border-2 border-danger bg-background p-4">
          <h4 id={`${id}-confirm`} className="font-semibold">
            {t("search.saved.confirmDelete", { name: asking.name })}
          </h4>
          <p className="text-sm">{t("search.saved.deleteExplanation")}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(undefined);
                onDelete(asking.id);
              }}
            >
              {t("search.saved.confirmDeleteButton")}
            </Button>
            <Button variant="secondary" onClick={() => setConfirming(undefined)}>
              {t("search.saved.cancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
