// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { StartPage } from "./StartPage";

function Location() {
  const { search } = useLocation();
  return <output aria-label="location">{search}</output>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <StartPage />
      <Location />
    </MemoryRouter>,
  );
}

describe("start page", () => {
  it("shows the domain name lifecycle by default, with the redemption period after it", () => {
    renderAt("/");
    expect(screen.getByRole("combobox", { name: "Object" })).toHaveValue("domainName");
    expect(screen.getByRole("heading", { level: 2, name: "Domain name" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Figure 4, section 9\.3\.2/ })).toHaveAttribute("href", expect.stringContaining("#section-9.3.2"));
    expect(screen.getByRole("link", { name: /^Figure 5, section 9\.3\.5\.1/ })).toBeInTheDocument();
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1, name: "Start using RPP" })).toBeInTheDocument();
    expect(screen.getByText(/^RPP, the RESTful Provisioning Protocol/)).toBeInTheDocument();
    expect(screen.getByText(/^This client works with an RPP server in three ways/)).toBeInTheDocument();
    expect(screen.queryByText(/Status lifecycles/)).not.toBeInTheDocument();
    expect(screen.getByText(/^These are the objects a registrar can provision over RPP/)).toBeInTheDocument();
  });

  it("switches the object and keeps the choice in the address", () => {
    renderAt("/");
    fireEvent.change(screen.getByRole("combobox", { name: "Object" }), { target: { value: "user" } });
    expect(screen.getByRole("link", { name: /^Figure 10, section 9\.8\.2/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Figure 4,/ })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "location" })).toHaveTextContent("?object=user");

    fireEvent.change(screen.getByRole("combobox", { name: "Object" }), { target: { value: "domainName" } });
    expect(screen.getByRole("status", { name: "location" })).toBeEmptyDOMElement();
  });

  it("opens the object from the address and falls back to the domain name for an unknown one", () => {
    renderAt("/?object=host");
    expect(screen.getByRole("combobox", { name: "Object" })).toHaveValue("host");
    renderAt("/?object=registrar");
    expect(screen.getAllByRole("combobox", { name: "Object" })[1]).toHaveValue("domainName");
  });

  it("pins a step when it is chosen, and mentions linked only where it applies", () => {
    renderAt("/?object=contact");
    const step = screen.getAllByRole("button", { name: /^Step 2:/ })[0];
    expect(step).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(step);
    expect(step).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(step);
    expect(step).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/linked only shows/)).toBeInTheDocument();
  });

  it("leaves out the linked note for an object without that flag", () => {
    renderAt("/?object=user");
    expect(screen.queryByText(/linked only shows/)).not.toBeInTheDocument();
  });
});
