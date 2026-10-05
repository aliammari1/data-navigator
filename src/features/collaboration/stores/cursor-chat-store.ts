"use client";

import { create } from "zustand";

interface CursorChatState {
  isOpen: boolean;
  message: string;
  cursorPos: { x: number; y: number } | null;
  openChat: (pos?: { x: number; y: number }) => void;
  closeChat: () => void;
  setMessage: (message: string) => void;
  setCursorPos: (pos: { x: number; y: number }) => void;
}

export const useCursorChatStore = create<CursorChatState>((set) => ({
  isOpen: false,
  message: "",
  cursorPos: null,
  openChat: (pos) =>
    set({
      isOpen: true,
      ...(pos ? { cursorPos: pos } : {}),
    }),
  closeChat: () => set({ isOpen: false, message: "", cursorPos: null }),
  setMessage: (message) => set({ message }),
  setCursorPos: (cursorPos) => set({ cursorPos }),
}));
