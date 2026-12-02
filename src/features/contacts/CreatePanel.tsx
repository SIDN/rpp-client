import { useEffect } from "react";
import { TransferCodeInput } from "../shared/TransferCodeInput";
import { t } from "@/i18n";
import { FormProvider } from "react-hook-form";
import { dataOf } from "@/application/contacts/contactCard";
import { useDraftForm, useDraftState, usePrefill } from "../shared/drafts";
import { PrefillNote, ResetButton } from "../shared/DraftActions";
import { toData, toValues, EMPTY_VALUES, type ContactValues } from "./formValues";
import type { CloneSource } from "../domains/formValues";
import { Callout } from "@/components/ui/callout";
import { Field } from "@/components/ui/field";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import type { CreateContactInput } from "@/application/contacts/contactWorkflows";
import { useContactForm, useContactStore, useContactWorkflows, useLoadedContact, type ContactForm } from "./contactHooks";
import { ContactDetails } from "./ContactDetails";
import { ContactFields } from "./ContactFields";
import { IdField, SchemaLoading, SchemaNote, type PanelProps } from "./parts";
import {
  extensionCreateMembers,
  extensionFormValuesOf,
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { ExtensionFields, ExtensionFieldsStatus } from "../shared/ExtensionFields";
import { usePresetObjectExtensionFields } from "../shared/usePresetObjectExtensionFields";

type CreateValues = ContactValues & ExtensionFormValues & { authInfo: string };

const EMPTY: CreateValues = { ...EMPTY_VALUES, authInfo: "", ...extensionFormValuesOf({}, []) };

export type CreateClone = CloneSource<ContactValues>;

const ADDRESSES = { both: "both", "card-only": "international", "localized-only": "localized" } as const;

type ReadyContactForm = Extract<ContactForm, { status: "ready" }>;

export function CreatePanel(props: PanelProps & { clone?: CreateClone }) {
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
  clone,
  shape,
  extensionGroups,
  extensionStatus,
  extensionNote,
  extensionSignature,
}: PanelProps & {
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

  // A contact loaded in Info or Change fills the form in, as far as the schema shapes it; never its password.
  const loaded = useLoadedContact().contact;
  const source = loaded && {
    id: loaded.id,
    values: {
      ...toValues(dataOf(loaded, shape.mode)),
      authInfo: "",
      ...extensionFormValuesOf(loaded, extensionGroups),
    },
  };
  usePrefill(draft, source);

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

  const submit = form.handleSubmit((values) => {
    const extensionMembers = extensionCreateMembers(extensionGroups, values);
    create.start({
      id,
      data: toData(values),
      authInfo: shape.authInfo ? values.authInfo || undefined : undefined,
      mode: shape.mode,
      ...(Object.keys(extensionMembers).length > 0 && { extensionMembers }),
    });
  });

  return (
    <div className="flex flex-col gap-6">
      <FormProvider {...form}>
        <form onSubmit={submit} noValidate className="flex max-w-xl flex-col gap-8">
          {clone && (
            <Callout tone="info" title={t("contacts.create.cloned", { id: clone.from })}>
              {t("contacts.create.clonedDetail")}
            </Callout>
          )}
          <IdField id={id} onIdChange={onIdChange} />
          <SchemaNote note={shape.note} />
          <PrefillNote draft={draft} source={source} />
          <ContactFields withKind addresses={ADDRESSES[shape.mode]} />
          {shape.authInfo && (
            <Field label={t("contacts.create.authInfo")} hint={t("contacts.create.authInfoHint")}>
              {(control) => <TransferCodeInput name="authInfo" control={control} />}
            </Field>
          )}
          <ExtensionFieldsStatus status={extensionStatus} note={extensionNote} />
          <ExtensionFields groups={extensionGroups} disabled={form.getValues("extensionDisabled")} current={{}} />
          <div className="flex flex-wrap gap-2">
            <SubmitButton pending={create.pending}>{t("contacts.create.submit")}</SubmitButton>
            <ResetButton draft={draft} to={empty}>
              {t("shared.form.clear")}
            </ResetButton>
          </div>
        </form>
      </FormProvider>
      <OperationOutcome operation={create} success={t("contacts.create.success", { contact: create.variables?.id.trim() || "the contact" })}>
        {(contact) => <ContactDetails contact={contact} />}
      </OperationOutcome>
    </div>
  );
}
