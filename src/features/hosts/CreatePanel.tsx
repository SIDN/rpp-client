import { useEffect } from "react";
import { FormProvider } from "react-hook-form";
import { useDraftForm, useDraftState } from "../shared/drafts";
import { AnotherButton, ResetButton } from "../shared/DraftActions";
import type { CloneSource } from "../domains/formValues";
import { t } from "@/i18n";
import { Callout } from "@/components/ui/callout";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import type { CreateHostInput } from "@/application/hosts/hostWorkflows";
import { useHostStore, useHostWorkflows } from "./hostHooks";
import { HostDetails } from "./HostDetails";
import { AddressFields, NameField, type AddressValues, type PanelProps } from "./parts";
import {
  extensionCreateMembers,
  extensionFormValuesOf,
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { CreateStatusFields, type StatusFormValues } from "../shared/CreateStatusFields";
import { ExtensionFields, ExtensionFieldsStatus } from "../shared/ExtensionFields";
import { usePresetObjectExtensionFields } from "../shared/usePresetObjectExtensionFields";
import { useHandledMembers, useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `host.create` the fields of this screen fill in. */
const HANDLED_MEMBERS = ["hostName", "dns", "status"] as const;

type CreateValues = AddressValues & ExtensionFormValues & StatusFormValues;

const EMPTY: CreateValues = { addresses: [], statuses: [], ...extensionFormValuesOf({}, []) };

export type CreateClone = CloneSource<AddressValues>;

export function CreatePanel(props: PanelProps & { onClearClone?: () => void; clone?: CreateClone }) {
  const extensionFields = usePresetObjectExtensionFields("host", "create");
  if (extensionFields.status === "loading") return <ExtensionFieldsStatus status="loading" note={undefined} />;
  return (
    <CreateForm
      {...props}
      extensionGroups={extensionFields.groups}
      extensionStatus={extensionFields.status}
      extensionNote={extensionFields.note}
      extensionSignature={extensionFields.signature}
    />
  );
}

function CreateForm({
  name,
  onNameChange,
  onClearClone,
  clone,
  extensionGroups,
  extensionStatus,
  extensionNote,
  extensionSignature,
}: PanelProps & {
  onClearClone?: () => void;
  clone?: CreateClone;
  extensionGroups: readonly ExtensionObjectFieldGroup[];
  extensionStatus: "ready" | "failed";
  extensionNote: string | undefined;
  extensionSignature: string;
}) {
  const workflows = useHostWorkflows();
  const store = useHostStore();
  const empty: CreateValues = { ...EMPTY, ...extensionFormValuesOf({}, extensionGroups) };
  const draft = useDraftForm<CreateValues>("hosts/create", empty, extensionSignature);
  const { form } = draft;

  // A clone is taken in once; coming back to the screen must not undo what was typed since.
  const [applied, setApplied] = useDraftState("hosts/clone.applied", 0);
  const { resetTo } = draft;
  const serial = clone?.serial;
  useEffect(() => {
    if (!clone || clone.serial === applied) return;
    setApplied(clone.serial);
    resetTo({ ...empty, ...clone.values });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial]);

  const create = useOperation(
    (input: CreateHostInput, signal) => workflows.create(input, { signal }),
    (result, input) => {
      if (result.data) store.remember(input.name, result.data);
    },
    { keep: "hosts/create.create" },
  );

  const handled = useHandledMembers(HANDLED_MEMBERS, extensionGroups);
  const other = useOtherMembers({ draftKey: "hosts/create.other", type: "host", definition: "host.create", handled });

  // Once the object exists the form is shown as it was sent, until the person starts another.
  const done = create.result !== undefined;
  const startOver = () => {
    create.reset();
    other.reset();
    onNameChange("");
    onClearClone?.();
  };

  const submit = form.handleSubmit((values) => {
    const further = other.submit();
    if (!further.ok) return;
    const extensionMembers = { ...further.members, ...extensionCreateMembers(extensionGroups, values) };
    create.start({
      name,
      addresses: values.addresses.map((entry) => entry.value),
      statuses: values.statuses,
      ...(Object.keys(extensionMembers).length > 0 && { extensionMembers }),
    });
  });

  return (
    <div className="flex flex-col gap-6">
      <FormProvider {...form}>
        <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-8">
          <fieldset disabled={done} className="m-0 flex min-w-0 flex-col gap-8 border-0 p-0">
            {clone && (
              <Callout tone="info" title={t("hosts.create.cloned", { name: clone.from })}>
                {t("hosts.create.clonedDetail")}
              </Callout>
            )}
            <NameField name={name} onNameChange={onNameChange} />
            <AddressFields hint={t("hosts.create.addressesHint")} />
            <CreateStatusFields object="host" failure={create.failure} />
            {other.section}
            <ExtensionFieldsStatus status={extensionStatus} note={extensionNote} />
            <ExtensionFields groups={extensionGroups} disabled={form.getValues("extensionDisabled")} current={{}} />
            {!done && (
            <div className="flex flex-wrap gap-2">
              <SubmitButton pending={create.pending}>{t("hosts.create.submit")}</SubmitButton>
              <ResetButton
                draft={draft}
                to={empty}
                dirty={name !== "" || other.dirty}
                onReset={startOver}
              >
                {t("shared.form.clear")}
              </ResetButton>
              {other.removeUnknown}
            </div>
            )}
          </fieldset>
        </form>
      </FormProvider>
      <OperationOutcome operation={create} success={t("hosts.create.success", { host: create.variables?.name.trim() || "the host" })}>
        {(host) => <HostDetails host={host} />}
      </OperationOutcome>
      {done && <AnotherButton onClick={() => { draft.resetTo(empty); startOver(); }}>{t("hosts.create.another")}</AnotherButton>}
    </div>
  );
}
