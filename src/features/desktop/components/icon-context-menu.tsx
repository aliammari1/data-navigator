"use client";

import { useEffect, useRef, useState } from "react";

export interface ContextMenuState {
  x: number;
  y: number;
}

export interface MenuItem {
  label?: string;
  onClick?: () => void;
  separator?: boolean;
  danger?: boolean;
}

/**
 * A compact Windows-style context menu (acrylic surface, rounded, subtle border).
 * Dismisses on any outside click / scroll / escape. Used by desktop icons and
 * the canvas right-click menu.
 */
export function IconContextMenu({
  menu,
  onClose,
}: {
  menu: (ContextMenuState & { items: MenuItem[] }) | null;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!menu) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const el = menuRef.current;
    const width = el ? el.offsetWidth : 220;
    const height = el ? el.offsetHeight : menu.items.length * 36 + 24;
    const margin = 12;

    const x = Math.max(margin, Math.min(menu.x, vw - width - margin));
    const y = Math.max(margin, Math.min(menu.y, vh - height - margin));
    setPos({ x, y });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = () => onClose();
    const onOutside = (e: Event) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };

    window.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("contextmenu", onOutside, true);
    window.addEventListener("click", onOutside, true);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onEsc);
    window.addEventListener("desktop:close-context-menu", close);
    return () => {
      window.removeEventListener("pointerdown", onOutside, true);
      window.removeEventListener("contextmenu", onOutside, true);
      window.removeEventListener("click", onOutside, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onEsc);
      window.removeEventListener("desktop:close-context-menu", close);
    };
  }, [menu, onClose]);

  if (!menu) return null;
  const vw = typeof window !== "undefined" ? window.innerWidth : 9999;
  const vh = typeof window !== "undefined" ? window.innerHeight : 9999;
  const margin = 12;
  const initialWidth = 220;
  const initialHeight = menu.items.length * 36 + 24;
  const initialX = Math.max(margin, Math.min(menu.x, vw - initialWidth - margin));
  const initialY = Math.max(margin, Math.min(menu.y, vh - initialHeight - margin));

  const renderX = pos.x || initialX;
  const renderY = pos.y || initialY;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: container-level event shims (preventDefault/stopPropagation), not user interactions; the interactive items are the child buttons
    <div
      ref={menuRef}
      style={{ left: renderX, top: renderY }}
      className="fixed z-[var(--z-modal)] min-w-52 max-h-[calc(100vh-24px)] overflow-y-auto rounded-lg border border-[var(--win-border)] bg-[var(--win-acrylic)] p-1 shadow-2xl backdrop-blur-xl"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      // stop the global pointerdown listener from closing before the click fires
      onPointerDown={(e) => e.stopPropagation()}
    >
      {menu.items.map((item, i) =>
        item.separator ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: static menu separators
          <div key={`sep-${i}`} className="my-1 h-px bg-[var(--win-border)]" />
        ) : (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              item.onClick?.();
              onClose();
            }}
            className={`flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-foreground/10 ${
              item.danger ? "text-[#d13438]" : "text-foreground/85"
            }`}
          >
            {item.label}
          </button>
        ),
      )}
    </div>
  );
}
