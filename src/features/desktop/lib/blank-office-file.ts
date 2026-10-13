export type BlankOfficeKind = "xlsx" | "docx" | "pptx";

const MIME: Record<BlankOfficeKind, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

function dataUrl(bytes: Uint8Array, kind: BlankOfficeKind): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${MIME[kind]};base64,${btoa(binary)}`;
}

/** Create a real Office file with the minimum content needed by the built-in editor. */
export async function createBlankOfficeFile(
  kind: BlankOfficeKind,
): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }> {
  let bytes: Uint8Array;

  if (kind === "xlsx") {
    const ExcelJS = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Sheet1");
    bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  } else if (kind === "docx") {
    const { Document, Packer, Paragraph, TextRun } = await import("docx");
    const document = new Document({
      creator: "Data Navigator",
      sections: [{ children: [new Paragraph({ children: [new TextRun(" ")] })] }],
    });
    bytes = new Uint8Array(await Packer.toArrayBuffer(document));
  } else {
    const { default: PptxGenJS } = await import("pptxgenjs");
    const deck = new PptxGenJS();
    deck.layout = "LAYOUT_WIDE";
    deck.author = "Data Navigator";
    const slide = deck.addSlide();
    slide.addText(" ", { x: 0.8, y: 0.8, w: 11.7, h: 1.1, fontSize: 28 });
    bytes = new Uint8Array((await deck.write({ outputType: "arraybuffer" })) as ArrayBuffer);
  }

  return { name: `Sans titre.${kind}`, bytes, dataUrl: dataUrl(bytes, kind) };
}
