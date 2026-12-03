import Form from "@rjsf/core";
import type { UiSchema } from "@rjsf/utils";
import { customizeValidator } from "@rjsf/validator-ajv8";
import Ajv2020 from "ajv/dist/2020.js";
import { useMemo, type ReactNode } from "react";
import type { SchemaNode } from "@/rpp/schemas/schemaWalk";
import { errorSchemaOf, type FormIssue } from "./formIssues";
import { ID_SEPARATOR } from "./fieldIds";
import { IssueSummary } from "./IssueSummary";
import { templates, translateString } from "./schemaFormTemplates";
import "./schemaForm.css";

// The form library's validator only works out which branch of a schema applies (oneOf, if/then); whether the value
// may be sent is checked against the server's own definition (see `useSchemaForm`). Server schemas are JSON Schema 2020-12.
const validator = customizeValidator({
  AjvClass: Ajv2020 as never,
  ajvOptionsOverrides: { strict: false },
});

const DEFAULT_FORM_STATE = {
  emptyObjectFields: "skipEmptyDefaults",
  arrayMinItems: { populate: "never" },
  constAsDefaults: "never",
} as const;

export interface SchemaFormProps {
  /** The form schema, from `formSchemaOf` or `formSchemaForMembers`. */
  schema: SchemaNode;
  uiSchema?: UiSchema;
  /** Unique on the page: every panel stays mounted. */
  idPrefix: string;
  value: unknown;
  onChange(value: unknown): void;
  /** The problems to show; shown once the person has tried to send. */
  issues: readonly FormIssue[];
  showIssues: boolean;
  /** Changes on each attempt to send, so that the summary takes focus. */
  attempt: number;
  onSubmit(): void;
  disabled?: boolean;
  /** The buttons of the form. Without them, the form has none and is part of a larger form (see `embedded`). */
  children?: ReactNode;
  /** The fields only, inside a form of the screen: no form element of its own and no summary. */
  embedded?: boolean;
}

/**
 * A form generated from a JSON Schema with react-jsonschema-form. The fields show their own problems; the summary
 * above lists all of them with breadcrumbs that lead to the field.
 */
export function SchemaForm({
  schema,
  uiSchema,
  idPrefix,
  value,
  onChange,
  issues,
  showIssues,
  attempt,
  onSubmit,
  disabled,
  children,
  embedded = false,
}: SchemaFormProps) {
  const extraErrors = useMemo(() => (showIssues ? errorSchemaOf(issues) : undefined), [issues, showIssues]);
  const fullUiSchema = useMemo<UiSchema>(() => ({ ...uiSchema, "ui:submitButtonOptions": { norender: true } }), [uiSchema]);
  return (
    <div className="flex flex-col gap-5">
      {showIssues && !embedded && <IssueSummary issues={issues} idPrefix={idPrefix} focusKey={attempt} />}
      <Form
        schema={schema}
        uiSchema={fullUiSchema}
        validator={validator}
        templates={templates}
        translateString={translateString}
        idPrefix={idPrefix}
        idSeparator={ID_SEPARATOR}
        formData={value}
        disabled={disabled}
        noValidate
        noHtml5Validate
        showErrorList={false}
        extraErrors={extraErrors}
        experimental_defaultFormStateBehavior={DEFAULT_FORM_STATE}
        tagName={embedded ? "div" : "form"}
        className="rjsf flex max-w-2xl flex-col gap-6"
        onChange={(event) => onChange(event.formData)}
        onSubmit={() => onSubmit()}
      >
        {children ?? <></>}
      </Form>
    </div>
  );
}
