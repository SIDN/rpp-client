import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { viewOf } from "@/application/messages/messages";
import { isSynthetic } from "@/application/messages/synthesize";
import { useSettings } from "@/app/settings-context";
import { Nothing } from "@/components/common/definition";
import { OriginBadge } from "@/components/common/OriginBadge";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/dateTime";
import type { Message } from "@/rpp/core/types/objects";
import { extensionDefinitionOf } from "@/rpp/dynamic/objectModel";

export interface MessageRow {
  message: Message;
  /** Set for a message the client keeps a copy of after it was acknowledged. */
  acknowledgedAt?: string;
}

export interface RowSelection {
  checked: ReadonlySet<string>;
  onChange(checked: ReadonlySet<string>): void;
}

/** The messages as a table; with `selection`, a checkbox for each message still on the server, and one for all of them. */
export function MessageTable({
  rows,
  selected,
  onSelect,
  selection,
  document,
  described,
}: {
  rows: readonly MessageRow[];
  selected: string | undefined;
  onSelect(id: string): void;
  selection?: RowSelection;
  /** The Preset Schema, for the types an extension defines. */
  document: unknown;
  described: ReadonlySet<string>;
}) {
  const { settings } = useSettings();
  const selectable = rows.filter((row) => row.acknowledgedAt === undefined).map((row) => viewOf(row.message).id);
  const checkedCount = selection ? selectable.filter((id) => selection.checked.has(id)).length : 0;
  const all = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (all.current) all.current.indeterminate = checkedCount > 0 && checkedCount < selectable.length;
  });

  const toggle = (id: string, on: boolean) => {
    if (!selection) return;
    const next = new Set(selection.checked);
    if (on) next.add(id);
    else next.delete(id);
    selection.onChange(next);
  };

  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <caption className="sr-only">{t("messages.table.caption")}</caption>
        <thead className="bg-muted/50 text-left">
          <tr>
            {selection && (
              <th scope="col" className="w-8 px-3 py-2">
                <input
                  ref={all}
                  type="checkbox"
                  aria-label={t("messages.bulk.selectAll")}
                  checked={selectable.length > 0 && checkedCount === selectable.length}
                  disabled={selectable.length === 0}
                  onChange={(event) => selection.onChange(new Set(event.target.checked ? selectable : []))}
                />
              </th>
            )}
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.message")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.type")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.about")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.created")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.status")}</th>
            <th scope="col" className="px-3 py-2 font-medium">{t("messages.table.summary")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(({ message, acknowledgedAt }) => {
            const view = viewOf(message);
            const bySchema = !view.known && described.has(view.type);
            return (
              <tr
                key={view.id}
                aria-selected={view.id === selected}
                onClick={() => onSelect(view.id)}
                className={`cursor-pointer align-top hover:bg-muted/40 ${view.id === selected ? "bg-muted/60" : ""}`}
              >
                {selection && (
                  <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={t("messages.bulk.selectOne", { id: view.id })}
                      checked={acknowledgedAt === undefined && selection.checked.has(view.id)}
                      disabled={acknowledgedAt !== undefined}
                      onChange={(event) => toggle(view.id, event.target.checked)}
                    />
                  </td>
                )}
                <td className="px-3 py-2">
                  <button
                    type="button"
                    aria-label={t("messages.action.detailsOf", { id: view.id })}
                    aria-pressed={view.id === selected}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(view.id);
                    }}
                    className="font-mono underline-offset-2 hover:underline focus-visible:outline-accent"
                  >
                    {view.id}
                  </button>
                  {isSynthetic(message) && (
                    <Badge tone="warning" className="ml-2">
                      {t("messages.synthetic.badge")}
                    </Badge>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Badge tone={view.known || bySchema ? "neutral" : "warning"}>{view.typeLabel}</Badge>
                    <OriginBadge compact member={false} origin={extensionDefinitionOf(document, view.type)} />
                  </span>
                </td>
                <td className="px-3 py-2">
                  {view.objectId ? (
                    <span className="flex flex-col">
                      <code className="break-all">{view.objectId}</code>
                      {view.objectType && <span className="text-xs text-muted-foreground">{view.objectType}</span>}
                    </span>
                  ) : (
                    <Nothing>–</Nothing>
                  )}
                </td>
                <td className="px-3 py-2">{view.createdAt ? <time dateTime={view.createdAt} title={view.createdAt}>{formatDateTime(view.createdAt, settings.timeDisplay)}</time> : <Nothing>–</Nothing>}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-col items-start gap-1">
                    {view.status ? <code>{view.status}</code> : <Nothing>–</Nothing>}
                    {acknowledgedAt !== undefined && <Badge tone="neutral">{t("messages.bulk.acknowledgedBadge")}</Badge>}
                  </span>
                </td>
                <td className="px-3 py-2">{bySchema ? <Nothing>{t("messages.summary.schemaType")}</Nothing> : view.summary}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
