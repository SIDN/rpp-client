import { ArrowDown, ArrowUp, Copy, Plus, Puzzle, X } from "lucide-react";
import {
  errorId,
  getTemplate,
  getUiOptions,
  type ArrayFieldItemTemplateProps,
  type DescriptionFieldProps,
  type FieldErrorProps,
  type FieldTemplateProps,
  type IconButtonProps,
  type TitleFieldProps,
} from "@rjsf/utils";
import { createElement, type ReactNode } from "react";
import { MEMBER_KEYWORD } from "@/rpp/schemas/formSchema";
import { ORIGIN_OPTION } from "./uiSchema";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * The look of generated forms: the core theme of react-jsonschema-form with this client's labels, buttons and errors.
 * Each field shows its display label and, beside it, the protocol identifier it fills; a member an extension adds to
 * the object is marked with the definition it comes from.
 */

function Identifier({ schema }: { schema: Record<string, unknown> }) {
  const member = schema[MEMBER_KEYWORD];
  return typeof member === "string" ? <code className="text-xs font-normal text-muted-foreground">{member}</code> : null;
}

function Origin({ origin }: { origin: unknown }) {
  if (typeof origin !== "string") return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm bg-info-soft px-1.5 py-0.5 text-xs font-normal text-info-ink"
      title={t("dynamic.form.originTitle", { definition: origin })}
    >
      <Puzzle aria-hidden className="size-3" />
      <span className="sr-only">{t("dynamic.form.originPrefix")}</span>
      <code>{origin}</code>
    </span>
  );
}

export function FieldTemplate(props: FieldTemplateProps) {
  const {
    id,
    label,
    children,
    errors,
    help,
    description,
    hidden,
    required,
    displayLabel,
    registry,
    uiSchema,
    schema,
    rawErrors,
    hideError,
    classNames,
    style,
  } = props;
  const options = getUiOptions(uiSchema);
  // The form library looks its templates up by name; they are components declared once, not made during render.
  const wrapIfAdditional = getTemplate("WrapIfAdditionalTemplate", registry, options);
  if (hidden) return <div className="hidden">{children}</div>;
  const isCheckbox = options.widget === "checkbox" || schema.type === "boolean";
  const invalid = !hideError && (rawErrors?.length ?? 0) > 0;
  return createElement(
    wrapIfAdditional,
    { ...props, classNames: cn(classNames, invalid && "has-error"), style },
    <>
      {displayLabel && !isCheckbox && label && (
        <label htmlFor={id} className="rjsf-label">
          <span className="font-medium">{label}</span>
          {required && (
            <span className="text-danger-ink" aria-hidden>
              *
            </span>
          )}
          {required && <span className="sr-only">{t("dynamic.form.required")}</span>}
          <Identifier schema={schema} />
          <Origin origin={options[ORIGIN_OPTION]} />
        </label>
      )}
      {displayLabel && description}
      {children}
      {errors}
      {help}
    </>,
  );
}

export function TitleFieldTemplate({ id, title, required, schema, uiSchema, optionalDataControl }: TitleFieldProps) {
  const options = getUiOptions(uiSchema);
  return (
    <legend id={id} className="rjsf-legend">
      <span className="font-semibold">{title}</span>
      {required && (
        <span className="text-danger-ink" aria-hidden>
          *
        </span>
      )}
      <Identifier schema={schema as Record<string, unknown>} />
      <Origin origin={options[ORIGIN_OPTION]} />
      {optionalDataControl}
    </legend>
  );
}

export function DescriptionFieldTemplate({ id, description }: DescriptionFieldProps) {
  if (!description) return null;
  return (
    <p id={id} className="text-sm text-muted-foreground">
      {description}
    </p>
  );
}

export function FieldErrorTemplate({ errors = [], fieldPathId }: FieldErrorProps) {
  const shown = errors.filter((error): error is NonNullable<typeof error> => Boolean(error));
  if (shown.length === 0) return null;
  return (
    <ul id={errorId(fieldPathId)} className="flex flex-col gap-0.5 text-sm font-medium text-danger-ink">
      {shown.map((error, index) => (
        <li key={index}>{error as ReactNode}</li>
      ))}
    </ul>
  );
}

export function IconButton({ icon, label, className, iconType, uiSchema, registry, ...props }: IconButtonProps & { icon: ReactNode; label: string }) {
  void uiSchema;
  void registry;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-input bg-surface text-surface-foreground hover:bg-muted disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
        iconType === "danger" && "text-danger-ink",
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
}

export function AddButton({ className, uiSchema, registry, ...props }: IconButtonProps) {
  void uiSchema;
  void registry;
  return (
    <div className={cn("rjsf-add", className)}>
      <button
        type="button"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-surface px-3 text-sm font-medium hover:bg-muted disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4"
        {...props}
      >
        <Plus aria-hidden />
        {t("dynamic.form.addItem")}
      </button>
    </div>
  );
}

export const RemoveButton = (props: IconButtonProps) => <IconButton {...props} iconType="danger" icon={<X aria-hidden />} label={t("dynamic.form.remove")} />;
export const MoveUpButton = (props: IconButtonProps) => <IconButton {...props} icon={<ArrowUp aria-hidden />} label={t("dynamic.form.moveUp")} />;
export const MoveDownButton = (props: IconButtonProps) => <IconButton {...props} icon={<ArrowDown aria-hidden />} label={t("dynamic.form.moveDown")} />;
export const CopyButton = (props: IconButtonProps) => <IconButton {...props} icon={<Copy aria-hidden />} label={t("dynamic.form.copy")} />;
export const ClearButton = (props: IconButtonProps) => <IconButton {...props} icon={<X aria-hidden />} label={t("dynamic.form.clear")} />;

export function ArrayFieldItemTemplate({ children, className, buttonsProps, hasToolbar, registry, uiSchema }: ArrayFieldItemTemplateProps) {
  const itemButtons = getTemplate("ArrayFieldItemButtonsTemplate", registry, getUiOptions(uiSchema));
  return (
    <div className={cn("rjsf-array-item", className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {hasToolbar && <div className="flex shrink-0 gap-1 pt-6">{createElement(itemButtons, buttonsProps)}</div>}
    </div>
  );
}
