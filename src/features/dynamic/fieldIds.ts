/** The id the form library gives the field at these keys (see `SchemaForm`). */
export const fieldIdOf = (idPrefix: string, keys: readonly string[]) => [idPrefix, ...keys].join(ID_SEPARATOR);
export const ID_SEPARATOR = "__";

/**
 * Takes the person to a field: the one at the keys, or the nearest group around it the form shows (a member that is
 * missing inside an optional group the form has not opened yet). Scrolls it into view and focuses its first control.
 */
export function goToField(idPrefix: string, keys: readonly string[]): void {
  let target: HTMLElement | null = null;
  for (let at = keys.length; at >= 0 && !target; at--) target = document.getElementById(fieldIdOf(idPrefix, keys.slice(0, at)));
  if (!target) return;
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView?.({
    block: "center",
    behavior: reduce ? "auto" : "smooth",
  });
  const control = target.matches("input, select, textarea, button") ? target : target.querySelector<HTMLElement>("input, select, textarea, button");
  (control ?? target).focus({ preventScroll: true });
}
