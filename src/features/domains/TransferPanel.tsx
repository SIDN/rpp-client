import { t } from "@/i18n";
import { FormProvider, useWatch } from "react-hook-form";
import { useDraftForm } from "../shared/drafts";
import { ResetButton } from "../shared/DraftActions";
import { Choice } from "@/components/ui/choice";
import { Field, Input } from "@/components/ui/field";
import { tryParseDomainName, type PeriodInput } from "@/application/domains/domainWorkflows";
import type { OperationSuccess } from "@/rpp/operations/types";
import { ConfirmAction } from "../shared/ConfirmAction";
import { useDomainStore } from "./domainCache";
import { periodOf } from "./formValues";
import { OperationOutcome } from "../shared/OperationOutcome";
import { TransferResult } from "../shared/TransferResult";
import { NameField, PeriodFields, type PanelProps, type PeriodValues } from "./parts";
import { useDomainWorkflows } from "./useDomainWorkflows";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import { Callout } from "@/components/ui/callout";
import type { ExtensionMembers } from "@/application/extensions/extensionMembers";
import { rriTransferMembers } from "@/application/extensions/denicRri/rriDomain";
import { RriTransferFields } from "../extensions/denicRri/RriTransferFields";
import { RRI_TRANSFER_DEFAULTS, rriTransferInputOf, type RriTransferValues } from "../extensions/denicRri/formValues";
import { ExtensionBadge } from "../extensions/denicRri/ExtensionBadge";
import { DENIC_RRI } from "@/rpp/extensions/modules/denicRri";
import { useDomainExtensions } from "./useDomainExtensions";

type TransferAction = "request" | "push" | "status" | "cancel" | "approve" | "reject";

interface TransferValues extends PeriodValues, RriTransferValues {
  action: TransferAction;
  authInfo: string;
  gainingClientId: string;
}

type TransferCommand =
  | { kind: "request"; name: string; authInfo: string; period?: PeriodInput; extensionMembers?: ExtensionMembers }
  | { kind: "push"; name: string; gainingClientId: string; period?: PeriodInput }
  | { kind: Exclude<TransferAction, "request" | "push">; name: string };

function transferSuccess(action: TransferAction): string {
  switch (action) {
    case "request": return t("domains.transfer.requestSuccess");
    case "push": return t("domains.transfer.pushSuccess");
    case "status": return t("domains.transfer.statusSuccess");
    case "cancel": return t("domains.transfer.cancelSuccess");
    case "approve": return t("domains.transfer.approveSuccess");
    case "reject": return t("domains.transfer.rejectSuccess");
  }
}

const TRANSFER_DEFAULTS: TransferValues = { action: "request", authInfo: "", gainingClientId: "", periodValue: "", periodUnit: "y", ...RRI_TRANSFER_DEFAULTS };

