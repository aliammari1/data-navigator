import type { DeckExportOptions } from "@/features/data-formulator/core/presentation/deck-generator";
import type { ChatMessage } from "@/features/data-formulator/store/moudir-chat-store";
import type { TelecomPdfExportOptions } from "@/features/telecom/export/pdf-export";
import type { OverviewExportSectionKey } from "@/features/telecom/types";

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

export interface MoudirExportSnapshot {
  messages: ChatMessage[];
  options: Omit<DeckExportOptions, "chartImages" | "download"> & {
    chartImages?: [string, string][];
  };
}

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

export function captureMoudirExport(
  messages: ChatMessage[],
  options: DeckExportOptions,
): EditableExportSource & { type: "moudir" } {
  const { chartImages, download: _download, ...rest } = options;
  return {
    type: "moudir",
    data: JSON.parse(
      JSON.stringify({
        messages,
        options: { ...rest, chartImages: chartImages ? [...chartImages.entries()] : undefined },
      }),
    ) as MoudirExportSnapshot,
  };
}

/** Regenerate a saved report without opening a save dialog or changing the catalogue. */
export async function renderEditableExport(
  source: EditableExportSource,
  kind: "pdf" | "xlsx" | "docx" | "pptx",
): Promise<ArrayBuffer> {
  if (source.type === "moudir") {
    if (kind !== "pptx") throw new Error("Moudir exports support PPTX only.");
    const { generateExecutivePresentation } = await import(
      "@/features/data-formulator/core/presentation/deck-generator"
    );
    const { messages, options } = source.data;
    const result = await generateExecutivePresentation(messages, {
      ...options,
      chartImages: options.chartImages ? new Map(options.chartImages) : undefined,
      download: false,
    });
    return new TextEncoder().encode(result.html).buffer;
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
      bytes = await (await import("@/features/telecom/export/pdf-export")).exportTelecomPdf(
        options,
      );
      break;
    case "xlsx":
      bytes = await (await import("@/features/telecom/export/excel-export")).exportTelecomExcel(
        options,
      );
      break;
    case "docx":
      bytes = await (await import("@/features/telecom/export/docx-export")).exportTelecomDocx(
        options,
      );
      break;
    case "pptx":
      bytes = await (await import("@/features/telecom/export/pptx-export")).exportTelecomPptx(
        options,
      );
      break;
  }
  if (!bytes) throw new Error("The report has no KPI data to render.");
  return bytes;
}
