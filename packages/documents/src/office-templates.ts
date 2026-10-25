export type BlankOfficeKind = "xlsx" | "docx" | "pptx";

export const OFFICE_MIME_TYPES: Record<BlankOfficeKind, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function dataUrl(bytes: Uint8Array, kind: BlankOfficeKind): string {
  let base64 = "";
  const nodeBuffer = (
    globalThis as unknown as {
      Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } };
    }
  ).Buffer;

  if (nodeBuffer) {
    base64 = nodeBuffer.from(bytes).toString("base64");
  } else {
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    base64 = (globalThis as unknown as { btoa: (s: string) => string }).btoa(binary);
  }
  return `data:${OFFICE_MIME_TYPES[kind]};base64,${base64}`;
}

export interface OfficeTemplateDescriptor {
  id: string;
  kind: BlankOfficeKind;
  title: string;
  description: string;
  badge?: string;
  suggestedName: string;
}
