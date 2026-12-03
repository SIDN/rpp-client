// @vitest-environment jsdom

import { FormProvider, useForm } from "react-hook-form";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  extensionFormValuesOf,
  type ExtensionFormValues,
  type ExtensionObjectFieldGroup,
} from "@/rpp/extensions/extensionObjectFields";
import { ExtensionDetailRows, ExtensionFields } from "./ExtensionFields";

const groups: ExtensionObjectFieldGroup[] = [
  {
    id: "nl.sidn.rpp.epp",
    name: "RPP SIDN EPP",
    fields: [{ name: "properties", kind: "string-map" }],
  },
];

function TestForm() {
  const form = useForm<ExtensionFormValues>({
    defaultValues: extensionFormValuesOf({ properties: { plan: "standard" } }, groups),
  });
  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(() => {})}>
        <ExtensionFields groups={groups} disabled={form.getValues("extensionDisabled")} current={{ properties: { plan: "standard" } }} />
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  );
}

describe("extension fields presentation", () => {
  it("groups schema-defined fields by extension name and adds editable property rows", () => {
    render(<TestForm />);
    expect(screen.getByText("RPP SIDN EPP")).toBeTruthy();
    expect(screen.getByLabelText("Property name")).toHaveValue("plan");
    expect(screen.getByLabelText("Property value")).toHaveValue("standard");

    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    expect(screen.getAllByLabelText("Property name")).toHaveLength(2);
  });

  it("shows extension members under the defining extension in object details", () => {
    render(
      <dl>
        <ExtensionDetailRows groups={groups} object={{ properties: { plan: "standard" } }} />
      </dl>,
    );
    expect(screen.getByText("RPP SIDN EPP")).toBeTruthy();
    const row = screen.getByRole("row");
    expect(row.querySelector("th")?.textContent).toBe("plan");
    expect(row.querySelector("td")?.textContent).toBe("standard");
  });

  it("reports duplicate dynamic property names before submit", async () => {
    render(<TestForm />);
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    const keys = screen.getAllByLabelText("Property name");
    fireEvent.change(keys[1]!, { target: { value: "duplicate" } });
    fireEvent.change(keys[2]!, { target: { value: "duplicate" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findAllByText("Use each property name once")).toHaveLength(2);
  });
});
