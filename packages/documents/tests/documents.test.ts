import { describe, expect, it } from "vitest";
import {
  type BlankOfficeKind,
  type DocumentExportMetadata,
  dataUrl,
  OFFICE_MIME_TYPES,
} from "../src/index.js";

describe("documents package contracts and helpers", () => {
  it("encodes data URLs with correct mime types", () => {
    const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
    const url = dataUrl(bytes, "docx");
    expect(url).toContain(OFFICE_MIME_TYPES.docx);
    expect(url).toContain("data:");
  });

  it("exports valid office mime mapping", () => {
    const kinds: BlankOfficeKind[] = ["docx", "pptx", "xlsx"];
    for (const kind of kinds) {
      expect(OFFICE_MIME_TYPES[kind]).toBeDefined();
    }
  });

  it("typechecks export metadata", () => {
    const meta: DocumentExportMetadata = {
      title: "Quarterly Report",
      createdAt: Date.now(),
      format: "pdf",
      version: "1.0.0",
    };
    expect(meta.title).toBe("Quarterly Report");
  });
});
