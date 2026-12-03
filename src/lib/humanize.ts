/**
 * A display label for a protocol identifier written in lower camel case, such as `orbitalPeriod` → "Orbital period".
 * Only for showing next to the identifier; the identifier itself is what is sent and stays visible.
 */
export function humanizeIdentifier(identifier: string): string {
  const words = identifier
    .replace(/^ext\./, "")
    .replace(/[._-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return words === "" ? identifier : words.charAt(0).toUpperCase() + words.slice(1);
}
