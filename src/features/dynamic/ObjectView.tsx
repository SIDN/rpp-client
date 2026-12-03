import { createContext, useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import { useDiscoveryState } from "@/app/discovery-context";
import { objectLinkOf, type ObjectLink } from "@/application/dynamic/objectLinks";
import { isJsonObject } from "@/rpp/core/types/json";
import { resolveNode, shapeOf, definitionRef } from "@/rpp/schemas/schemaWalk";
import { humanizeIdentifier } from "@/lib/humanize";
import { Badge } from "@/components/ui/badge";
import { isSensitiveName } from "@/rpp/client/redaction";
import { JsonView, Secret, Timestamp } from "../shared/objectParts";
import { t } from "@/i18n";

/** Whether one of the schemas says the value is a date-time. */
function isDateTime(document: unknown, schemas: readonly unknown[]): boolean {
  return schemas.some((schema) => {
    const resolved = resolveNode(document, schema);
    return resolved?.format === "date-time" || (Array.isArray(resolved?.allOf) && isDateTime(document, resolved.allOf));
  });
}

/** Finds the link of an embedded object; none before discovery. */
const LinkContext = createContext<(value: unknown) => ObjectLink | undefined>(() => undefined);

/** `secret`: the value is inside a member that holds a secret (such as `authInfo`); its text is hidden until asked for. */
function Value({
  document,
  schemas,
  value,
  depth,
  secret = false,
}: {
  document: unknown;
  schemas: readonly unknown[];
  value: unknown;
  depth: number;
  secret?: boolean;
}) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">{t("dynamic.view.emptyList")}</span>;
    const items = shapeOf(document, schemas).items;
    return (
      <ol className="flex flex-col gap-2">
        {value.map((item, index) => (
          <li key={index} className="flex gap-2">
            <span className="text-sm text-muted-foreground tabular-nums">{index + 1}.</span>
            <div className="min-w-0 flex-1">
              <Value document={document} schemas={items} value={item} depth={depth + 1} secret={secret} />
            </div>
          </li>
        ))}
      </ol>
    );
  }
  if (isJsonObject(value)) return <Members document={document} schemas={schemas} value={value} depth={depth + 1} secret={secret} />;
  if (secret && typeof value === "string") return <Secret value={value} />;
  if (typeof value === "string" && isDateTime(document, schemas)) return <Timestamp value={value} />;
  return <code className="break-all">{typeof value === "string" ? value : JSON.stringify(value)}</code>;
}

function Members({
  document,
  schemas,
  value,
  depth,
  secret = false,
}: {
  document: unknown;
  schemas: readonly unknown[];
  value: Record<string, unknown>;
  depth: number;
  secret?: boolean;
}) {
  const shape = shapeOf(document, schemas);
  const described = schemas.length > 0 && shape.properties.size > 0;
  const entries = Object.entries(value).filter(([key]) => key !== "@type");
  const type = typeof value["@type"] === "string" ? value["@type"] : undefined;
  // An embedded object of a type the server offers leads to it, by the identifier its reference view names.
  const link = useContext(LinkContext)(depth > 0 ? value : undefined);
  return (
    <div className={depth > 0 ? "border-l-2 border-border pl-4" : undefined}>
      {type && depth > 0 && <code className="text-xs text-muted-foreground">{type}</code>}
      <dl className="divide-y divide-border">
        {entries.map(([key, member]) => {
          const memberSchemas = shape.properties.get(key) ?? [];
          return (
            <div key={key} className="grid gap-1 py-2 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-6">
              <dt className="flex flex-col">
                <span className="font-medium">{humanizeIdentifier(key)}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <code className="text-xs text-muted-foreground">{key}</code>
                  {described && memberSchemas.length === 0 && <Badge tone="warning">{t("dynamic.view.notInSchema")}</Badge>}
                </span>
              </dt>
              <dd className="min-w-0">
                {link && key === link.member ? (
                  <Link
                    to={link.to}
                    className="break-all font-mono underline decoration-primary decoration-2 underline-offset-4"
                    title={t("dynamic.view.open", {
                      type: link.type,
                      id: link.identifier,
                    })}
                  >
                    {link.identifier}
                  </Link>
                ) : (
                  <Value document={document} schemas={memberSchemas} value={member} depth={depth} secret={secret || isSensitiveName(key)} />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/**
 * An object of a type the client has no screen for, member by member as the server sent it. Labels come from the
 * identifiers; a member the read view of the schema does not declare stays visible and is marked.
 */
export function ObjectView({ document, definition, value }: { document: unknown; definition: string | undefined; value: unknown }) {
  const schemas = document !== undefined && definition !== undefined ? [definitionRef(definition)] : [];
  const discovery = useDiscoveryState();
  const offered = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot.objects : undefined;
  const linkOf = useMemo(() => (candidate: unknown) => (offered ? objectLinkOf(candidate, { offered, schema: document }) : undefined), [offered, document]);
  return (
    <LinkContext.Provider value={linkOf}>
      <div className="flex flex-col gap-4">
        {isJsonObject(value) ? (
          <Members document={document} schemas={schemas} value={value} depth={0} />
        ) : (
          <Value document={document} schemas={schemas} value={value} depth={0} />
        )}
        <JsonView label={t("dynamic.view.json")} value={value} />
      </div>
    </LinkContext.Provider>
  );
}
