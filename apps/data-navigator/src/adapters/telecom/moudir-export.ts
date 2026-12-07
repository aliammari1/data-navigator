import type { ChatMessage } from "@dn/ai-assistant/client";
import { type DeckExportOptions, generateExecutivePresentation } from "@dn/ai-assistant/export";
import type { EditableExportSource } from "@dn/telecom/domain/editable-export";

/** Full Moudir deck snapshot persisted next to an exported presentation (chart images as entries). */
export interface MoudirDeckSnapshot {
  messages: ChatMessage[];
  options: Omit<DeckExportOptions, "chartImages" | "download"> & {
    chartImages?: [string, string][];
  };
}

/** Freeze a Moudir deck at export time and replace non-JSON values. */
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
    ) as MoudirDeckSnapshot,
  };
}

/** Regenerate a saved Moudir deck without opening a save dialog or changing the catalogue. */
export async function renderMoudirExport(snapshot: MoudirDeckSnapshot): Promise<ArrayBuffer> {
  const { messages, options } = snapshot;
  const result = await generateExecutivePresentation(messages, {
    ...options,
    chartImages: options.chartImages ? new Map(options.chartImages) : undefined,
    download: false,
  });
  return new TextEncoder().encode(result.html).buffer;
}
