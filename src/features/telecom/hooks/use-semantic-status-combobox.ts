"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { filterSemanticStatusOptions } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";

export function useSemanticStatusCombobox(
  open: boolean,
  onOpenChange: (next: boolean) => void,
  onChange: (v: Types.StatusSemantic) => void,
) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const [openUpward, setOpenUpward] = useState(false);

  const filtered = filterSemanticStatusOptions(search);

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    const width = Math.max(rect.width, 300);
    const maxPanelHeight = 320;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const flipUp = spaceBelow < maxPanelHeight && rect.top > spaceBelow;
    setOpenUpward(flipUp);

    setPanelStyle({
      position: "fixed",
      left: Math.min(rect.left, window.innerWidth - width - 8),
      width,
      zIndex: 120,
      ...(flipUp ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    });
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSearch("");
      return;
    }
    const t = window.setTimeout(() => searchRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, onOpenChange]);

  const pick = (semantic: Types.StatusSemantic) => {
    onChange(semantic);
    onOpenChange(false);
    setSearch("");
  };

  return {
    anchorRef,
    panelRef,
    searchRef,
    search,
    setSearch,
    panelStyle,
    openUpward,
    filtered,
    pick,
  };
}
