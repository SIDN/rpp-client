import { useEffect, useState } from "react";
import { Callout } from "@/components/ui/callout";
import { t } from "@/i18n";
import type { RppExtensionModule } from "@/rpp/extensions/ExtensionModule";
import { fetchExtensionSchema, type ExtensionSchemaResult } from "@/rpp/extensions/fetchExtensionSchema";

type Load = { readonly status: "idle" } | ExtensionSchemaResult;

/** The JSON Schema of a bundled extension, downloaded from its published address once the section is opened. */
export function ExtensionSchemaJson({ module }: { module: RppExtensionModule }) {
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ status: "idle" });

  useEffect(() => {
    if (!open || load.status !== "idle") return;
    const controller = new AbortController();
    fetchExtensionSchema(module.schemaId, controller.signal).then(setLoad, () => undefined);
    return () => controller.abort();
  }, [open, module.schemaId, load.status]);

  return (
    <details className="rounded-md border border-border" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer px-3 py-1 text-sm font-medium">{t("capabilities.client.showSchema")}</summary>
      <div className="border-t border-border p-3">
        {open && load.status === "idle" && <p role="status">{t("capabilities.client.schemaLoading")}</p>}
        {load.status === "failed" && (
          <Callout tone="warning" title={t("capabilities.client.schemaFailed")}>
            {load.reason}
            {load.url && <code className="mt-1 block break-all">{load.url}</code>}
          </Callout>
        )}
        {load.status === "loaded" && (
          <>
            <p className="mb-2 text-xs text-muted-foreground">
              {t("capabilities.client.schemaSource")} <code className="break-all">{load.url}</code>
            </p>
            <pre
              tabIndex={0}
              aria-label={t("capabilities.client.schemaAriaLabel", { name: module.displayName })}
              className="max-h-[32rem] overflow-auto font-mono text-xs"
            >
              {JSON.stringify(load.document, null, 2)}
            </pre>
          </>
        )}
      </div>
    </details>
  );
}
