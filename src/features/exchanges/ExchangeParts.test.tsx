// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HeadersTable } from "./ExchangeParts";

describe("HeadersTable", () => {
  it("shows the start of a long value and all of it once clicked", () => {
    const long = `start-${"x".repeat(300)}-end`;
    render(<HeadersTable label="Response headers" headers={{ "rpp-debug-log": long, "rpp-code": "01000" }} />);
    expect(screen.getByText("01000")).toBeTruthy();
    expect(screen.queryByText(long)).toBeNull();
    const button = screen.getByRole("button", { name: "Show the whole value of rpp-debug-log" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(screen.getByText(long)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show less of rpp-debug-log" })).toHaveAttribute("aria-expanded", "true");
  });
});
