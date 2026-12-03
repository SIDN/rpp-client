// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { RouterProvider } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { DiscoveryState } from "@/rpp/discovery/capability-types";
import { parseDiscoveryDocument } from "@/rpp/discovery/parseDiscoveryDocument";
import { DiscoveryContext } from "./discovery-context";
import { ConnectionProvider } from "./ConnectionProvider";
import { Providers } from "./providers";
import { createTestRouter } from "./router";

const SOURCE = {
  url: "https://rpp.example.test/.well-known/rpp",
  retrievedAt: "2026-01-01T00:00:00.000Z",
  exchangeId: "x-1",
  correlation: { clientTransactionId: null, serverTransactionId: null, resultCode: null },
};

const { snapshot } = parseDiscoveryDocument(
  {
    "@type": "discovery",
    versions: [{ version: "1.0", baseUrl: "https://rpp.example.test/rpp" }],
    environment: { name: "test", status: "stable" },
    tlds: ["example"],
    presets: [{ id: "p", version: "1.0", defaultPreset: true, extensions: [] }],
    objects: ["domainName"],
    datetime: "2026-01-01T00:00:00Z",
  },
  SOURCE,
);

function renderAt(path: string, discovery: DiscoveryState = { status: "not-started" }) {
  return render(
    <Providers>
      <ConnectionProvider>
        <DiscoveryContext.Provider value={discovery}>
          <RouterProvider router={createTestRouter([path])} />
        </DiscoveryContext.Provider>
      </ConnectionProvider>
    </Providers>,
  );
}

