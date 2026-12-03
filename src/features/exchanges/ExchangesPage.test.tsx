// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionContext, type ConnectionApi } from "@/app/connection-context";
import { createSession, type Session } from "@/application/connection/session";
import { DEFAULT_PRESET_SETTINGS } from "@/config/connectionProfile";
import { ExchangesPage } from "./ExchangesPage";

const PROFILE = { baseUrl: "https://rpp.example.test/rpp", allowInsecureHttp: false, auth: { type: "basic", username: "u", organisation: "ORG-1" }, preset: DEFAULT_PRESET_SETTINGS, updateMode: "partial" } as const;

const rpp = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/rpp+json", "RPP-Code": "01000", "RPP-Svtrid": "S-9", ...init.headers },
  });

function newSession(respond: (url: string) => Response | Promise<Response>) {
  return createSession(PROFILE, { password: "hunter2" }, { fetch: async (input) => respond(String(input)) });
}

function renderPage(session: Session | undefined, entry = "/developer/exchanges") {
  const api = { session } as ConnectionApi;
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ConnectionContext.Provider value={api}>
        <ExchangesPage />
      </ConnectionContext.Provider>
    </MemoryRouter>,
  );
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

describe("exchanges screen", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("asks for a connection when there is none", () => {
    renderPage(undefined);
    expect(screen.getByText("Connect to a server first")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Set up a connection" })).toHaveAttribute("href", "/connection");
  });

  it("says so when nothing has been sent", () => {
    renderPage(newSession(() => rpp({})));
    expect(screen.getByText("Nothing has been sent yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
  });

  it("shows request and response details, newest first, with secrets removed", async () => {
    const session = newSession((url) =>
      url.endsWith("/missing") ? rpp({ title: "Not found" }, { status: 404, headers: { "RPP-Code": "02303" } }) : rpp({ name: "example.test", password: "hunter2" }),
    );
    await session.transport.send({ method: "GET", target: "domainNames/example.test" });
    await session.transport.send({ method: "POST", target: "domainNames/missing", body: { name: "x", authInfo: "s3cret" } });
    renderPage(session);

    const list = screen.getByRole("list", { name: "Exchanges" });
    const rows = within(list).getAllByRole("button");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("POST");
    expect(rows[0]).toHaveTextContent("404");
    expect(rows[0]).toHaveAttribute("aria-current", "true");

    expect(screen.getByRole("heading", { level: 2, name: /POST/ })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Request headers" })).toHaveTextContent("[REDACTED]");
    const requestBody = screen.getByLabelText("Request body, formatted");
    expect(requestBody).toHaveTextContent('"authInfo": "[REDACTED]"');
    expect(screen.getByLabelText("Response body, formatted")).toHaveTextContent('"title": "Not found"');
    expect(screen.getAllByText("02303").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("link", { name: "Open as raw request" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("hunter2");
    expect(document.body.textContent).not.toContain("s3cret");

    fireEvent.click(rows[1] as HTMLElement);
    expect(screen.getByRole("heading", { level: 2, name: /GET/ })).toBeInTheDocument();
    expect(screen.getByText("The request has no body.")).toBeInTheDocument();
    expect(screen.getAllByText("S-9").length).toBeGreaterThanOrEqual(1);
  });

  it("selects the exchange a link names, and says so when it is no longer kept", async () => {
    const session = newSession(() => rpp({}));
    await session.transport.send({ method: "GET", target: "domainNames/a" });
    await session.transport.send({ method: "GET", target: "hosts/b" });
    const first = session.exchanges.entries().find((record) => record.request.url.endsWith("/domainNames/a"));
    const view = renderPage(session, `/developer/exchanges?exchange=${first?.id}`);
    expect(screen.getByRole("heading", { level: 2, name: /domainNames\/a/ })).toBeInTheDocument();
    view.unmount();

    renderPage(session, "/developer/exchanges?exchange=gone-1");
    expect(screen.getByText("Exchange gone-1 is no longer kept")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /hosts\/b/ })).toBeInTheDocument();
  });

  it("shows why there was no response", async () => {
    const session = newSession(() => {
      throw new TypeError("Failed to fetch");
    });
    await session.transport.send({ method: "GET", target: "x" }).catch(() => undefined);
    renderPage(session);
    expect(screen.getByRole("alert")).toHaveTextContent("No response");
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to fetch");
  });

  it("filters, follows new exchanges and clears", async () => {
    const session = newSession(() => rpp({}));
    await session.transport.send({ method: "GET", target: "domainNames/a" });
    await session.transport.send({ method: "GET", target: "hosts/b" });
    renderPage(session);

    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "hosts" } });
    expect(within(screen.getByRole("list", { name: "Exchanges" })).getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2 exchange(s)");

    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "nothing like it" } });
    expect(screen.getByText("No exchange matches the filter")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter"), { target: { value: "" } });
    await act(async () => {
      await session.transport.send({ method: "GET", target: "contacts/c" });
    });
    expect(screen.getByRole("status")).toHaveTextContent("3 exchange(s)");
    expect(screen.getByRole("heading", { level: 2, name: /contacts\/c/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Nothing has been sent yet")).toBeInTheDocument();
  });

  it("copies the raw request and response with secrets still redacted", async () => {
    const writeText = vi.fn(async () => undefined);
    stubClipboard(writeText);
    const session = newSession(() => rpp({ name: "example.test", password: "hunter2" }));
    await session.transport.send({ method: "POST", target: "domainNames", body: { name: "x", authInfo: "s3cret" } });
    renderPage(session);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy request" }));
    });
    const request = String(writeText.mock.calls.at(-1)?.at(0));
    expect(request).toMatch(/^POST https:\/\/rpp\.example\.test\/rpp\/domainNames\n/);
    expect(request).toContain("authorization: [REDACTED]");
    expect(request).toContain('"authInfo":"[REDACTED]"');
    expect(screen.getByText(/Copied to the clipboard/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy response" }));
    });
    const response = String(writeText.mock.calls.at(-1)?.at(0));
    expect(response).toMatch(/^HTTP 200/);
    expect(response).toContain("rpp-svtrid: S-9");
    expect(response).toContain('"password":"[REDACTED]"');

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy both" }));
    });
    expect(String(writeText.mock.calls.at(-1)?.at(0))).toBe(`${request}\n\n${response}`);

    const everything = writeText.mock.calls.map((call) => String(call.at(0))).join("\n");
    expect(everything).not.toContain("hunter2");
    expect(everything).not.toContain("s3cret");
  });

  it("says so when the browser does not allow copying", async () => {
    stubClipboard(async () => {
      throw new DOMException("Denied", "NotAllowedError");
    });
    const session = newSession(() => rpp({}));
    await session.transport.send({ method: "GET", target: "x" });
    renderPage(session);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy request" }));
    });
    expect(screen.getByText(/did not allow copying/)).toBeInTheDocument();
  });

  it("says so when there is no clipboard at all", async () => {
    const session = newSession(() => rpp({}));
    await session.transport.send({ method: "GET", target: "x" });
    renderPage(session);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy both" }));
    });
    expect(screen.getByText(/did not allow copying/)).toBeInTheDocument();
  });

  describe("replay", () => {
    it("opens the request for editing, sends the change and shows the new exchange", async () => {
      const seen: { url: string; headers: Headers; body: unknown }[] = [];
      const session = createSession(PROFILE, { password: "hunter2" }, {
        fetch: async (input, init) => {
          seen.push({ url: String(input), headers: new Headers(init?.headers), body: init?.body });
          return rpp({ name: "example.test" });
        },
      });
      await session.transport.send({ method: "POST", target: "domainNames", body: { name: "example.test", authInfo: "s3cret" }, headers: { "X-Trace": "abc" } });
      renderPage(session);

      fireEvent.click(screen.getByRole("button", { name: "Replay request" }));
      const dialog = screen.getByRole("dialog", { name: "Replay request" });
      expect(within(dialog).getByText("Redacted values")).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Path or address")).toHaveValue("domainNames");
      const headers = within(dialog).getByLabelText("Headers") as HTMLTextAreaElement;
      expect(headers.value).toContain("accept:");
      expect(headers.value).toContain("content-type:");
      expect(headers.value).toContain("rpp-cltrid:");
      expect(headers.value).not.toMatch(/authorization/i);
      expect(headers.value).toContain("x-trace: abc");
      expect(within(dialog).queryByLabelText(/^Send the credentials/)).not.toBeInTheDocument();

      fireEvent.change(within(dialog).getByLabelText("Body"), { target: { value: '{"name":"other.test"}' } });
      fireEvent.change(headers, { target: { value: headers.value.replace("x-trace: abc", "X-Trace: changed") } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(seen).toHaveLength(2);
      expect(seen[1]?.body).toBe('{"name":"other.test"}');
      expect(seen[1]?.headers.get("x-trace")).toBe("changed");
      expect(seen[1]?.headers.get("accept")).toBe("application/rpp+json");
      expect(seen[1]?.headers.get("content-type")).toBe("application/rpp+json");
      expect(seen[1]?.headers.get("rpp-cltrid")).toBe(seen[0]?.headers.get("rpp-cltrid"));
      expect(seen[1]?.headers.get("authorization")).toMatch(/^Basic /);
      expect(session.exchanges.entries()).toHaveLength(2);
      const rows = within(screen.getByRole("list", { name: "Exchanges" })).getAllByRole("button");
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveAttribute("aria-current", "true");
      expect(screen.getByLabelText("Request body, formatted")).toHaveTextContent('"other.test"');
    });

    it("keeps the dialog open with the reason when the request cannot be sent", async () => {
      const session = newSession(() => rpp({}));
      await session.transport.send({ method: "GET", target: "domainNames/example.test" });
      renderPage(session);

      fireEvent.click(screen.getByRole("button", { name: "Replay request" }));
      const dialog = screen.getByRole("dialog", { name: "Replay request" });
      fireEvent.change(within(dialog).getByLabelText("Body"), { target: { value: "{not json" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
      expect(await within(dialog).findByText(/The body is not valid JSON/)).toBeInTheDocument();
      expect(session.exchanges.entries()).toHaveLength(1);

      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
