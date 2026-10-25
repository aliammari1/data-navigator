import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfficeTemplateCard } from "../src/components/OfficeTemplateCard.js";
import type { OfficeTemplateDescriptor } from "../src/office-templates.js";

afterEach(() => {
  cleanup();
});

describe("OfficeTemplateCard", () => {
  const template: OfficeTemplateDescriptor = {
    id: "tpl-1",
    title: "Executive Briefing",
    kind: "docx",
    description: "Formal Word document layout with executive headers",
    suggestedName: "executive-briefing.docx",
  };

  it("renders template badge, name, description and triggers selection", () => {
    const handleSelect = vi.fn();
    render(<OfficeTemplateCard template={template} onSelect={handleSelect} />);

    expect(screen.getByText("DOCX")).toBeDefined();
    expect(screen.getByText("Executive Briefing")).toBeDefined();
    expect(screen.getByText("Formal Word document layout with executive headers")).toBeDefined();

    const btn = screen.getByTestId("select-template-tpl-1");
    fireEvent.click(btn);
    expect(handleSelect).toHaveBeenCalledWith(template);
  });
});
