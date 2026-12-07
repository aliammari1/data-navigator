"use client";

import { type DragEvent, useCallback, useRef, useState } from "react";

/**
 * Outcome returned after handling files dropped onto the Moudir mascot.
 */
export interface MascotDropResult {
  ok: boolean;
  fileName: string;
  message: string;
  action: "upload" | "analyze" | "unsupported";
}

/**
 * Options for routing files dropped onto the Moudir mascot.
 */
export interface HandleMascotDroppedFilesOptions {
  canUpload: boolean;
  canAsk: boolean;
  isSupportedImportPath: (path: string) => boolean;
  onNavigateUpload: () => void;
  onAskAboutFile: (prompt: string) => void;
}

/**
 * Drag-and-drop event handlers returned by `useMascotFileDrop`.
 */
export interface MascotFileDropHandlers {
  onDragEnter: (event: DragEvent<HTMLElement>) => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
}

/**
 * Return value of `useMascotFileDrop`.
 */
export interface UseMascotFileDropResult {
  dropActive: boolean;
  dragHandlers: MascotFileDropHandlers;
}

/**
 * Checks whether a dropped file has an import-supported extension.
 */
export function isSupportedMascotFile(
  file: File,
  isSupportedImportPath: (path: string) => boolean,
): boolean {
  return isSupportedImportPath(file.name);
}

/**
 * Safely extracts the native filesystem path attached to a `File` in Electron, if present.
 */
export function getNativeFilePath(file: File): string | null {
  if ("path" in file && typeof (file as File & { path?: unknown }).path === "string") {
    const filePath = (file as File & { path: string }).path;
    return filePath.trim().length > 0 ? filePath : null;
  }
  return null;
}

/**
 * Routes files dropped onto the Moudir mascot based on format support and user permissions.
 */
export function handleMascotDroppedFiles(
  files: FileList | File[],
  options: HandleMascotDroppedFilesOptions,
): MascotDropResult {
  const firstFile = files[0];
  const fileName = firstFile?.name ?? "";

  if (!firstFile || !isSupportedMascotFile(firstFile, options.isSupportedImportPath)) {
    return {
      ok: false,
      fileName,
      message: "Format non pris en charge (CSV, Parquet, Excel, JSON).",
      action: "unsupported",
    };
  }

  if (options.canUpload) {
    options.onNavigateUpload();
    return {
      ok: true,
      fileName,
      message: `Prêt à importer ${fileName}`,
      action: "upload",
    };
  }

  if (options.canAsk) {
    options.onAskAboutFile(
      `Peux-tu m'aider à analyser le fichier « ${fileName} » et suggérer les vérifications ou indicateurs clés ?`,
    );
    return {
      ok: true,
      fileName,
      message: `Analyse de ${fileName}`,
      action: "analyze",
    };
  }

  return {
    ok: false,
    fileName,
    message: "Import non autorisé pour ce profil.",
    action: "unsupported",
  };
}

/**
 * Manages drag-and-drop state for the Moudir mascot without child-element dragLeave flicker.
 */
export function useMascotFileDrop(options: {
  onDropFiles: (files: File[]) => void;
}): UseMascotFileDropResult {
  const { onDropFiles } = options;
  const [dropActive, setDropActive] = useState(false);
  const depthRef = useRef(0);

  const onDragEnter = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    depthRef.current += 1;
    setDropActive(true);
  }, []);

  const onDragOver = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault();
  }, []);

  const onDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    depthRef.current = Math.max(0, depthRef.current - 1);
    if (depthRef.current === 0) {
      setDropActive(false);
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      depthRef.current = 0;
      setDropActive(false);
      onDropFiles(Array.from(event.dataTransfer.files));
    },
    [onDropFiles],
  );

  return {
    dropActive,
    dragHandlers: {
      onDragEnter,
      onDragOver,
      onDragLeave,
      onDrop,
    },
  };
}
