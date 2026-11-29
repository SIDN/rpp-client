export type RppDraft = "core" | "dataObjects" | "json";

/** One citation of a document in the references of an RPP draft. */
export interface Citation {
  draft: RppDraft;
  normative: boolean;
}

export interface Reference {
  id: string;
  /** The document's number or short name, such as RFC 9110. */
  label: string;
  /** The body that publishes it, for documents that are not from the IETF. */
  publisher?: string;
  title: string;
  url: string;
  citedBy: readonly Citation[];
}
