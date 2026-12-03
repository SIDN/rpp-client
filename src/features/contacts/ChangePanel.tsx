import { FormProvider, useWatch } from "react-hook-form";
import { useDraftForm, useDraftState } from "../shared/drafts";
import { ResetButton } from "../shared/DraftActions";
import { TransferCodeInput } from "../shared/TransferCodeInput";
import { t } from "@/i18n";
import { buildContactPatch, CONTACT_CLIENT_STATUSES, dataOf, describeContactOperation, editOf, hasAddress, type AddressType, type ContactData, type ContactEdit, type PostalMode } from "@/application/contacts/contactCard";
import { Callout } from "@/components/ui/callout";
import { Choice } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import type { Contact } from "@/rpp/core/types/objects";
import { OperationOutcome } from "../shared/OperationOutcome";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation, type Operation } from "../shared/useOperation";
import { UpdatePreview } from "../shared/UpdatePreview";
import { useObjectUpdate } from "../shared/useObjectUpdate";
import type { ObjectUpdate } from "@/application/updates/objectUpdate";
import { useCachedContact, useContactForm, useContactStore, useContactWorkflows, useLoadedContact } from "./contactHooks";
import { ContactDetails } from "./ContactDetails";
import { ContactFields } from "./ContactFields";
import { addressTypeOfErrors, toData, toValues, type ContactValues } from "./formValues";
import { IdField, SchemaLoading, SchemaNote, type PanelProps } from "./parts";
import {
  buildExtensionFieldPatch,
  extensionFormValuesOf,
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { ExtensionFields, ExtensionFieldsStatus } from "../shared/ExtensionFields";
import { usePresetObjectExtensionFields } from "../shared/usePresetObjectExtensionFields";
import { describeMemberOperation, useHandledMembers, useOtherMembers } from "../dynamic/OtherMembers";

/** The members of `contact.update` this screen has fields for; the schema's others are offered as generated fields. */
const HANDLED_MEMBERS = ["id", "contactInfo", "authInfo", "status", "processes"] as const;

const ADDRESSES = { both: "choose", "card-only": "international", "localized-only": "localized" } as const;

type ChangeValues = ContactValues & ExtensionFormValues & {
  clientStatuses: string[];
  authAction: "keep" | "set";
  authValue: string;
};

interface Change {
  id: string;
  update: ObjectUpdate;
}

function defaultAddressType(data: ContactData, mode: PostalMode): AddressType {
  if (mode === "localized-only" || (mode === "both" && hasAddress(data.localAddress))) return "loc";
  return "int";
}

const toChangeValues = (contact: Contact, mode: PostalMode, extensionGroups: readonly ExtensionObjectFieldGroup[]): ChangeValues => {
  const data = dataOf(contact, mode);
  return {
    ...toValues(data, defaultAddressType(data, mode)),
    clientStatuses: editOf(contact, mode).clientStatuses,
    authAction: "keep",
    authValue: "",
    ...extensionFormValuesOf(contact, extensionGroups),
  };
};
function editOfValues(values: Partial<ChangeValues>): ContactEdit {
  return {
    ...toData(values),
    clientStatuses: (values.clientStatuses ?? []).filter((label): label is string => typeof label === "string"),
    authInfo: values.authAction === "set" && values.authValue ? { action: "set", value: values.authValue } : { action: "keep" },
  };
}

/** `version` names the contact as loaded and the form's shape: what was typed for anything else is not given back. */
function ChangeForm({
  contact,
  version,
  change,
  mode,
  authInfo,
  note,
  extensionGroups,
  extensionStatus,
  extensionNote,
}: {
  contact: Contact;
  version: string;
  change: Operation<Change, Contact>;
  mode: PostalMode;
  authInfo: boolean;
  note: string | undefined;
  extensionGroups: readonly ExtensionObjectFieldGroup[];
  extensionStatus: "ready" | "failed";
  extensionNote: string | undefined;
}) {
  const loaded = toChangeValues(contact, mode, extensionGroups);
  const draft = useDraftForm<ChangeValues>("contacts/change", loaded, version);
  const { form } = draft;
  const values = useWatch({ control: form.control });
  const handled = useHandledMembers(HANDLED_MEMBERS, extensionGroups);
  const other = useOtherMembers({ draftKey: "contacts/change.other", type: "contact", definition: "contact.update", handled, current: contact });
  const operations = [
    ...buildContactPatch(contact, editOfValues(values as Partial<ChangeValues>), mode),
    ...buildExtensionFieldPatch(contact, extensionGroups, values),
    ...other.operations,
  ];
  const plan = useObjectUpdate("contact.update", contact, operations);

  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit(
          () => other.submit().ok && plan.update && change.start({ id: contact.id, update: plan.update }),
          (errors) => {
            const type = addressTypeOfErrors(errors);
            if (type) form.setValue("addressType", type);
          },
        )}
        noValidate
        className="flex max-w-xl flex-col gap-8"
      >
        <h3>
          {t("contacts.change.heading")} <code>{contact.id}</code>
        </h3>
        <SchemaNote note={note} />
        <ContactFields addresses={ADDRESSES[mode]} />
        {other.section}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium">{t("contacts.change.locksTitle")}</legend>
          {CONTACT_CLIENT_STATUSES.map((label) => (
            <Choice key={label} type="checkbox" value={label} label={<code>{label}</code>} {...form.register("clientStatuses")} />
          ))}
          <p className="text-sm text-muted-foreground">{t("contacts.change.locksDescription")}</p>
        </fieldset>

        {authInfo && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-medium">{t("contacts.change.transferPassword")}</legend>
            <Choice type="radio" value="keep" label={t("contacts.change.authInfoKeep")} {...form.register("authAction")} />
            <Choice type="radio" value="set" label={t("contacts.change.authInfoSet")} {...form.register("authAction")} />
            {values.authAction === "set" && (
              <Field label={t("contacts.change.newAuthInfo")} hint={t("contacts.change.newAuthInfoHint")}>
                {(control) => <TransferCodeInput name="authValue" control={control} />}
              </Field>
            )}
          </fieldset>
        )}

        <ExtensionFieldsStatus status={extensionStatus} note={extensionNote} />
        <ExtensionFields groups={extensionGroups} disabled={values.extensionDisabled ?? []} current={contact} />

        <section aria-label={t("contacts.change.changesLabel")} className="flex flex-col gap-2 rounded-md border border-border p-4">
          <h4 className="font-semibold">{t("contacts.change.changesTitle")}</h4>
          {operations.length === 0 ? (
            <p className="text-muted-foreground">{t("contacts.change.nothingChanged")}</p>
          ) : (
            <ul className="list-disc pl-5">
              {operations.map((operation, index) => (
                <li key={index}>{other.operations.includes(operation) ? describeMemberOperation(operation) : describeContactOperation(operation)}</li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">
            {t("contacts.change.changesDescription")}
          </p>
          <UpdatePreview plan={plan} />
        </section>

        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={change.pending} disabled={!plan.update}>
            {t("contacts.change.submit")}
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

export function ChangePanel({ id, onIdChange }: PanelProps) {
  const workflows = useContactWorkflows();
  const store = useContactStore();
  const contact = useCachedContact(id);
  const extensionFields = usePresetObjectExtensionFields("contact", "update");
  const shape = useContactForm();
  const mode = shape.status === "ready" ? shape.mode : "both";
  const { setLoaded } = useLoadedContact();
  const [loadGeneration, setLoadGeneration] = useDraftState("contacts/change.loadGeneration", 0);

  const load = useOperation(
    (variables: string, signal) => workflows.info(variables, { signal }),
    (result, variables) => {
      if (!result.data) return;
      store.remember(variables, result.data);
      setLoaded(variables);
      setLoadGeneration(loadGeneration + 1);
    },
    { keep: "contacts/change.load" },
  );
  // Held here, not in the form: the form starts over when the saved contact replaces the loaded one.
  const change = useOperation(
    (variables: Change, signal) => workflows.update(variables.id, variables.update, { signal }),
    (result, variables) => {
      if (result.data) store.remember(variables.id, result.data);
      else store.forget(variables.id);
    },
    { keep: "contacts/change.change" },
  );
  const defaultAddress = contact ? defaultAddressType(dataOf(contact, mode), mode) : undefined;
  const formVersion = JSON.stringify([contact?.id, mode, shape.status === "ready" ? shape.authInfo : false, contact && editOf(contact, mode), extensionFields.signature, loadGeneration, defaultAddress]);

  return (
    <div className="flex flex-col gap-8">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          load.start(id);
        }}
        className="flex max-w-xl flex-col gap-5"
      >
        <IdField id={id} onIdChange={onIdChange} />
        <p className="text-sm text-muted-foreground">{t("contacts.change.loadDescription")}</p>
        <div>
          <SubmitButton pending={load.pending}>{contact ? t("contacts.change.loadAgain") : t("contacts.change.loadContact")}</SubmitButton>
        </div>
      </form>
      <OperationOutcome among={[load, change]} operation={load} success={t("contacts.change.loadedSuccess")} />

      {!contact && !load.pending && !load.failure && !load.cancelled && !load.result && (
        <Callout tone="info" title={t("contacts.change.loadPromptTitle")}>
          {t("contacts.change.loadPromptDescription")}
        </Callout>
      )}
      {contact && shape.status === "loading" && <SchemaLoading />}
      {contact && extensionFields.status === "loading" && <ExtensionFieldsStatus status="loading" note={undefined} />}
      {contact && shape.status === "ready" && extensionFields.status !== "loading" && (
        <ChangeForm
          key={formVersion}
          version={formVersion}
          contact={contact}
          change={change}
          mode={mode}
          authInfo={shape.authInfo}
          note={shape.note}
          extensionGroups={extensionFields.groups}
          extensionStatus={extensionFields.status}
          extensionNote={extensionFields.note}
        />
      )}
      <OperationOutcome among={[load, change]} operation={change} success={t("contacts.change.success", { contact: change.variables?.id ?? "the contact" })}>
        {(changed) => <ContactDetails contact={changed} />}
      </OperationOutcome>
    </div>
  );
}
