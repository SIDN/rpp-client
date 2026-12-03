import { t } from "@/i18n";
import { TransferCodeInput } from "../shared/TransferCodeInput";
import { FormProvider, useWatch, type DeepPartial } from "react-hook-form";
import { buildDomainPatch, CLIENT_STATUSES, describePatchOperation, dnssecEditOf, editOf, type AuthInfoEdit } from "@/application/domains/domainPatch";
import { Callout } from "@/components/ui/callout";
import { Choice } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { DnssecFields, type DnssecValues } from "./DnssecFields";
import type { DomainName } from "@/rpp/core/types/objects";
import type { PatchOperation } from "@/rpp/operations/patch";
import { useCachedDomain, useDomainStore, useLoadedDomain } from "./domainCache";
import { useDraftForm } from "../shared/drafts";
import { ResetButton } from "../shared/DraftActions";
import { DomainDetails } from "./DomainDetails";
import { DnsRecordFields } from "./DnsRecordFields";
import { recordInputOf, recordRowOf, type DnsRecordRow, type DnsRecordValues } from "./dnsRecordValues";
import { OperationOutcome } from "../shared/OperationOutcome";
import { DomainDataFields, NameField, type DomainDataValues, type PanelProps } from "./parts";
import { useDomainWorkflows } from "./useDomainWorkflows";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation, type Operation } from "../shared/useOperation";
import { UpdatePreview } from "../shared/UpdatePreview";
import { useObjectUpdate } from "../shared/useObjectUpdate";
import type { ObjectUpdate } from "@/application/updates/objectUpdate";
import {
  buildExtensionFieldPatch,
  extensionFormValuesOf,
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { ExtensionFields, ExtensionFieldsStatus } from "../shared/ExtensionFields";
import { usePresetObjectExtensionFields } from "../shared/usePresetObjectExtensionFields";
import { buildRriDomainPatch, describeRriPatchOperation, rriEditOf } from "@/application/extensions/denicRri/rriDomain";
import { RequestContactFields } from "../extensions/denicRri/RequestContactFields";
import type { RequestContactValues } from "../extensions/denicRri/formValues";
import { useDomainExtensions } from "./useDomainExtensions";
import { describeMemberOperation, useHandledMembers, useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `domainName.update` this screen has fields for; the schema's others are offered as generated fields. */
const HANDLED_MEMBERS = ["name", "uName", "lgr", "dns", "registrant", "contacts", "nameservers", "authInfo", "status", "processes"] as const;

interface ChangeValues extends DomainDataValues, DnssecValues, DnsRecordValues, RequestContactValues, ExtensionFormValues {
  clientStatuses: string[];
  authAction: "keep" | "set" | "remove";
  authValue: string;
}

interface Change {
  name: string;
  update: ObjectUpdate;
}

const toValues = (domain: DomainName, extensionGroups: readonly ExtensionObjectFieldGroup[]): ChangeValues => {
  const edit = editOf(domain);
  const dnssec = dnssecEditOf(domain);
  return {
    registrant: edit.registrant,
    contacts: edit.contacts,
    nameservers: edit.nameservers.map((host) => ({ host })),
    clientStatuses: edit.clientStatuses,
    authAction: "keep",
    authValue: "",
    dnsRecords: edit.records.map(recordRowOf),
    dsRecords: dnssec.ds as unknown as DnssecValues["dsRecords"],
    keyRecords: dnssec.keys as unknown as DnssecValues["keyRecords"],
    maxSigLife: dnssec.maxSigLife,
    ...rriEditOf(domain),
    ...extensionFormValuesOf(domain, extensionGroups),
  };
};

function editOfValues(values: DeepPartial<ChangeValues>) {
  const authInfo: AuthInfoEdit =
    values.authAction === "set" && values.authValue ? { action: "set", value: values.authValue } : values.authAction === "remove" ? { action: "remove" } : { action: "keep" };
  return {
    registrant: values.registrant ?? "",
    contacts: (values.contacts ?? []).map((contact) => ({ label: contact?.label ?? "", id: contact?.id ?? "" })),
    nameservers: (values.nameservers ?? []).map((server) => server?.host ?? ""),
    clientStatuses: (values.clientStatuses ?? []).filter((label): label is string => typeof label === "string"),
    authInfo,
    // A row with a problem (an emptied one too) adds nothing, so the record it held is removed; the form flags real problems.
    records: (values.dnsRecords ?? []).filter((row): row is DnsRecordRow => Boolean(row?.type)).map((row) =>
      recordInputOf({ type: row.type, name: row.name ?? "", value: row.value ?? "", preference: row.preference ?? "" }),
    ),
    dnssec: {
      ds: (values.dsRecords ?? []).map((record) => ({ ...record }) as Record<string, string>),
      keys: (values.keyRecords ?? []).map((record) => ({ ...record }) as Record<string, string>),
      maxSigLife: values.maxSigLife ?? "",
    },
  };
}

/** A line for each operation; those of an extension are described by it. */
const describe = (operation: PatchOperation, others: readonly PatchOperation[]) =>
  others.includes(operation) ? describeMemberOperation(operation) : (describeRriPatchOperation(operation) ?? describePatchOperation(operation));


/** `version` names the domain as loaded: what was typed for another name or state of it is not given back. */
function ChangeForm({
  domain,
  version,
  change,
  extensionGroups,
  extensionStatus,
  extensionNote,
}: {
  domain: DomainName;
  version: string;
  change: Operation<Change, DomainName>;
  extensionGroups: readonly ExtensionObjectFieldGroup[];
  extensionStatus: "ready" | "failed";
  extensionNote: string | undefined;
}) {
  const loaded = toValues(domain, extensionGroups);
  const draft = useDraftForm<ChangeValues>("domains/change", loaded, version);
  const { form } = draft;
  const values = useWatch({ control: form.control });
  const { rri } = useDomainExtensions();
  const handled = useHandledMembers(HANDLED_MEMBERS, extensionGroups);
  const other = useOtherMembers({ draftKey: "domains/change.other", type: "domainName", definition: "domainName.update", handled, current: domain });
  const operations = [
    ...buildDomainPatch(domain, editOfValues(values)),
    ...(rri ? buildRriDomainPatch(domain, { generalRequest: values.generalRequest ?? "", abuse: values.abuse ?? "" }) : []),
    ...buildExtensionFieldPatch(domain, extensionGroups, values),
    ...other.operations,
  ];
  const plan = useObjectUpdate("domainName.update", domain, operations);

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(() => other.submit().ok && plan.update && change.start({ name: domain.name, update: plan.update }))} noValidate className="flex max-w-xl flex-col gap-6">
        <h3>
          {t("domains.change.heading")} <code>{domain.name}</code>
        </h3>
        <DomainDataFields />
        <DnsRecordFields domain={domain.name} />
        {rri && <RequestContactFields />}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">{t("domains.change.locks")}</legend>
          {CLIENT_STATUSES.map((label) => (
            <Choice key={label} type="checkbox" value={label} label={<code>{label}</code>} {...form.register("clientStatuses")} />
          ))}
          <p className="text-sm text-muted-foreground">{t("domains.change.statusHint")}</p>
        </fieldset>

        <DnssecFields domainName={domain.name} />
        {other.section}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">{t("domains.change.transferPasswordLegend")}</legend>
          <Choice type="radio" value="keep" label={t("domains.change.leavePassword")} {...form.register("authAction")} />
          <Choice type="radio" value="set" label={t("domains.change.setPassword")} {...form.register("authAction")} />
          <Choice type="radio" value="remove" label={t("domains.change.removePassword")} {...form.register("authAction")} />
          {values.authAction === "set" && (
            <Field label={t("domains.change.newTransferPassword")}>
              {(control) => <TransferCodeInput name="authValue" control={control} />}
            </Field>
          )}
        </fieldset>

        <ExtensionFieldsStatus status={extensionStatus} note={extensionNote} />
        <ExtensionFields groups={extensionGroups} disabled={values.extensionDisabled ?? []} current={domain} />

        <section aria-label={t("domains.change.sendLabel")} className="flex flex-col gap-2 rounded-md border border-border p-4">
          <h4 className="font-semibold">{t("domains.change.sendLabel")}</h4>
          {operations.length === 0 ? (
            <p className="text-muted-foreground">{t("domains.change.nothingChanged")}</p>
          ) : (
            <ul className="list-disc pl-5">
              {operations.map((operation, index) => (
                <li key={index} className="break-words">{describe(operation, other.operations)}</li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            {t("domains.change.updateDescription")}
          </p>
          <UpdatePreview plan={plan} />
        </section>

        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={change.pending} disabled={!plan.update}>
            {t("domains.change.save")}
          </SubmitButton>
          <ResetButton draft={draft} to={loaded} dirty={other.dirty} onReset={other.reset}>
            {t("shared.form.discard")}
          </ResetButton>
          {other.removeUnknown}
        </div>
      </form>
    </FormProvider>
  );
}

const version = (domain: DomainName, extensionSignature: string) => JSON.stringify([domain.name, editOf(domain), rriEditOf(domain), extensionSignature]);

export function ChangePanel({ name, onNameChange }: PanelProps) {
  const workflows = useDomainWorkflows();
  const store = useDomainStore();
  const domain = useCachedDomain(name);
  const extensionFields = usePresetObjectExtensionFields("domainName", "update");
  const { setLoaded } = useLoadedDomain();

  const load = useOperation(
    (variables: string, signal) => workflows.info(variables, { signal }),
    (result, variables) => {
      if (!result.data) return;
      store.remember(variables, result.data);
      setLoaded(variables);
    },
    { keep: "domains/change.load" },
  );
  // Held here, not in the form: the form starts over when the saved domain replaces the loaded one.
  const change = useOperation(
    (variables: Change, signal) => workflows.update(variables.name, variables.update, { signal }),
    (result, variables) => {
      if (result.data) store.remember(variables.name, result.data);
      else store.forget(variables.name);
    },
    { keep: "domains/change.change" },
  );

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          load.start(name);
        }}
        className="flex max-w-xl flex-col gap-5"
      >
        <NameField name={name} onNameChange={onNameChange} />
        <p className="text-sm text-muted-foreground">{t("domains.change.loadExplanation")}</p>
        <div>
          <SubmitButton pending={load.pending}>{domain ? t("domains.change.loadAgain") : t("domains.change.loadDomain")}</SubmitButton>
        </div>
      </form>
      <OperationOutcome among={[load, change]} operation={load} success={t("domains.change.loaded")} />

      {!domain && !load.pending && !load.failure && !load.cancelled && !load.result && (
        <Callout tone="info" title={t("domains.change.loadCallout")}>
          {t("domains.change.loadHint")}
        </Callout>
      )}
      {domain && extensionFields.status === "loading" && <ExtensionFieldsStatus status="loading" note={undefined} />}
      {domain && extensionFields.status !== "loading" && (
        <ChangeForm
          key={version(domain, extensionFields.signature)}
          version={version(domain, extensionFields.signature)}
          domain={domain}
          change={change}
          extensionGroups={extensionFields.groups}
          extensionStatus={extensionFields.status}
          extensionNote={extensionFields.note}
        />
      )}
      <OperationOutcome among={[load, change]} operation={change} success={t("domains.change.success", { name: change.variables?.name ?? t("domains.name.generic") })}>
        {(changed) => <DomainDetails domain={changed} />}
      </OperationOutcome>
    </div>
  );
}
