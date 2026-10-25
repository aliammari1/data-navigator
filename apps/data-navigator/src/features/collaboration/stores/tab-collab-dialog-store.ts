"use client";

import { create } from "zustand";

interface TabCollabDialogParams {
  title: string;
  href: string;
  sectionId?: string;
  description?: string;
}

interface TabCollabDialogState {
  isOpen: boolean;
  params: TabCollabDialogParams | null;
  openDialog: (params: TabCollabDialogParams) => void;
  closeDialog: () => void;
}

export function sectionIdFromHref(href: string): string {
  const segs = href.split("/").filter(Boolean);
  const last = segs[segs.length - 1] ?? "overview";
  if (last === "canals") return "channels";
  if (last === "grid") return "transactions";
  return last;
}

export const useTabCollabDialogStore = create<TabCollabDialogState>((set) => ({
  isOpen: false,
  params: null,
  openDialog: (params) => set({ isOpen: true, params }),
  closeDialog: () => set({ isOpen: false, params: null }),
}));