describe("application shell", () => {
  it("labels only Overview, Processes and Search as experimental in the sidebar", () => {
    renderAt("/");
    const nav = screen.getByRole("navigation", { name: "Primary" });
    for (const label of ["Overview", "Processes", "Search"]) {
      const link = within(nav).getByRole("link", { name: `${label} experimental` });
      expect(within(link).getByText("experimental")).toBeInTheDocument();
    }
    expect(within(nav).getAllByText("experimental")).toHaveLength(3);
  });

  it("has landmarks, a skip link and the connection status", () => {
    renderAt("/");
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent("Not connected");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("heading", { level: 1, name: "Start using RPP" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Start/ })).toHaveAttribute("aria-current", "page");
  });

  it("routes to every screen of the menu, sets the title and moves focus to the content", () => {
    renderAt("/");
    const nav = screen.getByRole("navigation", { name: "Primary" });
    fireEvent.click(within(nav).getByRole("link", { name: /Domain names/ }));
    expect(screen.getByRole("heading", { level: 1, name: "Domain names" })).toBeInTheDocument();
    expect(document.title).toBe("Domain names - RPP Client");
    expect(screen.getByRole("main")).toHaveFocus();
    expect(within(nav).getByRole("link", { name: /Domain names/ })).toHaveAttribute("aria-current", "page");

    for (const label of ["References", "Overview", "Contacts", "Hosts", "Organisations", "Users", "Messages", "Processes", "Capabilities", "Exchanges", "Schemas", "Settings", "Connection"]) {
      fireEvent.click(screen.getByRole("link", { name: new RegExp(`^${label}`) }));
      expect(screen.getByRole("heading", { level: 1, name: label })).toBeInTheDocument();
    }
  });

  it("lists Users below Organisations, each the current screen only on its own address", () => {
    renderAt("/organisations/users");
    const nav = screen.getByRole("navigation", { name: "Primary" });
    const children = within(nav).getByRole("list", { name: "Organisations" });
    expect(within(children).getByRole("link", { name: /^Users/ })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: /^Organisations/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("heading", { level: 1, name: "Users" })).toBeInTheDocument();
    expect(document.title).toBe("Users - RPP Client");

    fireEvent.click(within(nav).getByRole("link", { name: /^Organisations/ }));
    expect(screen.getByRole("heading", { level: 1, name: "Organisations" })).toBeInTheDocument();
    expect(within(children).getByRole("link", { name: /^Users/ })).not.toHaveAttribute("aria-current");
  });

  it("shows an address without a screen as not found", () => {
    renderAt("/nowhere");
    expect(screen.getByText("There is no screen at this address")).toBeInTheDocument();
    expect(document.title).toBe("Not found - RPP Client");
  });

  it("does not claim support before capabilities are read", () => {
    renderAt("/domains");
    expect(within(screen.getByRole("link", { name: /Domain names/ })).getByRole("img")).toHaveAccessibleName(/Not confirmed/);
    expect(screen.getByText("Connect to a server first")).toBeInTheDocument();
  });

  it("marks what the server offers and what it does not, in the menu and on the screen", () => {
    renderAt("/contacts", { status: "ready", snapshot });
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(within(nav).getByRole("link", { name: /Domain names/ })).getByRole("img")).toHaveAccessibleName("Offered by the server");
    expect(within(within(nav).getByRole("link", { name: /Contacts/ })).getByRole("img")).toHaveAccessibleName("Not offered by the server");
    expect(screen.getByRole("status")).toHaveTextContent("This server does not offer contacts");
    expect(screen.getByRole("banner")).toHaveTextContent("Capabilities confirmed");
    expect(screen.getByRole("banner")).toHaveTextContent("test, stable");
  });

  it("lists the screen of an extension only while the server advertises it, and marks whether it is in effect", () => {
    const before = renderAt("/");
    expect(screen.queryByRole("link", { name: /Request contacts/ })).toBeNull();
    before.unmount();

    const rri = { id: "de.denic.rpp.rri", version: "0.2.0" };
    const withRri = (defaultPreset: boolean) =>
      parseDiscoveryDocument(
        {
          "@type": "discovery",
          objects: ["domainName", "requestContact"],
          extensions: [rri],
          presets: [
            { id: "base", version: "1.0", defaultPreset: !defaultPreset, extensions: [] },
            { id: "rri", version: "1.0", defaultPreset, extensions: [rri] },
          ],
        },
        SOURCE,
      ).snapshot;
    const { unmount } = renderAt("/", { status: "ready", snapshot: withRri(true) });
    const link = within(screen.getByRole("navigation", { name: "Primary" })).getByRole("link", { name: /Request contacts/ });
    expect(link).toHaveAttribute("href", "/request-contacts");
    expect(within(link).getByRole("img")).toHaveAccessibleName("Offered by the server");
    unmount();

    renderAt("/", { status: "ready", snapshot: withRri(false) });
    const notInEffect = within(screen.getByRole("navigation", { name: "Primary" })).getByRole("link", { name: /Request contacts/ });
    expect(within(notInEffect).getByRole("img")).toHaveAccessibleName("Not offered by the server");
  });

  it("switches the preset at the top of every screen by name, keeping the screen", () => {
    const before = renderAt("/");
    expect(screen.queryByRole("combobox", { name: "Preset in use" })).toBeNull();
    before.unmount();

    const rri = { id: "de.denic.rpp.rri", version: "0.2.0" };
    const offered = parseDiscoveryDocument(
      {
        "@type": "discovery",
        objects: ["domainName", "requestContact"],
        extensions: [rri],
        presets: [
          { id: "urn:example:preset:base", version: "1.0", name: "Base", defaultPreset: true, extensions: [] },
          { id: "urn:example:preset:rri", version: "1.0", name: "RRI", defaultPreset: false, extensions: [rri] },
        ],
      },
      SOURCE,
    ).snapshot;
    renderAt("/domains", { status: "ready", snapshot: offered });
    const presetSwitch = screen.getByRole("combobox", { name: "Preset in use" });
    expect(within(screen.getByRole("banner")).getByRole("combobox", { name: "Preset in use" })).toBe(presetSwitch);
    expect(within(presetSwitch).getAllByRole("option").map((option) => option.textContent)).toEqual(["Default: Base", "Base", "RRI"]);
    expect(presetSwitch).toHaveValue("default");
    expect(presetSwitch).toHaveAttribute("title", "urn:example:preset:base, version 1.0");

    fireEvent.change(presetSwitch, { target: { value: "urn:example:preset:rri@1.0" } });
    expect(presetSwitch).toHaveValue("urn:example:preset:rri@1.0");
    expect(presetSwitch).toHaveAttribute("title", "urn:example:preset:rri, version 1.0");
    expect(screen.getByRole("heading", { level: 1, name: "Domain names" })).toBeInTheDocument();
  });

  it("shows partial and failed discovery without hiding the reason", () => {
    const { unmount } = renderAt("/", { status: "partial", snapshot, warnings: ["a", "b"] });
    expect(screen.getByRole("banner")).toHaveTextContent("Capabilities partly confirmed");
    unmount();

    renderAt("/", { status: "failed", error: new Error("Discovery answered with HTTP status 500") as never });
    expect(screen.getByRole("banner")).toHaveTextContent("Discovery answered with HTTP status 500");
  });

  it("opens the menu on a narrow screen and closes it with Escape, returning focus to the button", () => {
    renderAt("/");
    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("navigation", { name: "Primary" })).getAllByRole("link")[0]).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
  });

  it("closes the menu when a screen is chosen", () => {
    renderAt("/");
    const button = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(button);
    fireEvent.click(within(screen.getByRole("navigation", { name: "Primary" })).getByRole("link", { name: /Hosts/ }));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses the sidebar to its icons, keeps every link reachable by name, and remembers the choice", () => {
    localStorage.clear();
    const { unmount, container } = renderAt("/", { status: "ready", snapshot });
    const shell = container.firstElementChild as HTMLElement;
    expect(shell.style.getPropertyValue("--sidebar-width")).toBe("18rem");
    fireEvent.click(screen.getByRole("button", { name: "Collapse the sidebar" }));

    const expand = screen.getByRole("button", { name: "Expand the sidebar" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(shell.style.getPropertyValue("--sidebar-width")).toBe("4rem");
    const link = screen.getByRole("link", { name: /Domain names/ });
    expect(link).toHaveAttribute("title", "Domain names");
    expect(within(link).getByRole("img")).toHaveAccessibleName("Offered by the server");
    unmount();

    const again = renderAt("/");
    expect((again.container.firstElementChild as HTMLElement).style.getPropertyValue("--sidebar-width")).toBe("4rem");
    fireEvent.click(screen.getByRole("button", { name: "Expand the sidebar" }));
    expect((again.container.firstElementChild as HTMLElement).style.getPropertyValue("--sidebar-width")).toBe("18rem");
    localStorage.clear();
  });
});
