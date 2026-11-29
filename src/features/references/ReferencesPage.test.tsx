// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INTERNET_DRAFTS, OTHER_STANDARDS, RFCS, RPP_DRAFTS } from "./references";
import { ReferencesPage } from "./ReferencesPage";

const ALL = [...RPP_DRAFTS, ...RFCS, ...INTERNET_DRAFTS, ...OTHER_STANDARDS];

describe("references", () => {
  it("lists every document once, with a secure link, and names the publisher of what is not from the IETF", () => {
    expect(new Set(ALL.map((reference) => reference.id)).size).toBe(ALL.length);
    for (const reference of ALL) expect(reference.url, reference.id).toMatch(/^https:\/\//);
    for (const reference of OTHER_STANDARDS) expect(reference.publisher, reference.id).toBeTruthy();
    for (const reference of [...RFCS, ...INTERNET_DRAFTS, ...OTHER_STANDARDS]) expect(reference.citedBy.length, reference.id).toBeGreaterThan(0);
  });

  it("shows each group as a table with links that open in a new tab", () => {
    render(<ReferencesPage />);
    expect(screen.getByRole("status")).toHaveTextContent(`${ALL.length} of ${ALL.length} documents.`);
    const rfcs = screen.getByRole("table", { name: "IETF RFCs" });
    const http = within(rfcs).getByRole("row", { name: /RFC 9110/ });
    expect(within(http).getByRole("link", { name: /HTTP Semantics/ })).toHaveAttribute("href", "https://www.rfc-editor.org/info/rfc9110");
    expect(within(http).getByRole("link", { name: /HTTP Semantics/ })).toHaveAttribute("target", "_blank");
    expect(within(http).getAllByRole("cell")[1]).toHaveTextContent("Core");
    expect(screen.getByRole("table", { name: "Standards from other bodies" })).toHaveTextContent("WHATWG");
  });

  it("finds a document by number or title and by the draft that cites it", () => {
    render(<ReferencesPage />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Find a document" }), { target: { value: "rfc9110" } });
    expect(screen.getByRole("status")).toHaveTextContent(`1 of ${ALL.length} documents.`);
    expect(screen.queryByRole("table", { name: "The RPP drafts" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox", { name: "Find a document" }), { target: { value: "semantic versioning" } });
    expect(screen.getByRole("link", { name: /Semantic Versioning 2\.0\.0/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Cited by" }), { target: { value: "json" } });
    expect(screen.getByRole("heading", { name: "No document matches" })).toBeInTheDocument();
  });
});
