import { t } from "@/i18n";
import { TransferCodeInput } from "../shared/TransferCodeInput";
import { useEffect } from "react";
import { FormProvider } from "react-hook-form";
import { useDiscoveryState } from "@/app/discovery-context";
import { idnLgrsFor } from "@/application/capability";
import { tryParseDomainName } from "@/application/domains/domainWorkflows";
import { Field, Input, Select } from "@/components/ui/field";
import { useDomainStore, useLoadedDomain } from "./domainCache";
import { DomainDetails } from "./DomainDetails";
import { DnsRecordFields } from "./DnsRecordFields";
import { DNS_RECORD_DEFAULTS, recordInputsOf, type DnsRecordValues } from "./dnsRecordValues";
import { DnssecFields, DNSSEC_DEFAULTS, dnssecOf, type DnssecValues } from "./DnssecFields";
import { cloneValuesOf, domainDataOf, periodOf, type CloneSource } from "./formValues";
import { useDraftForm, useDraftState, usePrefill } from "../shared/drafts";
import { PrefillNote, ResetButton } from "../shared/DraftActions";
import { Callout } from "@/components/ui/callout";
import { OperationOutcome } from "../shared/OperationOutcome";
import { DomainDataFields, NameField, PeriodFields, type DomainDataValues, type PanelProps, type PeriodValues } from "./parts";
import { RegistrationProfileBar } from "./RegistrationProfileBar";
import { useDomainWorkflows } from "./useDomainWorkflows";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import type { RegisterInput } from "@/application/domains/domainWorkflows";
import { rriDomainMembers } from "@/application/extensions/denicRri/rriDomain";
import { RequestContactFields } from "../extensions/denicRri/RequestContactFields";
import { REQUEST_CONTACT_DEFAULTS, type RequestContactValues } from "../extensions/denicRri/formValues";
import { useDomainExtensions } from "./useDomainExtensions";
import { useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `domainName.create` the fields of this screen fill in. */
const HANDLED_MEMBERS = ["name", "uName", "lgr", "dns", "registrant", "contacts", "nameservers", "authInfo", "processes"] as const;

interface RegisterValues extends PeriodValues, DomainDataValues, DnssecValues, DnsRecordValues, RequestContactValues {
  authInfo: string;
  uName: string;
  lgr: string;
}

export type RegisterClone = CloneSource<Partial<RegisterValues>>;

const DEFAULTS: RegisterValues = { periodValue: "", periodUnit: "y", registrant: "", contacts: [], nameservers: [], authInfo: "", uName: "", lgr: "", ...DNSSEC_DEFAULTS, ...DNS_RECORD_DEFAULTS, ...REQUEST_CONTACT_DEFAULTS };

export function RegisterPanel({ name, onNameChange, clone }: PanelProps & { clone?: RegisterClone }) {
  const workflows = useDomainWorkflows();
  const store = useDomainStore();
  const discovery = useDiscoveryState();
  const extensions = useDomainExtensions();
  const idnOffered = idnLgrsFor(discovery).length > 0;
  const forTld = idnLgrsFor(discovery, tryParseDomainName(name)?.name ?? name);
  const lgrs = forTld.length > 0 ? forTld : idnLgrsFor(discovery);
  const defaultLgr = lgrs.find((lgr) => lgr.isDefault)?.name ?? (lgrs.length === 1 ? lgrs[0]?.name : undefined);
  const empty: RegisterValues = { ...DEFAULTS, lgr: defaultLgr ?? "" };
  const draft = useDraftForm<RegisterValues>("domains/register", empty);
  const { form } = draft;

  // A domain loaded in Info or Change fills the form in, contacts, name servers and DNSSEC data; never its password.
  const loaded = useLoadedDomain().domain;
  const source = loaded && { id: loaded.name, values: { ...empty, ...cloneValuesOf(loaded) } };
  usePrefill(draft, source);

  useEffect(() => {
    if (defaultLgr && !form.getValues("lgr")) form.setValue("lgr", defaultLgr);
  }, [defaultLgr, form]);

  // A clone is taken in once; coming back to the screen must not undo what was typed since.
  const [applied, setApplied] = useDraftState("domains/clone.applied", 0);
  const { resetTo } = draft;
  const serial = clone?.serial;
  useEffect(() => {
    if (!clone || clone.serial === applied) return;
    setApplied(clone.serial);
    resetTo({ ...DEFAULTS, lgr: form.getValues("lgr"), ...clone.values });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial]);

  const register = useOperation(
    (input: RegisterInput, signal) => workflows.register(input, { signal }),
    (result, input) => {
      if (result.data) store.remember(input.name, result.data);
    },
    { keep: "domains/register.register" },
  );

  const other = useOtherMembers({ draftKey: "domains/register.other", type: "domainName", definition: "domainName.create", handled: HANDLED_MEMBERS });

  const submit = form.handleSubmit((values) => {
    const further = other.submit();
    if (!further.ok) return;
    const extensionMembers = { ...(extensions.rri && rriDomainMembers(values)), ...further.members };
    register.start({
      name,
      uName: values.uName.trim() || undefined,
      lgr: values.lgr.trim() || undefined,
      period: periodOf(values),
      authInfo: values.authInfo || undefined,
      dnssec: dnssecOf(values),
      records: recordInputsOf(values.dnsRecords),
      ...domainDataOf(values),
      contactRoles: extensions.contactRoles,
      ...(Object.keys(extensionMembers).length > 0 && { extensionMembers }),
    });
  });

  return (
    <div className="flex flex-col gap-6">
      <FormProvider {...form}>
        <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-6">
          {clone && (
            <Callout tone="info" title={t("domains.register.cloned", { name: clone.from })}>
              {t("domains.register.clonedDetail")}
            </Callout>
          )}
          <RegistrationProfileBar />
          <NameField name={name} onNameChange={onNameChange} />
          <PrefillNote draft={draft} source={source} />
          <Field
            label={t("domains.register.unicodeName")}
            hint={idnOffered ? t("domains.register.unicodeHint") : t("domains.register.disabledIdn")}
          >
            {(control) => <Input {...control} disabled={!idnOffered} autoComplete="off" spellCheck={false} className="font-mono" {...form.register("uName")} />}
          </Field>
          <Field
            label={t("domains.register.lgr")}
            hint={idnOffered ? t("domains.register.lgrHint") : t("domains.register.disabledIdn")}
          >
            {(control) => (
              <Select {...control} disabled={!idnOffered} className="max-w-64" {...form.register("lgr")}>
                {!defaultLgr && <option value="">{t("domains.register.chooseRuleset")}</option>}
                {lgrs.map((lgr) => (
                  <option key={lgr.name} value={lgr.name}>
                    {lgr.name}
                    {lgr.isDefault ? t("domains.register.default") : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <PeriodFields label={t("domains.register.period")} />
          <DomainDataFields />
          <DnsRecordFields domain={tryParseDomainName(name)?.name ?? ""} />
          {extensions.rri && <RequestContactFields />}
          <DnssecFields domainName={tryParseDomainName(name)?.name ?? ""} />
          <Field label={t("domains.register.transferPassword")} hint={t("domains.register.transferPasswordHint")}>
            {(control) => <TransferCodeInput name="authInfo" control={control} />}
          </Field>
          {other.section}
          <div className="flex flex-wrap gap-2">
            <SubmitButton pending={register.pending}>{t("domains.register.submit")}</SubmitButton>
            <ResetButton draft={draft} to={empty}>
              {t("shared.form.clear")}
            </ResetButton>
          </div>
        </form>
      </FormProvider>
      <OperationOutcome operation={register} success={t("domains.register.success", { name: register.variables?.name ?? t("domains.name.generic") })}>
        {(domain) => <DomainDetails domain={domain} />}
      </OperationOutcome>
    </div>
  );
}
