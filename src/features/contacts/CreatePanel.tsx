import { useEffect } from "react";
import { TransferCodeInput } from "../shared/TransferCodeInput";
import { t } from "@/i18n";
import { FormProvider } from "react-hook-form";
import { useDraftForm, useDraftState } from "../shared/drafts";
import { AnotherButton, ResetButton } from "../shared/DraftActions";
import { toData, EMPTY_VALUES, type ContactValues } from "./formValues";
import type { CloneSource } from "../domains/formValues";
import { Callout } from "@/components/ui/callout";
import { Field } from "@/components/ui/field";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import type { CreateContactInput } from "@/application/contacts/contactWorkflows";
import { useContactForm, useContactStore, useContactWorkflows, type ContactForm } from "./contactHooks";
import { ContactDetails } from "./ContactDetails";
import { ContactFields } from "./ContactFields";
import { IdField, SchemaLoading, SchemaNote, type PanelProps } from "./parts";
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

/** The members of `contact.create` the fields of this screen fill in. */
const HANDLED_MEMBERS = ["id", "contactInfo", "authInfo", "status"] as const;

type CreateValues = ContactValues & ExtensionFormValues & StatusFormValues & { authInfo: string };

const EMPTY: CreateValues = { ...EMPTY_VALUES, authInfo: "", statuses: [], ...extensionFormValuesOf({}, []) };

export type CreateClone = CloneSource<ContactValues>;

const ADDRESSES = { both: "both", "card-only": "international", "localized-only": "localized" } as const;

type ReadyContactForm = Extract<ContactForm, { status: "ready" }>;

export function CreatePanel(props: PanelProps & { onClearClone?: () => void; clone?: CreateClone }) {
  const shape = useContactForm();
  const extensionFields = usePresetObjectExtensionFields("contact", "create");
  if (shape.status === "loading") return <SchemaLoading />;
  if (extensionFields.status === "loading") return <ExtensionFieldsStatus status="loading" note={undefined} />;
  return (
    <CreateForm
      {...props}
      shape={shape}
      extensionGroups={extensionFields.groups}
      extensionStatus={extensionFields.status}
      extensionNote={extensionFields.note}
      extensionSignature={extensionFields.signature}
    />
  );
}

function CreateForm({
  id,
  onIdChange,
  onClearClone,
  clone,
  shape,
  extensionGroups,
  extensionStatus,
  extensionNote,
  extensionSignature,
}: PanelProps & {
  onClearClone?: () => void;
  clone?: CreateClone;
  shape: ReadyContactForm;
  extensionGroups: readonly ExtensionObjectFieldGroup[];
  extensionStatus: "ready" | "failed";
  extensionNote: string | undefined;
  extensionSignature: string;
}) {
  const workflows = useContactWorkflows();
  const store = useContactStore();
  const empty: CreateValues = { ...EMPTY, ...extensionFormValuesOf({}, extensionGroups) };
  const draft = useDraftForm<CreateValues>("contacts/create", empty, extensionSignature);
  const { form } = draft;

  // A clone is taken in once; coming back to the screen must not undo what was typed since.
  const [applied, setApplied] = useDraftState("contacts/clone.applied", 0);
  const { resetTo } = draft;
  const serial = clone?.serial;
  useEffect(() => {
    if (!clone || clone.serial === applied) return;
    setApplied(clone.serial);
    resetTo({ ...empty, ...clone.values });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial]);

  const create = useOperation(
    (input: CreateContactInput, signal) => workflows.create(input, { signal }),
    (result, input) => {
      if (result.data) store.remember(input.id, result.data);
    },
    { keep: "contacts/create.create" },
  );

  const handled = useHandledMembers(HANDLED_MEMBERS, extensionGroups);
  const other = useOtherMembers({ draftKey: "contacts/create.other", type: "contact", definition: "contact.create", handled });

  // Once the object exists the form is shown as it was sent, until the person starts another.
  const done = create.result !== undefined;
  const startOver = () => {
    create.reset();
    other.reset();
    onIdChange("");
    onClearClone?.();
  };

  const submit = form.handleSubmit((values) => {
    const further = other.submit();
    if (!further.ok) return;
    const extensionMembers = { ...further.members, ...extensionCreateMembers(extensionGroups, values) };
    create.start({
      id,
      data: toData(values),
      authInfo: shape.authInfo ? values.authInfo || undefined : undefined,
      mode: shape.mode,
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
              <Callout tone="info" title={t("contacts.create.cloned", { id: clone.from })}>
                {t("contacts.create.clonedDetail")}
              </Callout>
            )}
            <IdField id={id} onIdChange={onIdChange} />
            <SchemaNote note={shape.note} />
            <ContactFields withKind addresses={ADDRESSES[shape.mode]} />
            {shape.authInfo && (
              <Field label={t("contacts.create.authInfo")} hint={t("contacts.create.authInfoHint")}>
                {(control) => <TransferCodeInput name="authInfo" control={control} />}
              </Field>
            )}
            <CreateStatusFields object="contact" failure={create.failure} />
            {other.section}
            <ExtensionFieldsStatus status={extensionStatus} note={extensionNote} />
            <ExtensionFields groups={extensionGroups} disabled={form.getValues("extensionDisabled")} current={{}} />
            {!done && (
            <div className="flex flex-wrap gap-2">
              <SubmitButton pending={create.pending}>{t("contacts.create.submit")}</SubmitButton>
              <ResetButton
                draft={draft}
                to={empty}
                dirty={id !== "" || other.dirty}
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
      <OperationOutcome operation={create} success={t("contacts.create.success", { contact: create.variables?.id.trim() || "the contact" })}>
        {(contact) => <ContactDetails contact={contact} />}
      </OperationOutcome>
      {done && <AnotherButton onClick={() => { draft.resetTo(empty); startOver(); }}>{t("contacts.create.another")}</AnotherButton>}
    </div>
  );
}
