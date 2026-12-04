import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { PageHeader, Section } from "@/components/common/layout";
import { NotConnected } from "@/components/common/NotConnected";
import { DefinitionList, DefinitionRow, Nothing } from "@/components/common/definition";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { buttonVariants } from "@/components/ui/button-variants";
import { t } from "@/i18n";
import { isResourceType } from "@/rpp/core/types/resources";
import type { CapabilitySnapshot, PresetCapability, VersionedReference } from "@/rpp/discovery/capability-types";
import { advertisedExtensions, extensionEffect } from "@/rpp/discovery/capabilities";
import { detectExtensions, type ExtensionAvailability } from "@/rpp/discovery/extensionDetection";
import { BUNDLED_EXTENSIONS } from "@/rpp/extensions/ExtensionRegistry";
import type { RppExtensionModule } from "@/rpp/extensions/ExtensionModule";
import { EntryJson } from "./EntryJson";
import { ExtensionSchemaJson } from "./ExtensionSchemaJson";
import { originOf } from "@/lib/origin";
import { referenceLabel, unmodelledMembers } from "./capabilityView";

const Row = DefinitionRow;
const Rows = DefinitionList;

const None = ({ children }: { children?: ReactNode }) => <Nothing>{children ?? t("connection.capability.noneListed")}</Nothing>;

function References({ items }: { items: readonly VersionedReference[] }) {
  if (items.length === 0) return <None />;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {items.map((item) => (
        <li key={referenceLabel(item)}>
          <code>{referenceLabel(item)}</code>
        </li>
      ))}
    </ul>
  );
}

export function CapabilitiesPage() {
  return (
    <>
      <ServerCapabilities />
      <ClientExtensions />
    </>
  );
}

function ServerCapabilities() {
  const discovery = useDiscoveryState();

  const header = <PageHeader title={t("capabilities.page.title")} description={t("capabilities.page.description")} />;

  if (discovery.status === "not-started") {
    return (
      <>
        {header}
        <NotConnected />
      </>
    );
  }
  if (discovery.status === "loading") {
    return (
      <>
        {header}
        <Callout tone="info" title={t("capabilities.reading")} />
      </>
    );
  }
  if (discovery.status === "failed") {
    return (
      <>
        {header}
        <Callout tone="danger" title={t("capabilities.readFailed")}>
          {discovery.error.message}
          {discovery.error.exchangeId && (
            <>
              {" "}
              {t("capabilities.exchangeRecordedLead")} <code>{discovery.error.exchangeId}</code>{t("capabilities.exchangeRecordedEnd")}
            </>
          )}
        </Callout>
        <Link to="/connection" className={buttonVariants({ variant: "secondary", className: "self-start" })}>
          {t("capabilities.goToConnection")}
        </Link>
      </>
    );
  }

  return (
    <>
      {header}
      <Document snapshot={discovery.snapshot} warnings={discovery.status === "partial" ? discovery.warnings : []} />
    </>
  );
}

