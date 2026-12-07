"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { CatalogDragPayload } from "../types.js";

/** Host callback that writes a catalog drag payload onto a drag event's data transfer. */
export type CatalogDragSerializer = (event: React.DragEvent, payload: CatalogDragPayload) => void;

const noopSerializer: CatalogDragSerializer = () => {};

const CatalogDragContext = createContext<CatalogDragSerializer>(noopSerializer);

/** Supplies the host's desktop drag serializer to catalog tiles and rows. */
export function CatalogDragProvider({
  serialize,
  children,
}: {
  serialize: CatalogDragSerializer;
  children: ReactNode;
}) {
  return <CatalogDragContext.Provider value={serialize}>{children}</CatalogDragContext.Provider>;
}

/** Returns the host drag serializer (a no-op when no provider is mounted). */
export function useCatalogDragSerializer(): CatalogDragSerializer {
  return useContext(CatalogDragContext);
}
