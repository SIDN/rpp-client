import { createContext, useContext, useMemo } from "react";
import { Link } from "react-router-dom";
import { useDiscoveryState } from "@/app/discovery-context";
import { objectLinkOf, type ObjectLink } from "@/application/dynamic/objectLinks";
import { isJsonObject } from "@/rpp/core/types/json";
import { resolveNode, shapeOf, definitionRef } from "@/rpp/schemas/schemaWalk";
import { readDefinitionOf } from "@/rpp/dynamic/objectModel";
import { memberOrigins } from "@/rpp/schemas/formSchema";
import { OriginBadge } from "@/components/common/OriginBadge";
import { usePresetSchema } from "../shared/presetSchema";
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

/** How embedded objects link to their screens: by the object types of discovery and the schema's reference views. */
function useLinkOf(document: unknown) {
  const discovery = useDiscoveryState();
  const offered = discovery.status === "ready" || discovery.status === "partial" ? discovery.snapshot.objects : undefined;
  return useMemo(() => (candidate: unknown) => (offered ? objectLinkOf(candidate, { offered, schema: document }) : undefined), [offered, document]);
}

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
  const linkOf = useLinkOf(document);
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

/**
 * Members of an object that its screen does not model, such as those an extension adds: rows of the screen's own
 * definition list, each labelled like the others and marked with the extension's definition it comes from. The values
 * are shown as the read view of the object's type in the Preset Schema describes them (dates, nested objects and lists,
 * links to embedded objects, hidden secrets). Without a schema, or for a type it does not define, they are shown as
 * received; a member the read view does not declare is marked.
 */
export function MemberRows({ type, members }: { type: string | undefined; members: readonly (readonly [string, unknown])[] }) {
  const { query } = usePresetSchema(members.length > 0);
  const document = query.data?.document;
  const definition = readDefinitionOf(document, type);
  const linkOf = useLinkOf(document);
  const shape = shapeOf(document, definition === undefined ? [] : [definitionRef(definition)]);
  const origins = definition === undefined ? new Map<string, string>() : memberOrigins(document, definition);
  // A type an extension defines as a whole (such as `ext.verification.domainStatusMessage`) has all its members from it.
  const originOf = (member: string) => origins.get(member) ?? (definition?.startsWith("ext.") && member !== "@type" ? definition : undefined);
  return (
    <LinkContext.Provider value={linkOf}>
      {members.map(([key, member]) => {
        const memberSchemas = shape.properties.get(key) ?? [];
        return (
          <div key={key} className="grid gap-1 py-3 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6">
            <dt className="flex flex-col items-start gap-1">
              <span className="font-medium">{humanizeIdentifier(key)}</span>
              <code className="text-xs text-muted-foreground">{key}</code>
              <OriginBadge origin={originOf(key)} />
              {definition !== undefined && memberSchemas.length === 0 && <Badge tone="warning">{t("dynamic.view.notInSchema")}</Badge>}
            </dt>
            <dd className="min-w-0 break-words">
              <Value document={document} schemas={memberSchemas} value={member} depth={0} secret={isSensitiveName(key)} />
            </dd>
          </div>
        );
      })}
    </LinkContext.Provider>
  );
}
