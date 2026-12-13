"use client";

import type { DesktopFile, DesktopFileVersion } from "@dn/core";
import { createContext, type ReactNode, useContext } from "react";

/** Version snapshot of a stored document, as exposed by the host file store. */
export type DocumentFileVersion = DesktopFileVersion;

/** Stored desktop file record the screens read; the host desktop store's record. */
export type DocumentFileRecord = DesktopFile;

/** File a viewer/editor opens (`DocumentFileRecord` fields it needs). */
export type DocumentFile = Pick<
  DocumentFileRecord,
  "id" | "name" | "kind" | "path" | "dataUrl" | "metadata"
>;

/** New desktop file the editors ask the host to store. */
export interface NewDocumentFile {
  id?: string;
  name: string;
  kind: DocumentFileRecord["kind"];
  size: number;
  dataUrl?: string;
  tags?: string[];
}

/**
 * Host integration the document editors need: local file access, clipboard,
 * and the host's window/file stores. The app binds this in `src/adapters/documents`.
 */
export interface DocumentsHost {
  readLocalFile(path: string): Promise<ArrayBuffer>;
  writeLocalFile(path: string, data: ArrayBuffer): Promise<void>;
  copyText(text: string): Promise<void>;
  print(): void;
  download(source: Blob | string, name: string): void;
  /** Id of the host window the screen renders in, or null outside a window. */
  useWindowId(): string | null;
  /** True when the screen's window is the frontmost visible window (or it has no window). */
  useIsActiveWindow(): boolean;
  /** Stored record matching the open file by id, falling back to name. */
  useStoredFile(ref: { id?: string; name?: string }): DocumentFileRecord | undefined;
  /** Stable store actions. */
  useFileActions(): DocumentFileActions;
  /** Stores a new desktop file and returns its id. */
  addFile(file: NewDocumentFile): string;
  /** True when the host can read files from local disk. */
  hasLocalFileAccess(): boolean;
  /** Read-only SQL against the host query engine (fact-checking reports). */
  runReadOnlyQuery(sql: string): Promise<Record<string, unknown>[]>;
  /** Opens a host app in a desktop window. */
  openApp(appId: string, options?: { props?: Record<string, unknown> }): void;
  /** Sends a question, with optional file/dataset context, to the assistant. */
  askMoudir(prompt: string, options?: DocumentAskOptions): void;
  /** Text generation through the host AI runtime. */
  useGenerateText(): (request: {
    system: string;
    prompt: string;
  }) => Promise<{ text?: string } | undefined>;
  /** Every stored desktop file. */
  useDesktopFiles(): DocumentFileRecord[];
  /** The active dataset, falling back to the first registered one. */
  useActiveDataset(): DocumentDatasetRef | undefined;
  /** The catalog export with this id, if any. */
  useCatalogExport(id: string | undefined): DocumentCatalogExport | undefined;
  /** Every catalog export. */
  useCatalogExports(): DocumentCatalogExport[];
  updateCatalogExport(id: string, patch: Partial<DocumentCatalogExport>): void;
}

/** Catalog entry (durable on-disk copy) backing an exported document. */
export interface DocumentCatalogExport {
  id: string;
  name: string;
  kind: "pdf" | "xlsx" | "pptx" | "docx";
  path: string;
  sourcePath?: string;
  sourceType?: string;
  size: number;
  createdAt: string;
}

/** Dataset the screens fact-check reports against. */
export interface DocumentDatasetRef {
  id: string;
  tableName: string;
  columns?: { name: string }[];
}

/** File and dataset context handed to the assistant when a screen asks a question. */
export interface DocumentAskOptions {
  datasetId?: string | null;
  file?: { id: string; name: string; url?: string; format?: string; metadata?: object };
}

export interface DocumentFileActions {
  updateContent(id: string, dataUrl: string, size: number): void;
  addVersion(fileId: string, label?: string): void;
  restoreVersion(fileId: string, versionId: string): boolean;
}

const DocumentsHostContext = createContext<DocumentsHost | null>(null);

/** Provides the host integration to document screens rendered below it. */
export function DocumentsHostProvider({
  host,
  children,
}: {
  host: DocumentsHost;
  children: ReactNode;
}) {
  return <DocumentsHostContext.Provider value={host}>{children}</DocumentsHostContext.Provider>;
}

/** The host integration; throws when rendered outside `DocumentsHostProvider`. */
export function useDocumentsHost(): DocumentsHost {
  const host = useContext(DocumentsHostContext);
  if (!host) throw new Error("useDocumentsHost must be used inside DocumentsHostProvider");
  return host;
}
