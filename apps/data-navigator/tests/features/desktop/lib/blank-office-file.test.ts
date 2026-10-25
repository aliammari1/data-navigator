import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createBlankOfficeFile } from "@/features/desktop/lib/blank-office-file";

function zipText(bytes: Uint8Array, wanted: string): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decode = new TextDecoder();
  for (let offset = 0; offset < bytes.length - 4; offset++) {
    if (view.getUint32(offset, true) !== 0x04034b50) continue;
    const method = view.getUint16(offset + 8, true);
    const length = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const name = decode.decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    const start = offset + 30 + nameLength + extraLength;
    if (name === wanted) {
      const packed = bytes.subarray(start, start + length);
      return decode.decode(method === 8 ? inflateRawSync(packed) : packed);
    }
  }
  throw new Error(`Missing ${wanted}`);
}

describe("createBlankOfficeFile", () => {
  it("creates a workbook with an editable sheet", async () => {
    const file = await createBlankOfficeFile("xlsx");
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.bytes.buffer as ArrayBuffer);

    expect(file.name).toBe("Sans titre.xlsx");
    expect(workbook.worksheets).toHaveLength(1);
    expect(workbook.worksheets[0]?.getCell("A1")).toBeDefined();
  });

  it("creates an editable Word paragraph", async () => {
    const file = await createBlankOfficeFile("docx");
    const xml = zipText(file.bytes, "word/document.xml");

    expect(file.name).toBe("Sans titre.docx");
    expect(xml).toContain("<w:body>");
    expect(xml).toMatch(/<w:p[ >]/);
    expect(xml).toMatch(/<w:t[^>]*>\s+<\/w:t>/);
  });

  it("creates an editable title slide", async () => {
    const file = await createBlankOfficeFile("pptx");
    const xml = zipText(file.bytes, "ppt/slides/slide1.xml");

    expect(file.name).toBe("Sans titre.pptx");
    expect(xml).toContain("<p:sp>");
    expect(xml).toMatch(/<a:t>\s+<\/a:t>/);
  });

  it.each(["xlsx", "docx", "pptx"] as const)("includes usable %s data URL", async (kind) => {
    const file = await createBlankOfficeFile(kind);
    const base64 = file.dataUrl.split(",")[1] ?? "";
    expect(file.dataUrl).toMatch(
      /^data:application\/vnd\.openxmlformats-officedocument\..+;base64,/,
    );
    expect(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))).toEqual(file.bytes);
  });
});
