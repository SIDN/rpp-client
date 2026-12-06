import { isStructuredFieldToken } from "@/rpp/client/serverDebugLog";

/** What the Client screen offers for the server's debug log: none, one of the proxy's default categories, or a list of one's own. */
export type DebugLogChoice = "off" | "wire" | "proxy" | "custom";

/** The choice that shows the stored categories. */
export function choiceOf(categories: readonly string[]): DebugLogChoice {
  if (categories.length === 0) return "off";
  if (categories.length === 1 && (categories[0] === "wire" || categories[0] === "proxy")) return categories[0];
  return "custom";
}

/** The categories of a choice other than `custom`. */
export function categoriesOf(choice: Exclude<DebugLogChoice, "custom">): readonly string[] {
  return choice === "off" ? [] : [choice];
}

export type ParsedCategories = { ok: true; categories: string[] } | { ok: false; invalid: string[] };

/** Categories typed by hand, separated by commas or spaces. Each has to be a token (RFC 9651), or the server ignores the field. */
export function parseCategories(text: string): ParsedCategories {
  const words = text.split(/[\s,]+/).filter(Boolean);
  const invalid = words.filter((word) => !isStructuredFieldToken(word));
  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, categories: [...new Set(words)] };
}
