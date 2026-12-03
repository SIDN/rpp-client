import { t } from "@/i18n";
import type { VersionedReference } from "@/rpp/discovery/capability-types";
import { rawEntryOf, type EntryKind } from "@/rpp/discovery/rawEntries";

/** The JSON the server gave for one profile, preset or extension, collapsed until asked for. */
export function EntryJson({ raw, kind, reference }: { raw: unknown; kind: EntryKind; reference: VersionedReference }) {
  const entry = rawEntryOf(raw, kind, reference);
  if (entry === undefined) return null;
  const label = t("capabilities.entryJson.ariaLabel", { kind: t(`capabilities.entryJson.${kind}`), reference: `${reference.id} ${reference.version}` });
  return (
    <details className="rounded-md border border-border">
      <summary className="cursor-pointer px-3 py-1 text-sm font-medium">{t("capabilities.entryJson.show")}</summary>
      <pre tabIndex={0} aria-label={label} className="max-h-80 overflow-auto border-t border-border p-3 font-mono text-xs">
        {JSON.stringify(entry, null, 2)}
      </pre>
    </details>
  );
}
