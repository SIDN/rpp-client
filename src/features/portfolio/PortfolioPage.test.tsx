// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answer, discoveryWith, renderPage, type Responder } from "../organisations/testSupport";
import { PortfolioPage } from "./PortfolioPage";

const render = (discovery = discoveryWith(["domainName"]), responder: Responder = () => answer({})) => renderPage(<PortfolioPage />, responder, discovery);

afterEach(() => vi.restoreAllMocks());

describe("portfolio screen", () => {
  it("waits for a connection", () => {
    render({ status: "not-started" });
    expect(screen.getByText("Connect to a server first")).toBeInTheDocument();
  });

  it("lists domain names with status, marked as synthetic, and sends nothing", () => {
    const { calls } = render();
    expect(screen.getByText("Synthetic data")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(26);
    expect(screen.getByTestId("portfolio-summary")).toHaveTextContent(/^1–25 of \d+ domain names$/);
    expect(calls).toHaveLength(0);
  });

  it("pages forward and back and changes the page size", () => {
    render();
    const firstName = within(screen.getAllByRole("row")[1]).getAllByRole("link")[0].textContent;
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByTestId("portfolio-summary")).toHaveTextContent(/^26–50 of/);
    expect(within(screen.getAllByRole("row")[1]).getAllByRole("link")[0].textContent).not.toBe(firstName);
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(within(screen.getAllByRole("row")[1]).getAllByRole("link")[0].textContent).toBe(firstName);
    fireEvent.change(screen.getByLabelText("Per page"), { target: { value: "10" } });
    expect(screen.getAllByRole("row")).toHaveLength(11);
  });

  it("shows the info of one domain name", () => {
    render();
    fireEvent.click(screen.getAllByRole("button", { name: /^Details of / })[0]);
    expect(screen.getByRole("region", { name: /^Domain info of / })).toBeInTheDocument();
  });

  it("selects rows one by one, a whole page, or every domain name", () => {
    render();
    const summary = () => screen.getByTestId("portfolio-selected");
    expect(summary()).toHaveTextContent("0 selected");
    expect(screen.getByRole("button", { name: /^Export 0 selected/ })).toBeDisabled();
    fireEvent.click(screen.getAllByRole("checkbox", { name: /^Select name-/ })[0]);
    expect(summary()).toHaveTextContent("1 selected");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all domain names on this page" }));
    expect(summary()).toHaveTextContent("25 selected");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all domain names on this page" }));
    expect(summary()).toHaveTextContent("0 selected");
    fireEvent.click(screen.getByRole("button", { name: /^Select all \d+ domain names$/ }));
    expect(Number(summary().textContent?.match(/\d+/)?.[0])).toBeGreaterThan(25);
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(summary()).toHaveTextContent("0 selected");
  });

  it("exports the selected domain names with the chosen fields", async () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((object: Blob | MediaSource) => ((blob = object as Blob), "blob:x"));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render();
    fireEvent.click(screen.getByLabelText("Status"));
    fireEvent.click(screen.getByLabelText("Name servers"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all domain names on this page" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getAllByRole("checkbox", { name: /^Select name-/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Export 26 selected to CSV" }));
    const lines = (await blob?.text())?.trimEnd().split("\r\n") ?? [];
    expect(lines[0]).toBe("Name,Name servers,Expiry date");
    expect(lines).toHaveLength(27);
  });

  it("checks an uploaded list with domain info, reads 404 as not existing, and exports the results", async () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((object: Blob | MediaSource) => ((blob = object as Blob), "blob:x"));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { calls } = render(discoveryWith(["domainName"]), (request) => {
      if (request.path.includes("gone.test")) return answer({ "@type": "problem", title: "Not found" }, { status: 404, code: "02303" });
      return answer({ "@type": "domainName", name: "here.test", status: [{ "@type": "domainStatus", label: "ok" }], expiryDate: "2027-01-01T00:00:00Z" });
    });
    fireEvent.click(screen.getByRole("tab", { name: "Check portfolio" }));
    const file = new File(["domain\nhere.test\ngone.test\n"], "list.csv", { type: "text/csv" });
    fireEvent.change(screen.getByLabelText("CSV file with domain names"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByTestId("portfolio-check-list")).toHaveTextContent("2 domain names to check"));
    fireEvent.click(screen.getByRole("button", { name: "Check domain names" }));
    await waitFor(() => expect(screen.getByTestId("portfolio-check-progress")).toHaveTextContent("2 of 2 checked"));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
    expect(screen.getByText("1 found, 1 not found, 0 errors")).toBeInTheDocument();
    expect(calls.map((call) => call.path).sort()).toEqual(["/domainNames/gone.test", "/domainNames/here.test"]);
    const checkSection = screen.getByRole("region", { name: "Check portfolio" });
    fireEvent.click(within(checkSection).getByLabelText("Expiry date"));
    fireEvent.click(within(checkSection).getByRole("checkbox", { name: "Select here.test" }));
    expect(within(checkSection).getByRole("button", { name: "Export 1 selected results to CSV" })).toBeEnabled();
    fireEvent.click(within(checkSection).getByRole("checkbox", { name: "Select all results" }));
    fireEvent.click(within(checkSection).getByRole("button", { name: "Export 2 selected results to CSV" }));
    const lines = (await blob?.text())?.trimEnd().split("\r\n") ?? [];
    expect(lines[0]).toBe("Domain name,Result,Error,Status");
    expect(lines.slice(1).sort()).toEqual(["gone.test,Does not exist,,", "here.test,Found,,ok"]);
  });
});
