import type { TelecomPdfExportOptions } from "./export-pdf";
import { type MoudirExportSnapshot, telecomExportHost } from "./host-ports";
import type { OverviewExportSectionKey } from "./types";

const OVERVIEW_SECTIONS: OverviewExportSectionKey[] = [
  "assistant",
  "revenueGroups",
  "status",
  "hourly",
  "canalShare",
  "canalAmount",
  "successRate",
  "canalTable",
  "dailyTrend",
];

export type TelecomExportSnapshot = Omit<
  TelecomPdfExportOptions,
  "hasOverviewSection" | "download"
> & {
  overviewSections: OverviewExportSectionKey[];
};

export type { MoudirExportSnapshot };

export type EditableExportSource =
  | { type: "telecom"; data: TelecomExportSnapshot }
  | { type: "moudir"; data: MoudirExportSnapshot };

/** Freeze the report data at export time and replace non-JSON values. */
export function captureTelecomExport(
  options: TelecomPdfExportOptions,
): EditableExportSource & { type: "telecom" } {
  const { hasOverviewSection, download: _download, ...data } = options;
  return {
    type: "telecom",
    data: JSON.parse(
      JSON.stringify({
        ...data,
        overviewSections: OVERVIEW_SECTIONS.filter(hasOverviewSection),
      }),
    ) as TelecomExportSnapshot,
  };
}

/** Regenerate a saved report without opening a save dialog or changing the catalogue. */
export async function renderEditableExport(
  source: EditableExportSource,
  kind: "pdf" | "xlsx" | "docx" | "pptx",
): Promise<ArrayBuffer> {
  if (source.type === "moudir") {
    if (kind !== "pptx") throw new Error("Moudir exports support PPTX only.");
    return telecomExportHost.get().renderMoudirExport(source.data);
  }

  const { overviewSections, ...data } = source.data;
  const options: TelecomPdfExportOptions = {
    ...data,
    hasOverviewSection: (key) => overviewSections.includes(key),
    download: false,
  };
  let bytes: ArrayBuffer | undefined;
  switch (kind) {
    case "pdf":
      bytes = await (await import("./export-pdf")).exportTelecomPdf(options);
      break;
    case "xlsx":
      bytes = await (await import("./export-excel")).exportTelecomExcel(options);
      break;
    case "docx":
      bytes = await (await import("./export-docx")).exportTelecomDocx(options);
      break;
    case "pptx":
      bytes = await (await import("./export-pptx")).exportTelecomPptx(options);
      break;
  }
  if (!bytes) throw new Error("The report has no KPI data to render.");
  return bytes;
}
