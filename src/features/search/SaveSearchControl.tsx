import { useState } from "react";
import { Save } from "lucide-react";
import { useSettings } from "@/app/settings-context";
import { generateSearchName, SAVED_SEARCH_NAME_MAX, sameName, type SavedSearch } from "@/application/search/savedSearches";
import type { SearchDraft } from "@/application/search/queryDraft";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Input } from "@/components/ui/field";
import { t } from "@/i18n";

/** Asks for a name, pre-filled from the object and fields used, and keeps the search under it. */
export function SaveSearchControl({
  draft,
  disabled,
  existing,
  onSave,
}: {
  draft: SearchDraft;
  disabled: boolean;
  existing: readonly SavedSearch[];
  onSave(name: string): { saved: SavedSearch; dropped: number };
}) {
  const { settings } = useSettings();
  const [name, setName] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const open = name !== undefined;
  const trimmed = (name ?? "").trim();
  const replaces = open && existing.some((known) => sameName(known.name, trimmed));

  return (
    <div className="flex flex-col gap-3">
      {!open && (
        <div>
          <Button variant="secondary" disabled={disabled} onClick={() => { setNotice(undefined); setName(generateSearchName(draft)); }}>
            <Save aria-hidden />
            {t("search.saved.save")}
          </Button>
        </div>
      )}
      {open && (
        <div role="group" aria-label={t("search.saved.save")} className="flex max-w-xl flex-col gap-3">
          <Field label={t("search.saved.nameLabel")} hint={t("search.saved.nameHint", { max: SAVED_SEARCH_NAME_MAX })} error={trimmed === "" ? t("search.saved.nameRequired") : undefined}>
            {(control) => <Input {...control} maxLength={SAVED_SEARCH_NAME_MAX} value={name} onChange={(event) => setName(event.target.value)} />}
          </Field>
          {replaces && <p className="text-sm text-muted-foreground">{t("search.saved.exists", { name: trimmed })}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={trimmed === ""}
              onClick={() => {
                const { saved, dropped } = onSave(trimmed);
                setNotice(`${t("search.saved.saved", { name: saved.name })}${dropped > 0 ? ` ${t("search.saved.dropped", { limit: settings.savedSearchLimit, count: dropped })}` : ""}`);
                setName(undefined);
              }}
            >
              {t("search.saved.confirmSave")}
            </Button>
            <Button variant="secondary" onClick={() => setName(undefined)}>
              {t("search.saved.cancel")}
            </Button>
          </div>
        </div>
      )}
      <div role="status">{notice && <Callout tone="success" title={notice} />}</div>
    </div>
  );
}
