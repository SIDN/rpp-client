import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { EmptyState, PageHeader, Section } from "@/components/common/layout";
import { Field, Input, Select } from "@/components/ui/field";
import { t } from "@/i18n";
import { INTERNET_DRAFTS, OTHER_STANDARDS, REFERENCES_CHECKED, RFCS, RPP_DRAFTS } from "./references";
import type { Reference, RppDraft } from "./types";

const DRAFTS: readonly RppDraft[] = ["core", "dataObjects", "json"];

const GROUPS = [
  { id: "rpp", references: RPP_DRAFTS },
  { id: "rfc", references: RFCS },
  { id: "draft", references: INTERNET_DRAFTS },
  { id: "other", references: OTHER_STANDARDS },
] as const;

const TOTAL = GROUPS.reduce((sum, group) => sum + group.references.length, 0);

function matches(reference: Reference, text: string, draft: RppDraft | "all"): boolean {
  if (draft !== "all" && !reference.citedBy.some((citation) => citation.draft === draft)) return false;
  const needle = text.trim().toLowerCase();
  if (!needle) return true;
  const compact = needle.replace(/\s+/g, "");
  return [reference.label, reference.title, reference.publisher ?? ""].some(
    (value) => value.toLowerCase().includes(needle) || value.toLowerCase().replace(/\s+/g, "").includes(compact),
  );
}

function Drafts({ reference, normative }: { reference: Reference; normative: boolean }) {
  const drafts = reference.citedBy.filter((citation) => citation.normative === normative).map((citation) => t(`references.draft.${citation.draft}`));
  return drafts.length ? <>{drafts.join(", ")}</> : <span className="text-muted-foreground">-</span>;
}

function ReferenceTable({ caption, references }: { caption: string; references: readonly Reference[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/50 text-left">
          <tr>
            <th scope="col" className="w-60 px-3 py-2 font-medium">{t("references.table.document")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("references.table.title")}</th>
            <th scope="col" className="w-36 px-3 py-2 font-medium">{t("references.table.normative")}</th>
            <th scope="col" className="w-36 px-3 py-2 font-medium">{t("references.table.informative")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {references.map((reference) => (
            <tr key={reference.id} className="align-top">
              <th scope="row" className="px-3 py-2.5 text-left font-semibold">
                <span className="break-words">{reference.label}</span>
                {reference.publisher && <span className="block font-normal text-muted-foreground">{reference.publisher}</span>}
              </th>
              <td className="px-3 py-2.5">
                <a href={reference.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 underline underline-offset-2 hover:text-primary">
                  <span>{reference.title}</span>
                  <ExternalLink aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  <span className="sr-only">{t("references.newTab")}</span>
                </a>
                {reference.citedBy.length === 0 && <span className="mt-0.5 block text-muted-foreground">{t("references.notCited")}</span>}
              </td>
              <td className="px-3 py-2.5"><Drafts reference={reference} normative /></td>
              <td className="px-3 py-2.5"><Drafts reference={reference} normative={false} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The documents the RPP drafts cite, grouped by who publishes them, each linked to its source. */
export function ReferencesPage() {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<RppDraft | "all">("all");
  const groups = GROUPS.map((group) => ({ ...group, references: group.references.filter((reference) => matches(reference, text, draft)) }));
  const shown = groups.reduce((sum, group) => sum + group.references.length, 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t("references.title")} description={t("references.description")} />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <Field label={t("references.filter.label")} className="w-72">
            {(control) => <Input {...control} type="search" value={text} placeholder={t("references.filter.placeholder")} onChange={(event) => setText(event.target.value)} />}
          </Field>
          <Field label={t("references.filter.draft")} className="w-52">
            {(control) => (
              <Select {...control} value={draft} onChange={(event) => setDraft(event.target.value as RppDraft | "all")}>
                <option value="all">{t("references.filter.all")}</option>
                {DRAFTS.map((value) => (
                  <option key={value} value={value}>
                    {t(`references.draft.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {t("references.count", { shown, total: TOTAL })} {t("references.checked", { date: REFERENCES_CHECKED })}
        </p>
      </div>
      {shown === 0 ? (
        <EmptyState title={t("references.empty.title")}>{t("references.empty.description")}</EmptyState>
      ) : (
        groups
          .filter((group) => group.references.length > 0)
          .map((group) => (
            <Section key={group.id} id={`references-${group.id}`} title={t(`references.group.${group.id}.title`)} description={t(`references.group.${group.id}.description`)}>
              <ReferenceTable caption={t(`references.group.${group.id}.title`)} references={group.references} />
            </Section>
          ))
      )}
    </div>
  );
}
