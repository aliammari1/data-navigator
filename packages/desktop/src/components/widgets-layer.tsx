import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type ContextMenuState, IconContextMenu, type MenuItem } from "./icon-context-menu.js";

/** Widget shape the layer positions; the desktop store's `DesktopWidget` satisfies it. */
export interface LayerWidget {
  id: string;
  type: string;
  config: Record<string, unknown>;
  x: number;
  y: number;
}

/** Host integration for `WidgetsLayer`: sizing, body rendering and store mutations. */
export interface WidgetsLayerProps<Widget extends LayerWidget> {
  widgets: Widget[];
  sizeOf(type: Widget["type"]): { w: number; h: number };
  renderBody(widget: Widget): ReactNode;
  /** Right-click configuration choices shown above the remove entry. */
  configChoices?(widget: Widget): { label: string; config: Record<string, unknown> }[];
  onMove(id: string, x: number, y: number): void;
  onConfigure(id: string, config: Record<string, unknown>): void;
  onRemove(widget: Widget): void;
}

/**
 * WidgetsLayer — renders the durable desktop widgets as free-positioned,
 * pointer-draggable glass cards on the desktop canvas.
 *
 * - Each card has a small × (remove) and a right-click menu.
 * - Drags persist through `onMove`.
 *
 * Mount this on the desktop canvas above the wallpaper and below the windows.
 */
export function WidgetsLayer<Widget extends LayerWidget>({
  widgets,
  sizeOf,
  renderBody,
  configChoices,
  onMove,
  onConfigure,
  onRemove,
}: WidgetsLayerProps<Widget>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setContainerSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragInfo = useRef<{
    id: string;
    offX: number;
    offY: number;
    moved: boolean;
  } | null>(null);
  const [menu, setMenu] = useState<(ContextMenuState & { items: MenuItem[] }) | null>(null);

  const clampPos = (x: number, y: number, sw: number, sh: number) => ({
    x: containerSize.w > 0 ? Math.max(0, Math.min(x, containerSize.w - sw)) : x,
    y: containerSize.h > 0 ? Math.max(0, Math.min(y, containerSize.h - sh)) : y,
  });

  const onPointerDown = (e: React.PointerEvent, w: Widget) => {
    if (e.button !== 0) return;
    // Ignore drags that start on the close button.
    if ((e.target as HTMLElement).closest("[data-widget-close]")) return;
    dragInfo.current = {
      id: w.id,
      offX: e.clientX - w.x,
      offY: e.clientY - w.y,
      moved: false,
    };
    setDrag({ id: w.id, x: w.x, y: w.y });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    if (!info) return;
    info.moved = true;
    const widget = widgets.find((wid) => wid.id === info.id);
    const size = widget ? sizeOf(widget.type) : { w: 0, h: 0 };
    const rawX = Math.max(0, e.clientX - info.offX);
    const rawY = Math.max(0, e.clientY - info.offY);
    setDrag({ id: info.id, ...clampPos(rawX, rawY, size.w, size.h) });
  };

  const onPointerUp = () => {
    const info = dragInfo.current;
    dragInfo.current = null;
    const current = drag;
    setDrag(null);
    if (!info?.moved || !current) return;
    onMove(info.id, current.x, current.y);
  };

  const openMenu = (e: React.MouseEvent, w: Widget) => {
    e.preventDefault();
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent("desktop:close-context-menu"));

    const configItems: MenuItem[] = (configChoices?.(w) ?? []).map((choice) => ({
      label: choice.label,
      onClick: () => onConfigure(w.id, choice.config),
    }));
    if (configItems.length > 0) {
      configItems.push({ label: "──────", onClick: () => {} });
    }

    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        ...configItems,
        {
          label: "Retirer le widget",
          danger: true,
          onClick: () => onRemove(w),
        },
      ],
    });
  };

  return (
    <div ref={containerRef} className="absolute inset-0">
      {widgets.map((w) => {
        const size = sizeOf(w.type);
        const rawPos = drag?.id === w.id ? drag : { x: w.x, y: w.y };
        const pos = clampPos(rawPos.x, rawPos.y, size.w, size.h);
        const body = renderBody(w);
        if (body === null) return null;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: desktop widget tile — pointer-drag moves, right-click menu; removal is via the × button.
          <div
            key={w.id}
            className="group absolute select-none rounded-2xl border p-3 shadow-[var(--glass-shadow)]"
            style={{
              left: pos.x,
              top: pos.y,
              width: size.w,
              height: size.h,
              background: "var(--glass-bg)",
              borderColor: "var(--glass-border)",
              backdropFilter: "blur(20px) saturate(140%)",
              WebkitBackdropFilter: "blur(20px) saturate(140%)",
              cursor: drag?.id === w.id ? "grabbing" : "grab",
              zIndex: drag?.id === w.id ? 60 : 20,
              opacity: drag?.id === w.id ? 0.95 : 1,
            }}
            onPointerDown={(e) => onPointerDown(e, w)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onContextMenu={(e) => openMenu(e, w)}
          >
            <button
              type="button"
              data-widget-close
              aria-label="Retirer le widget"
              onClick={() => onRemove(w)}
              className="absolute right-1.5 top-1.5 z-10 grid size-5 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100"
              style={{
                background: "var(--glass-bg-strong)",
                color: "var(--glass-text-dim)",
                border: "1px solid var(--glass-hairline)",
              }}
            >
              <X className="size-3" />
            </button>
            <div className="h-full" style={{ color: "var(--glass-text)" }}>
              {body}
            </div>
          </div>
        );
      })}

      <IconContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