export function TransferPanel({ name, onNameChange }: PanelProps) {
  const workflows = useDomainWorkflows();
  const store = useDomainStore();
  const draft = useDraftForm<TransferValues>("domains/transfer", TRANSFER_DEFAULTS);
  const { form } = draft;
  const { rri } = useDomainExtensions();
  // DENIC RRI completes a transfer at once and supports no other transfer operation (§Create (Transfer Request)).
  const chosen = useWatch({ control: form.control, name: "action" });
  const action: TransferAction = rri ? "request" : chosen;
  const gainingClientId = useWatch({ control: form.control, name: "gainingClientId" }).trim();
  const target = name.trim();

  const transfer = useOperation(
    (command: TransferCommand, signal): Promise<OperationSuccess<unknown>> => {
      switch (command.kind) {
        case "request":
          return workflows.transfer.request(
            command.name,
            { authInfo: command.authInfo, period: command.period, extensionMembers: command.extensionMembers },
            { signal },
          );
        case "push":
          return workflows.transfer.push(command.name, { gainingClientId: command.gainingClientId, period: command.period }, { signal });
        case "status":
          return workflows.transfer.status(command.name, { signal });
        case "cancel":
          return workflows.transfer.cancel(command.name, { signal });
        case "approve":
          return workflows.transfer.approve(command.name, { signal });
        case "reject":
          return workflows.transfer.reject(command.name, { signal });
      }
    },
    (_result, command) => {
      if (command.kind !== "status") store.forget(command.name);
    },
    { keep: "domains/transfer.transfer" },
  );

  const submit = form.handleSubmit((values) => {
    if (rri || values.action === "request") {
      if (values.authInfo === "") return form.setError("authInfo", { message: t("domains.validation.transferPassword") });
      if (rri && values.rriRegistrant.trim() === "") return form.setError("rriRegistrant", { message: t("extensions.denicRri.transfer.registrantRequired") });
      return transfer.start({
        kind: "request",
        name,
        authInfo: values.authInfo,
        period: periodOf(values),
        ...(rri && { extensionMembers: rriTransferMembers(tryParseDomainName(name)?.name ?? "", rriTransferInputOf(values)) }),
      });
    }
    if (values.action === "status") transfer.start({ kind: "status", name });
  });

  return (
    <div className="flex flex-col gap-6">
      <FormProvider {...form}>
        <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-6">
          <NameField name={name} onNameChange={onNameChange} />
          {rri ? (
            <Callout tone="info" title={t("extensions.denicRri.transfer.immediateTitle")}>
              <span className="flex flex-col items-start gap-2">
                <span>{t("extensions.denicRri.transfer.immediate")}</span>
                <ExtensionBadge module={DENIC_RRI} />
              </span>
            </Callout>
          ) : (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 font-medium">{t("domains.transfer.whatToDo")}</legend>
            <Choice type="radio" value="request" label={t("domains.transfer.ask")} hint={t("domains.transfer.gainingHint")} {...form.register("action")} />
            <Choice type="radio" value="push" label={t("domains.transfer.push")} hint={t("domains.transfer.pushHint")} {...form.register("action")} />
            <Choice type="radio" value="status" label={t("domains.transfer.checkStatus")} {...form.register("action")} />
            <Choice type="radio" value="cancel" label={t("domains.transfer.withdraw")} hint={t("domains.transfer.requestingHint")} {...form.register("action")} />
            <Choice type="radio" value="approve" label={t("domains.transfer.approveAway")} hint={t("domains.transfer.sponsoringHint")} {...form.register("action")} />
            <Choice type="radio" value="reject" label={t("domains.transfer.rejectAway")} hint={t("domains.transfer.sponsoringHint")} {...form.register("action")} />
          </fieldset>
          )}

          {action === "request" && (
            <div className="flex flex-col gap-5 border-l-2 border-border pl-5">
              <Field label={t("domains.register.transferPassword")} hint={t("domains.transfer.passwordHint")} error={form.formState.errors.authInfo?.message}>
                {(control) => <Input {...control} type="password" autoComplete="off" className="max-w-64" {...form.register("authInfo")} />}
              </Field>
              <PeriodFields label={t("domains.transfer.renewBy")} />
              {rri && <RriTransferFields domain={tryParseDomainName(name)?.name ?? ""} />}
            </div>
          )}

          {action === "push" && (
            <div className="flex flex-col gap-5 border-l-2 border-border pl-5">
              <Field label={t("domains.transfer.gainingClient")} hint={t("domains.transfer.gainingClientHint")}>
                {(control) => <Input {...control} autoComplete="off" autoCapitalize="none" spellCheck={false} className="max-w-64 font-mono" {...form.register("gainingClientId")} />}
              </Field>
              <PeriodFields label={t("domains.transfer.renewBy")} />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {(action === "request" || action === "status") && (
              <SubmitButton pending={transfer.pending}>{action === "request" ? t("domains.transfer.submitRequest") : t("domains.transfer.submitStatus")}</SubmitButton>
            )}
            <ResetButton draft={draft} to={TRANSFER_DEFAULTS} dirty={name !== ""} onReset={() => { onNameChange(""); transfer.reset(); }}>
              {t("shared.form.clear")}
            </ResetButton>
          </div>
        </form>
      </FormProvider>

      {action === "push" && (
        <ConfirmAction
          destructive
          trigger={t("domains.transfer.pushTrigger")}
          title={t("domains.transfer.pushTitle", { name: target, client: gainingClientId })}
          confirmLabel={t("domains.transfer.pushConfirm", { name: target })}
          disabled={gainingClientId === ""}
          pending={transfer.pending}
          onConfirm={() => transfer.start({ kind: "push", name, gainingClientId, period: periodOf(form.getValues()) })}
        >
          {t("domains.transfer.pushExplanation", { client: gainingClientId })}
        </ConfirmAction>
      )}

      {(action === "cancel" || action === "approve" || action === "reject") && (
        <ConfirmAction
          destructive={action !== "cancel"}
          trigger={action === "cancel" ? t("domains.transfer.withdrawTrigger") : action === "approve" ? t("domains.transfer.approveTrigger") : t("domains.transfer.rejectTrigger")}
          title={action === "cancel" ? t("domains.transfer.withdrawTitle", { name: target }) : action === "approve" ? t("domains.transfer.approveTitle", { name: target }) : t("domains.transfer.rejectTitle", { name: target })}
          confirmLabel={action === "cancel" ? t("domains.transfer.withdrawConfirm", { name: target }) : action === "approve" ? t("domains.transfer.approveConfirm", { name: target }) : t("domains.transfer.rejectConfirm", { name: target })}
          pending={transfer.pending}
          onConfirm={() => transfer.start({ kind: action, name })}
        >
          {action === "approve"
            ? t("domains.transfer.approveExplanation")
            : action === "reject"
              ? t("domains.transfer.rejectExplanation")
              : t("domains.transfer.withdrawExplanation")}
        </ConfirmAction>
      )}

      <OperationOutcome operation={transfer} success={transferSuccess(transfer.variables?.kind ?? "status")}>
        {(data) => <TransferResult data={data} />}
      </OperationOutcome>
    </div>
  );
}
