import { englishStringTranslator, TranslatableString, type TemplatesType } from "@rjsf/utils";
import { t } from "@/i18n";
import {
  AddButton,
  ArrayFieldItemTemplate,
  ClearButton,
  CopyButton,
  DescriptionFieldTemplate,
  FieldErrorTemplate,
  FieldTemplate,
  MoveDownButton,
  MoveUpButton,
  RemoveButton,
  TitleFieldTemplate,
} from "./schemaFormTheme";

export const templates: Partial<TemplatesType> = {
  FieldTemplate,
  TitleFieldTemplate,
  DescriptionFieldTemplate,
  FieldErrorTemplate,
  ArrayFieldItemTemplate,
  ButtonTemplates: {
    AddButton,
    RemoveButton,
    MoveUpButton,
    MoveDownButton,
    CopyButton,
    ClearButton,
  } as Partial<TemplatesType["ButtonTemplates"]> as TemplatesType["ButtonTemplates"],
};

/** The form library's own words in the language of the client; anything not listed stays in English. */
export function translateString(key: TranslatableString, params?: string[]): string {
  switch (key) {
    case TranslatableString.EmptyArray:
      return t("dynamic.form.emptyArray");
    case TranslatableString.ArrayItemTitle:
      return t("dynamic.form.item");
    case TranslatableString.YesLabel:
      return t("dynamic.form.yes");
    case TranslatableString.NoLabel:
      return t("dynamic.form.no");
    case TranslatableString.OptionPrefix:
      return t("dynamic.form.option", { number: params?.[0] ?? "" });
    default:
      return englishStringTranslator(key, params);
  }
}
