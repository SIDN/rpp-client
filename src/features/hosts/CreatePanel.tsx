import { useEffect } from "react";
import { FormProvider } from "react-hook-form";
import { editOf } from "@/application/hosts/hostData";
import { useDraftForm, useDraftState, usePrefill } from "../shared/drafts";
import { PrefillNote, ResetButton } from "../shared/DraftActions";
import type { CloneSource } from "../domains/formValues";
import { t } from "@/i18n";
import { Callout } from "@/components/ui/callout";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import type { CreateHostInput } from "@/application/hosts/hostWorkflows";
import { useHostStore, useHostWorkflows, useLoadedHost } from "./hostHooks";
import { HostDetails } from "./HostDetails";
import { AddressFields, NameField, type AddressValues, type PanelProps } from "./parts";
import { useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `host.create` the fields of this screen fill in. */
const HANDLED_MEMBERS = ["hostName", "dns"] as const;

const EMPTY: AddressValues = { addresses: [] };

export type CreateClone = CloneSource<AddressValues>;

export function CreatePanel({ name, onNameChange, clone }: PanelProps & { clone?: CreateClone }) {
  const workflows = useHostWorkflows();
  const store = useHostStore();
  const draft = useDraftForm<AddressValues>("hosts/create", EMPTY);
  const { form } = draft;

  // A host loaded in Info or Change fills in the addresses.
  const loaded = useLoadedHost().host;
  const source = loaded && { id: loaded.hostName, values: { addresses: editOf(loaded).addresses.map((value) => ({ value })) } };
  usePrefill(draft, source);

  // A clone is taken in once; coming back to the screen must not undo what was typed since.
  const [applied, setApplied] = useDraftState("hosts/clone.applied", 0);
  const { resetTo } = draft;
  const serial = clone?.serial;
  useEffect(() => {
    if (!clone || clone.serial === applied) return;
    setApplied(clone.serial);
    resetTo(clone.values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial]);

  const create = useOperation(
    (input: CreateHostInput, signal) => workflows.create(input, { signal }),
    (result, input) => {
      if (result.data) store.remember(input.name, result.data);
    },
    { keep: "hosts/create.create" },
  );

  const other = useOtherMembers({ draftKey: "hosts/create.other", type: "host", definition: "host.create", handled: HANDLED_MEMBERS });

  const submit = form.handleSubmit((values) => {
    const further = other.submit();
    if (!further.ok) return;
    create.start({ name, addresses: values.addresses.map((entry) => entry.value), ...(further.members && { extensionMembers: further.members }) });
  });

  return (
    <div className="flex flex-col gap-6">
      <FormProvider {...form}>
        <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-8">
          {clone && (
            <Callout tone="info" title={t("hosts.create.cloned", { name: clone.from })}>
              {t("hosts.create.clonedDetail")}
            </Callout>
          )}
          <NameField name={name} onNameChange={onNameChange} />
          <PrefillNote draft={draft} source={source} />
          <AddressFields hint={t("hosts.create.addressesHint")} />
          {other.section}
          <div className="flex flex-wrap gap-2">
            <SubmitButton pending={create.pending}>{t("hosts.create.submit")}</SubmitButton>
            <ResetButton draft={draft} to={EMPTY}>
              {t("shared.form.clear")}
            </ResetButton>
          </div>
        </form>
      </FormProvider>
      <OperationOutcome operation={create} success={t("hosts.create.success", { host: create.variables?.name.trim() || "the host" })}>
        {(host) => <HostDetails host={host} />}
      </OperationOutcome>
    </div>
  );
}
