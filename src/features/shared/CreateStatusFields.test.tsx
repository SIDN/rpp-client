// @vitest-environment jsdom
import { FormProvider, useForm } from "react-hook-form";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StatusEntryInput } from "@/rpp/core/status/createStatus";
import { CreateStatusFields, type StatusFormValues } from "./CreateStatusFields";
import type { CreateStatusAvailability } from "./useCreateStatusSupport";

let availability: CreateStatusAvailability;
vi.mock("./useCreateStatusSupport", () => ({ useCreateStatusSupport: () => availability }));

let submitted: StatusEntryInput[] | undefined;
function Form() {
  const form = useForm<StatusFormValues>({ defaultValues: { statuses: [] } });
  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit((values) => { submitted = values.statuses; })}>
        <CreateStatusFields object="host" />
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  );
}

beforeEach(() => {
  submitted = undefined;
  availability = { status: "available", labels: ["clientDeleteProhibited", "clientUpdateProhibited"] };
});

describe("CreateStatusFields", () => {
  it("adds rows, offers each label once and removes a row", () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Add status" }));
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "clientDeleteProhibited" } });
    fireEvent.click(screen.getByRole("button", { name: "Add status" }));
    const second = screen.getAllByLabelText("Status")[1]!;
    expect(Array.from((second as HTMLSelectElement).options).map((option) => option.value)).not.toContain("clientDeleteProhibited");
    fireEvent.click(screen.getByRole("button", { name: "Remove status 2" }));
    expect(screen.getAllByLabelText("Status")).toHaveLength(1);
  });

  it("refuses to submit a row without a status and submits a complete one", async () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Add status" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "audit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findAllByText("Choose a status")).length).toBeGreaterThan(0);
    expect(submitted).toBeUndefined();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "clientUpdateProhibited" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(submitted).toEqual([{ label: "clientUpdateProhibited", reason: "audit", due: "" }]));
  });

  it("says so, and offers no editor, when the server does not accept statuses", () => {
    availability = { status: "unavailable" };
    render(<Form />);
    expect(screen.getByText(/does not accept statuses/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add status" })).toBeNull();
  });
});
