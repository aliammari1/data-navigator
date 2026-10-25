"use client";

/**
 * Unified Moudir AI Ask & Redirection Bridge.
 *
 * Ensures questions dispatched from anywhere (Inspector, Folders, Telecom, Context menus,
 * Dock, Spotlight) reliably reach Moudir with prompt preserved, whether the Moudir window
 * is open, closed, or running outside desktop mode.
 */

import { useDataStore } from "@/core/stores/data-store";
import { useMoudirChatStore } from "@/features/data-formulator/store/moudir-chat-store";

export interface MoudirBridgeFile {
  id: string;
  name: string;
  url?: string;
  format?: string;
  metadata?: Record<string, unknown>;
}

export interface AskMoudirOptions {
  datasetId?: string | null;
  file?: MoudirBridgeFile;
  files?: MoudirBridgeFile[];
  autoSend?: boolean;
  openApp?: (appId: string, options?: { props?: Record<string, unknown> }) => unknown;
}

export function askMoudir(prompt: string, options?: AskMoudirOptions): void {
  const text = prompt.trim();
  if (!text && !options?.file && !options?.files?.length && !options?.datasetId) return;

  // 1. Stage in the active dataset store if specified
  if (options?.datasetId) {
    useDataStore.getState().setActiveDataset(options.datasetId);
  }

  // Resolve dataset into an attached file if no explicit file was provided
  let resolvedFile = options?.file;
  if (!resolvedFile && options?.datasetId) {
    const ds = useDataStore.getState().datasets.find((d) => d.id === options.datasetId);
    const dsName = ds?.name || ds?.tableName || "Jeu de données";
    const format = ds?.format || "dataset";
    const fileName = dsName.includes(".")
      ? dsName
      : `${dsName}.${format === "dataset" ? "csv" : format}`;
    resolvedFile = {
      id: options.datasetId,
      name: fileName,
      format,
      metadata: ds
        ? {
            rowCount: ds.rowCount,
            sizeBytes: ds.sizeBytes,
            columns: ds.columns?.length,
          }
        : undefined,
    };
  }

  const allFiles: MoudirBridgeFile[] = [];
  if (resolvedFile) allFiles.push(resolvedFile);
  if (options?.files?.length) {
    for (const f of options.files) {
      if (!allFiles.some((item) => item.id === f.id)) {
        allFiles.push(f);
      }
    }
  }

  // 2. Stage in MoudirChatStore immediately so any mounting screen reads it
  useMoudirChatStore.getState().setPendingPrompt(text || null);

  const props: Record<string, unknown> = {
    initialPrompt: text,
  };
  if (resolvedFile) props.initialFile = resolvedFile;
  if (allFiles.length > 0) props.initialFiles = allFiles;
  if (options?.autoSend !== undefined) props.autoSend = options.autoSend;

  // 3. If an explicit openApp function was passed (from useDesktopActions), use it
  if (options?.openApp) {
    options.openApp("moudir-chat", { props });
  }

  // 4. Dispatch desktop:open-app event with props
  if (typeof window !== "undefined") {
    const desktopOpenEvent = new CustomEvent("desktop:open-app", {
      detail: {
        appId: "moudir-chat",
        route: "/dashboard/moudir",
        props,
      },
      cancelable: true,
    });
    window.dispatchEvent(desktopOpenEvent);

    // 5. Directly prefill composer in Moudir so the text and attached files appear immediately
    window.dispatchEvent(
      new CustomEvent("moudir-chat:prefill-composer", {
        detail: {
          text,
          datasetId: options?.datasetId,
          file: resolvedFile,
          files: allFiles.length > 0 ? allFiles : undefined,
          autoSend: options?.autoSend ?? true,
        },
      }),
    );

    // 6. Also dispatch moudir:ask for already mounted listeners
    const askDetail: Record<string, unknown> = {
      prompt: text,
      datasetId: options?.datasetId,
    };
    if (options?.autoSend !== undefined) askDetail.autoSend = options.autoSend;
    if (resolvedFile) askDetail.file = resolvedFile;
    if (allFiles.length > 0) askDetail.files = allFiles;

    window.dispatchEvent(
      new CustomEvent("moudir:ask", {
        detail: askDetail,
      }),
    );

    // 7. If not claimed by a desktop window manager and outside desktop canvas, navigate via route
    if (!desktopOpenEvent.defaultPrevented && !document.querySelector(".dn-desktop-canvas")) {
      window.location.assign("/dashboard/moudir");
    }
  }
}
