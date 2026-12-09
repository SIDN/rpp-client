// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { createSession, type Session } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import { OperationExchanges } from "./OperationExchanges";

const PROFILE = { baseUrl: "https://rpp.example.test/rpp", allowInsecureHttp: false, auth: { type: "basic", username: "u", organisation: "ORG-1" }, preset: DEFAULT_PRESET_SETTINGS, updateMode: "partial" } as const;

async function gzipBase64(text: string): Promise<string> {
  const stream = (new Response(text).body as ReadableStream<BufferSource>).pipeThrough(new CompressionStream("gzip"));
  return btoa(String.fromCharCode(...new Uint8Array(await new Response(stream).arrayBuffer())));
}

function session(headers: Record<string, string> = {}, categories: readonly string[] = []) {
  return createSession(PROFILE, { password: "hunter2" }, {
    fetch: async () => new Response('{"name":"example.test","authInfo":"s3cret"}', { headers: { "Content-Type": "application/rpp+json", "RPP-Code": "01000", ...headers } }),
    debugLogCategories: () => categories,
  });
}

function renderFor(current: Session, ids: readonly string[]) {
  return render(
    <MemoryRouter>
      <ConnectionContext.Provider value={{ session: current } as ConnectionApi}>
        <OperationExchanges ids={ids} />
      </ConnectionContext.Provider>
    </MemoryRouter>,
  );
}

/** Opens a disclosure the way a click on its summary does. */
function open(summary: string) {
  const details = screen.getByText(summary).closest("details") as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  return details;
}

describe("exchanges of an action", () => {
  it("shows nothing without exchanges", () => {
    const { container } = renderFor(session(), []);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the redacted exchange only when opened, with a link to the Exchanges screen", async () => {
    const current = session();
    const response = await current.transport.send({ method: "GET", target: "domainNames/example.test" });
    renderFor(current, [response.exchangeId]);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("Show the server log")).not.toBeInTheDocument();
    const details = open("Show the exchange");
    expect(within(details).getByText("/rpp/domainNames/example.test")).toBeInTheDocument();
    expect(within(details).getByRole("table", { name: "Request headers" })).toHaveTextContent("[REDACTED]");
    expect(within(details).getByLabelText("Response body, formatted")).toHaveTextContent('"authInfo": "[REDACTED]"');
    expect(within(details).getByRole("link", { name: "Open on the Exchanges screen" })).toHaveAttribute("href", expect.stringContaining(response.exchangeId));
  });

  it("says how many exchanges are no longer kept", async () => {
    const current = session();
    const response = await current.transport.send({ method: "GET", target: "a" });
    renderFor(current, [response.exchangeId, "gone-1"]);
    const details = open("Show the 2 exchanges");
    expect(within(details).getByText(/1 exchange is no longer kept/)).toBeInTheDocument();
  });

  it("shows the server log of the exchanges that asked for one or carry one", async () => {
    const value = `:${await gzipBase64('2026-12-06 18:07:46,550 DEBUG tcp_client: Sent message: <a><b>x</b></a>')}:`;
    const current = session({ "RPP-Debug-Log": value }, ["wire"]);
    const response = await current.transport.send({ method: "GET", target: "a" });
    renderFor(current, [response.exchangeId]);

    const details = open("Show the server log");
    expect(within(details).getByText("RPP-Debug: wire")).toBeInTheDocument();
    expect(await within(details).findByLabelText("Server debug log, formatted", { selector: "pre" })).toHaveTextContent("Sent message:");
  });

  it("says when the server sent no log although one was asked for", async () => {
    const current = session({}, ["wire"]);
    const response = await current.transport.send({ method: "GET", target: "a" });
    renderFor(current, [response.exchangeId]);
    const details = open("Show the server log");
    expect(within(details).getByText("The server sent no log")).toBeInTheDocument();
  });
});