/** What this client implements, kept apart from what the server advertises; shown whatever the connection state. */
function ClientExtensions() {
  return (
    <Section id="client-extensions" title={t("capabilities.client.title")} description={t("capabilities.client.description")}>
      <ul className="flex flex-col gap-6">
        {BUNDLED_EXTENSIONS.map((module) => (
          <li key={module.id}>
            <ClientExtensionEntry module={module} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ClientExtensionEntry({ module }: { module: RppExtensionModule }) {
  const added = Object.entries(module.addedMembers);
  return (
    <article aria-label={t("capabilities.client.ariaLabel", { name: module.displayName })} className="flex flex-col gap-2">
      <h3>{module.displayName}</h3>
      <Rows>
        <Row term={t("capabilities.extensions.identifier")}>
          <code className="break-all">{module.id}</code>
        </Row>
        <Row term={t("capabilities.client.versions")}>{module.supportedVersions.join(", ")}</Row>
        <Row term={t("capabilities.client.objects")}>
          {module.objects.length === 0 ? <None>{t("capabilities.client.noObjects")}</None> : module.objects.map((type, index) => (
            <span key={type}>
              {index > 0 && ", "}
              <code>{type}</code>
            </span>
          ))}
        </Row>
        <Row term={t("capabilities.client.addedMembers")}>
          {added.length === 0 ? (
            <None>{t("capabilities.client.noMembers")}</None>
          ) : (
            <ul className="flex flex-col gap-1">
              {added.map(([object, members]) => (
                <li key={object}>
                  <code>{object}</code>: {members.map((member, index) => (
                    <span key={member}>
                      {index > 0 && ", "}
                      <code>{member}</code>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Row>
        <Row term={t("capabilities.client.specification")}>
          <a href={module.specification} target="_blank" rel="noreferrer" className="break-all underline underline-offset-2">
            {module.specification}
          </a>
        </Row>
        <Row term={t("capabilities.client.schemaId")}>
          <code className="break-all">{module.schemaId}</code>
        </Row>
      </Rows>
      <ExtensionSchemaJson module={module} />
    </article>
  );
}

function Document({ snapshot, warnings }: { snapshot: CapabilitySnapshot; warnings: readonly string[] }) {
  const { session, resolvedPreset } = useConnection();
  const configuredOrigin = session ? originOf(session.profile.baseUrl) : undefined;
  const extensions = detectExtensions(advertisedExtensions(snapshot), BUNDLED_EXTENSIONS);
  const presetInEffect = resolvedPreset?.chosen;
  const others = unmodelledMembers(snapshot.raw);

  return (
    <>
      {warnings.length > 0 && (
        <Callout tone="warning" title={t("connection.capability.remarks", { count: warnings.length })}>
          <ul className="list-disc pl-5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Callout>
      )}

      <Section id="source" title={t("capabilities.source.title")} description={t("capabilities.source.description")}>
        <Rows>
          <Row term={t("capabilities.source.address")}>
            <code className="break-all">{snapshot.source.url}</code>
          </Row>
          <Row term={t("capabilities.source.read")}>{new Date(snapshot.source.retrievedAt).toLocaleString()} ({t("capabilities.source.localTime")})</Row>
          <Row term={t("capabilities.source.serverTime")}>{snapshot.serverDatetime ?? <None>{t("capabilities.notGiven")}</None>}</Row>
          <Row term={t("capabilities.source.exchange")}>
            <code>{snapshot.source.exchangeId}</code>
          </Row>
        </Rows>
      </Section>

      <Section id="server" title={t("capabilities.server.title")}>
        <Rows>
          <Row term={t("connection.capability.environment")}>
            {snapshot.environment ? `${snapshot.environment.name}, ${snapshot.environment.status}` : <None>{t("capabilities.notGiven")}</None>}
          </Row>
          <Row term={t("connection.capability.versions")}>
            {snapshot.versions.length === 0 ? (
              <None />
            ) : (
              <ul className="flex flex-col gap-1">
                {snapshot.versions.map((version) => (
                  <li key={version.version} className="flex flex-wrap items-center gap-2">
                    <span>{version.version}</span>
                    <code className="break-all">{version.baseUrl}</code>
                    {originOf(version.baseUrl) !== configuredOrigin && <Badge tone="warning">{t("capabilities.server.otherOrigin")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Row>
          <Row term={t("capabilities.server.tlds")}>{snapshot.tlds.length === 0 ? <None /> : snapshot.tlds.join(", ")}</Row>
          <Row term={t("capabilities.server.profiles")}>
            {snapshot.profiles.length === 0 ? (
              <None />
            ) : (
              <ul className="flex flex-col gap-2">
                {snapshot.profiles.map((profile) => (
                  <li key={referenceLabel(profile)} className="flex flex-col gap-1">
                    <code>{referenceLabel(profile)}</code>
                    <EntryJson raw={snapshot.raw} kind="profile" reference={profile} />
                  </li>
                ))}
              </ul>
            )}
          </Row>
        </Rows>
      </Section>

      <Section id="objects" title={t("capabilities.objects.title")} description={t("capabilities.objects.description")}>
        {snapshot.objects.length === 0 ? (
          <None />
        ) : (
          <ul className="flex flex-wrap gap-2">
            {snapshot.objects.map((type) => (
              <li key={type}>
                <ObjectBadge type={type} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section id="presets" title={t("capabilities.presets.title")} description={t("capabilities.presets.description")}>
        {snapshot.presets.length === 0 ? (
          <None />
        ) : (
          <div className="flex flex-col gap-6">
            {snapshot.presets.map((preset) => (
              <PresetEntry
                key={referenceLabel(preset)}
                preset={preset}
                raw={snapshot.raw}
                inUse={resolvedPreset.preset !== undefined && resolvedPreset.chosen === preset}
              />
            ))}
          </div>
        )}
      </Section>

      <Section
        id="extensions"
        title={t("capabilities.extensions.title")}
        description={t("capabilities.extensions.description")}
      >
        {extensions.advertised.length === 0 ? (
          <None>{t("connection.capability.noneAdvertised")}</None>
        ) : (
          <ul className="flex flex-col gap-6">
            {extensions.advertised.map((availability) => (
              <li key={referenceLabel(availability.advertised)}>
                <ExtensionEntry snapshot={snapshot} availability={availability} preset={presetInEffect} />
              </li>
            ))}
          </ul>
        )}
        {extensions.notAdvertised.length > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            {t("capabilities.extensions.localOnly")}{" "}
            {extensions.notAdvertised.map((support, index) => (
              <span key={support.id}>
                {index > 0 && ", "}
                <code>{support.id}</code> {support.supportedVersions.join(", ")}
              </span>
            ))}
          </p>
        )}
      </Section>

      <Section id="raw" title={t("capabilities.raw.title")} description={t("capabilities.raw.description")}>
        {others.length > 0 && (
          <Callout tone="info" title={t("capabilities.raw.uninterpreted")}>
            {others.map((name, index) => (
              <span key={name}>
                {index > 0 && ", "}
                <code>{name}</code>
              </span>
            ))}
          </Callout>
        )}
        <details className="rounded-md border border-border">
          <summary className="cursor-pointer px-3 py-2 font-medium">{t("capabilities.raw.showJson")}</summary>
          <pre tabIndex={0} aria-label={t("capabilities.raw.ariaLabel")} className="max-h-[32rem] overflow-auto border-t border-border p-3 font-mono text-xs">
            {JSON.stringify(snapshot.raw, null, 2)}
          </pre>
        </details>
      </Section>
    </>
  );
}

/** An object type: known when the drafts define it or a bundled extension module does. */
function ObjectBadge({ type }: { type: string }) {
  const module = isResourceType(type) ? undefined : BUNDLED_EXTENSIONS.find((candidate) => candidate.objects.includes(type));
  const known = isResourceType(type) || module !== undefined;
  const badge = (
    <Badge tone={known ? "success" : "info"} dot>
      <code>{type}</code>
      {module && <span className="font-normal">{t("capabilities.objects.ofExtension", { name: module.displayName })}</span>}
      {!known && <span className="font-normal">{t("capabilities.objects.generic")}</span>}
    </Badge>
  );
  if (known) return badge;
  // An object without a screen of its own is still usable: the generic screen builds its forms from the schema.
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {badge}
      <Link to={`/objects/${encodeURIComponent(type)}`} className="text-sm underline underline-offset-2">
        {t("capabilities.objects.openGeneric", { type })}
      </Link>
    </span>
  );
}

function clientSupportText(availability: ExtensionAvailability): string {
  switch (availability.status) {
    case "available":
      return availability.match.kind === "exact"
        ? t("capabilities.extensions.supported")
        : t("capabilities.extensions.supportedCompatible", { implemented: availability.match.implemented });
    case "version-mismatch": return t("capabilities.extensions.genericOtherVersion", { versions: availability.supportedVersions.join(", ") });
    case "unrecognized": return t("capabilities.extensions.generic");
  }
}

/**
 * Whether the server applies an extension to the requests of this client, which depends on the preset they are made
 * under. Shown for every advertised extension: one without a module of its own is still handled generically.
 */
function InEffect({ snapshot, extension, preset }: { snapshot: CapabilitySnapshot; extension: VersionedReference; preset: VersionedReference | undefined }) {
  const effect = extensionEffect(snapshot, extension, preset);
  if (effect.status === "in-effect") return <Badge tone="success" dot>{t("capabilities.extensions.inEffect")}</Badge>;
  return (
    <Badge tone="warning" dot>
      {effect.preset
        ? t("capabilities.extensions.notInPreset", { preset: referenceLabel(effect.preset) })
        : t("capabilities.extensions.noPresetInEffect")}
    </Badge>
  );
}

function ExtensionEntry({
  snapshot,
  availability,
  preset,
}: {
  snapshot: CapabilitySnapshot;
  availability: ExtensionAvailability;
  preset: VersionedReference | undefined;
}) {
  const { advertised, status } = availability;
  return (
    <article aria-label={t("capabilities.extensions.ariaLabel", { reference: referenceLabel(advertised) })} className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-center gap-2">
        <span>{advertised.name ?? advertised.id}</span>
        <Badge tone={status === "available" ? "success" : "info"}>{clientSupportText(availability)}</Badge>
        <InEffect snapshot={snapshot} extension={advertised} preset={preset} />
      </h3>
      <Rows>
        <Row term={t("capabilities.extensions.identifier")}>
          <code className="break-all">{advertised.id}</code>
        </Row>
        <Row term={t("capabilities.extensions.version")}>{advertised.version}</Row>
        <Row term={t("capabilities.extensions.address")}>{advertised.url ? <code className="break-all">{advertised.url}</code> : <None>{t("capabilities.notGiven")}</None>}</Row>
        <Row term={t("capabilities.extensions.inPresets")}>{presetsUsing(snapshot, advertised).join(", ") || <None>{t("capabilities.extensions.noneInPresets")}</None>}</Row>
      </Rows>
      <EntryJson raw={snapshot.raw} kind="extension" reference={advertised} />
    </article>
  );
}

function presetsUsing(snapshot: CapabilitySnapshot, extension: VersionedReference): string[] {
  return snapshot.presets
    .filter((preset) => preset.extensions.some((candidate) => candidate.id === extension.id && candidate.version === extension.version))
    .map(referenceLabel);
}

function PresetEntry({ preset, raw, inUse }: { preset: PresetCapability; raw: unknown; inUse: boolean }) {
  return (
    <article aria-label={t("capabilities.preset.ariaLabel", { reference: referenceLabel(preset) })} className="flex flex-col gap-2">
      <h3 className="flex flex-wrap items-center gap-2">
        <code>{referenceLabel(preset)}</code>
        {preset.name && <span className="font-normal">{preset.name}</span>}
        {preset.isDefault && <Badge tone="info">{t("capabilities.preset.default")}</Badge>}
        {inUse && <Badge tone="success" dot>{t("capabilities.preset.inUse")}</Badge>}
      </h3>
      <Rows>
        {preset.description && <Row term={t("capabilities.preset.description")}>{preset.description}</Row>}
        {preset.rppVersion && <Row term={t("capabilities.preset.rppVersion")}>{preset.rppVersion}</Row>}
        {preset.url && (
          <Row term={t("capabilities.preset.schemaAddress")}>
            <code className="break-all">{preset.url}</code>
          </Row>
        )}
        <Row term={t("capabilities.preset.basePresets")}>
          <References items={preset.basePresets} />
        </Row>
        <Row term={t("capabilities.preset.extensions")}>
          <References items={preset.extensions} />
        </Row>
        <Row term={t("capabilities.preset.profiles")}>
          <References items={preset.profiles} />
        </Row>
        <Row term={t("capabilities.preset.boundProfiles")}>
          <References items={preset.boundProfiles} />
        </Row>
      </Rows>
      <EntryJson raw={raw} kind="preset" reference={preset} />
    </article>
  );
}
