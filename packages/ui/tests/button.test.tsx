import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Button, cn } from "../src/index";

afterEach(cleanup);

describe("shared button", () => {
  it("preserves the native disabled state and chosen variant", () => {
    render(
      <Button disabled variant="outline">
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("data-variant")).toBe("outline");
  });

  it("passes button styles to a child link", () => {
    render(
      <Button asChild>
        <a href="/report">Open report</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Open report" });
    expect(link.getAttribute("href")).toBe("/report");
    expect(link.getAttribute("data-slot")).toBe("button");
  });

  it("merges conflicting Tailwind utilities", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});
