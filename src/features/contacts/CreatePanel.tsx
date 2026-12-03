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
import { useContactForm, useContactStore, useContactWorkflows, useLoadedContact } from "./contactHooks";
import { ContactDetails } from "./ContactDetails";
import { ContactFields } from "./ContactFields";
import { IdField, SchemaLoading, SchemaNote, type PanelProps } from "./parts";
import { useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `contact.create` the fields of this screen fill in. */
const HANDLED_MEMBERS = ["id", "contactInfo", "authInfo"] as const;

type CreateValues = ContactValues & { authInfo: string };

const EMPTY: CreateValues = { ...EMPTY_VALUES, authInfo: "" };

export type CreateClone = CloneSource<ContactValues>;

const ADDRESSES = { both: "both", "card-only": "international", "localized-only": "localized" } as const;

export function CreatePanel({ id, onIdChange, clone }: PanelProps & { clone?: CreateClone }) {
  const workflows = useContactWorkflows();
  const store = useContactStore();
  const draft = useDraftForm<CreateValues>("contacts/create", EMPTY);
  const { form } = draft;
  const shape = useContactForm();

  // A contact loaded in Info or Change fills the form in, as far as the schema shapes it; never its password.
  const loaded = useLoadedContact().contact;
  const source = loaded && shape.status === "ready" ? { id: loaded.id, values: { ...toValues(dataOf(loaded, shape.mode)), authInfo: "" } } : undefined;
  usePrefill(draft, source);

  // A clone is taken in once; coming back to the screen must not undo what was typed since.
  const [applied, setApplied] = useDraftState("contacts/clone.applied", 0);
  const { resetTo } = draft;
  const serial = clone?.serial;
  useEffect(() => {
    if (!clone || clone.serial === applied) return;
    setApplied(clone.serial);
    resetTo({ ...EMPTY, ...clone.values });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serial]);

  const create = useOperation(
    (input: CreateContactInput, signal) => workflows.create(input, { signal }),
    (result, input) => {
      if (result.data) store.remember(input.id, result.data);
    },
    { keep: "contacts/create.create" },
  );

  const other = useOtherMembers({ draftKey: "contacts/create.other", type: "contact", definition: "contact.create", handled: HANDLED_MEMBERS });

  const submit = form.handleSubmit((values) => {
    if (shape.status !== "ready") return;
    const further = other.submit();
    if (!further.ok) return;
    create.start({
      id,
      data: toData(values),
      authInfo: shape.authInfo ? values.authInfo || undefined : undefined,
      mode: shape.mode,
      ...(further.members && { extensionMembers: further.members }),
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
          {shape.status === "loading" ? (
            <SchemaLoading />
          ) : (
            <>
              <SchemaNote note={shape.note} />
              <PrefillNote draft={draft} source={source} />
              <ContactFields withKind addresses={ADDRESSES[shape.mode]} />
              {shape.authInfo && (
                <Field label={t("contacts.create.authInfo")} hint={t("contacts.create.authInfoHint")}>
                  {(control) => <TransferCodeInput name="authInfo" control={control} />}
                </Field>
              )}
              {other.section}
              <div className="flex flex-wrap gap-2">
                <SubmitButton pending={create.pending}>{t("contacts.create.submit")}</SubmitButton>
                <ResetButton draft={draft} to={EMPTY}>
                  {t("shared.form.clear")}
                </ResetButton>
              </div>
            </>
          )}
        </form>
      </FormProvider>
      <OperationOutcome operation={create} success={t("contacts.create.success", { contact: create.variables?.id.trim() || "the contact" })}>
        {(contact) => <ContactDetails contact={contact} />}
      </OperationOutcome>
    </div>
  );
}
