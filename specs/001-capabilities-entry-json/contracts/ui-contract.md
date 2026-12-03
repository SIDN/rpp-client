# UI Contract: entry JSON disclosure

- Rendered once per profile (inside the existing profile list item), per preset article and per extension article.
- Collapsed by default; a `<summary>` toggles it.
- Content: `JSON.stringify(entry, null, 2)` in a focusable, scrollable `<pre>`.
- Accessible name of the pre includes the entry reference (e.g. "JSON of preset foo 1.0").
- Not rendered when the raw entry cannot be found.
- Text keys are added to every locale file.
