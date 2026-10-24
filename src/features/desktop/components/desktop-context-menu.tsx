"use client";

import {
  ArrowLeftRight,
  BarChart3,
  ChevronRight,
  Clock,
  FolderPlus,
  Gauge,
  Grid2x2,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MonitorOff,
  PanelLeft,
  PanelRight,
  Plus,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFoldersActions, useFoldersStore } from "@/core/stores/folders-store";
import { useShellActions } from "@/features/dashboard-shell/shell/shell-store";
import { widgetSize } from "@/features/desktop/components/widgets/widget-registry";
import {
  type DesktopWidget,
  useDesktopActions,
  useDesktopWindows,
  useInspectorDockSide,
  useInspectorOpen,
  useWallpaper,
  WALLPAPERS,
} from "@/features/desktop/store/desktop-store";
import { getUniqueFolderName } from "@/features/folders/lib/folder-naming";

/** Widget types offered by the "Ajouter un widget" submenu, with French labels. */
const WIDGET_CHOICES: {
  type: DesktopWidget["type"];
  label: string;
  Icon: typeof Gauge;
}[] = [
  { type: "kpi", label: "KPI", Icon: Gauge },
  { type: "sparkline", label: "Tendance", Icon: TrendingUp },
  { type: "channels", label: "Canaux", Icon: BarChart3 },
  { type: "clock", label: "Horloge", Icon: Clock },
];

export interface ContextMenuState {
  x: number;
  y: number;
}

/**
 * Right-click menu for the desktop canvas — quick access to the launcher, window
 * tidy/close, wallpaper swatches, and the exit-to-classic affordance. Warm,
 * compact, dismiss-on-anything.
 */
export function DesktopContextMenu({
  menu,
  onClose,
  onExit,
}: {
  menu: ContextMenuState | null;
  onClose: () => void;
  onExit?: () => void;
}) {
  const {
    openApp,
    toggleLauncher,
    cascadeArrange,
    autoTile,
    toggleShowDesktop,
    closeAll,
    setWallpaper,
    addWidget,
    setInspectorOpen,
    toggleInspector,
    toggleInspectorDockSide,
    realignIcons,
  } = useDesktopActions();
  const windows = useDesktopWindows();
  const hasVisibleWindows = windows.some((w) => !w.minimized);
  const { addFolder } = useFoldersActions();
  const folders = useFoldersStore((s) => s.folders);
  const { setDesktopMode } = useShellActions();
  const wallpaper = useWallpaper();
  const inspectorDockSide = useInspectorDockSide();
  const inspectorOpen = useInspectorOpen();
  const [widgetSubOpen, setWidgetSubOpen] = useState(false);
  const widgetRowRef = useRef<HTMLDivElement>(null);
  const widgetSubRef = useRef<HTMLDivElement>(null);
  const [widgetSubPos, setWidgetSubPos] = useState({ left: 0, top: 0 });

  useEffect(() => {
    if (!menu) return;
    const close = () => onClose();
    const onOutside = (e: Event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        !widgetSubRef.current?.contains(e.target as Node)
      ) {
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

  // Reset the submenu whenever the menu is dismissed/reopened.
  useEffect(() => {
    if (!menu) setWidgetSubOpen(false);
  }, [menu]);

  // Drop a new widget at the right-click point, clamped to stay on-canvas.
  const handleAddWidget = (type: DesktopWidget["type"]) => {
    if (!menu) return;
    const size = widgetSize(type);
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const wx = Math.max(8, Math.min(menu.x, vw - size.w - 8));
    const wy = Math.max(8, Math.min(menu.y, vh - size.h - 8));
    addWidget({ type, config: {}, x: wx, y: wy });
    onClose();
  };

  const handleNewFolder = () => {
    const rawName = window.prompt("Nom du nouveau dossier :", "Nouveau dossier");
    if (rawName?.trim()) {
      const rootNames = folders.filter((f) => !f.parentId).map((f) => f.name);
      const uniqueName = getUniqueFolderName(rawName.trim(), rootNames);
      addFolder({
        id: `fld-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
        name: uniqueName,
        parentId: null,
        starred: false,
      });
    }
    onClose();
  };

  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const openWidgetSubmenu = () => {
    const rect = widgetRowRef.current?.getBoundingClientRect();
    if (!rect) return;
    const margin = 12;
    const width = 176;
    const height = 140;
    const left =
      rect.right + width + margin <= window.innerWidth
        ? rect.right
        : Math.max(margin, rect.left - width);
    const top = Math.max(margin, Math.min(rect.top, window.innerHeight - height - margin));
    setWidgetSubPos({ left, top });
    setWidgetSubOpen(true);
  };

  const closeWidgetSubmenuOnLeave = (relatedTarget: EventTarget | null) => {
    if (
      relatedTarget instanceof Node &&
      (widgetRowRef.current?.contains(relatedTarget) ||
        widgetSubRef.current?.contains(relatedTarget))
    ) {
      return;
    }
    setWidgetSubOpen(false);
  };

  // Compute position keeping menu strictly inside viewport bounds with safe margins
  useEffect(() => {
    if (!menu) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const el = menuRef.current;
    const width = el ? el.offsetWidth : 240;
    const height = el ? el.offsetHeight : 490;
    const margin = 12;
    const x = Math.max(margin, Math.min(menu.x, vw - width - margin));
    const y = Math.max(margin, Math.min(menu.y, vh - height - margin));
    setPos({ x, y });
  }, [menu]);

  const item =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-popover-foreground/80 transition hover:bg-foreground/8";

  // Keep the menu on-screen with safe insets
  const vw = typeof window !== "undefined" ? window.innerWidth : 9999;
  const vh = typeof window !== "undefined" ? window.innerHeight : 9999;
  const margin = 12;
  const initialX = menu ? Math.max(margin, Math.min(menu.x, vw - 240 - margin)) : 0;
  const initialY = menu ? Math.max(margin, Math.min(menu.y, vh - 490 - margin)) : 0;
  const renderX = pos.x || initialX;
  const renderY = pos.y || initialY;

  return (
    <>
      <AnimatePresence>
        {menu && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.12 }}
            style={{ left: renderX, top: renderY }}
            className="fixed z-[var(--z-modal)] w-60 max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-border bg-popover/95 p-1.5 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
            onScroll={() => setWidgetSubOpen(false)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {/* Nouveau dossier & Outils */}
            <button type="button" className={item} onClick={handleNewFolder}>
              <FolderPlus className="size-3.5 text-amber-500" /> Nouveau dossier
            </button>
            <button
              type="button"
              className={item}
              onClick={() => {
                openApp("upload");
                onClose();
              }}
            >
              <Upload className="size-3.5 text-emerald-500" /> Importer des données
            </button>

            <div className="my-1 h-px bg-border" />

            {/* Inspecteur Moudir */}
            <button
              type="button"
              className={item}
              onClick={() => {
                toggleInspector();
                onClose();
              }}
            >
              {inspectorDockSide === "left" ? (
                <PanelLeft className="size-3.5 text-primary" />
              ) : (
                <PanelRight className="size-3.5 text-primary" />
              )}
              <span>{inspectorOpen ? "Masquer l'inspecteur" : "Afficher l'inspecteur"}</span>
              <span className="ml-auto text-[10px] text-muted-foreground">
                ({inspectorDockSide === "left" ? "Gauche" : "Droite"})
              </span>
            </button>
            <button
              type="button"
              className={item}
              onClick={() => {
                toggleInspectorDockSide();
                setInspectorOpen(true);
                onClose();
              }}
            >
              <ArrowLeftRight className="size-3.5" />
              <span>
                Basculer l'inspecteur à {inspectorDockSide === "left" ? "droite" : "gauche"}
              </span>
            </button>

            <div className="my-1 h-px bg-border" />

            {/* Organisation du bureau */}
            <button
              type="button"
              className={item}
              onClick={() => {
                realignIcons();
                onClose();
              }}
            >
              <Grid2x2 className="size-3.5" /> Réaligner les icônes
            </button>
            <button
              type="button"
              className={item}
              onClick={() => {
                toggleLauncher();
                onClose();
              }}
            >
              <LayoutGrid className="size-3.5" /> Applications
            </button>
            <button
              type="button"
              data-testid="context-menu-auto-tile"
              className={item}
              onClick={() => {
                autoTile({ w: window.innerWidth, h: window.innerHeight });
                onClose();
              }}
            >
              <LayoutGrid className="size-3.5" /> Disposer en mosaïque (Auto-Tile)
            </button>
            <button
              type="button"
              data-testid="context-menu-cascade"
              className={item}
              onClick={() => {
                cascadeArrange({ w: window.innerWidth, h: window.innerHeight });
                onClose();
              }}
            >
              <Layers className="size-3.5" /> Ranger en cascade
            </button>
            <button
              type="button"
              data-testid="context-menu-toggle-show-desktop"
              className={item}
              onClick={() => {
                toggleShowDesktop();
                onClose();
              }}
            >
              {hasVisibleWindows ? (
                <>
                  <Minimize2 className="size-3.5" /> Afficher le bureau
                </>
              ) : (
                <>
                  <Maximize2 className="size-3.5" /> Restaurer les fenêtres
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="context-menu-close-all"
              className={item}
              onClick={() => {
                closeAll();
                onClose();
              }}
            >
              <X className="size-3.5" /> Tout fermer
            </button>

            <div className="my-1 h-px bg-border" />
            {/* The submenu is portaled so the menu's scroll container cannot clip it. */}
            {/* biome-ignore lint/a11y/noStaticElementInteractions: hover wrapper toggles the submenu; focusable triggers live inside. */}
            <div
              ref={widgetRowRef}
              className="relative"
              onMouseEnter={openWidgetSubmenu}
              onMouseLeave={(event) => closeWidgetSubmenuOnLeave(event.relatedTarget)}
            >
              <button
                type="button"
                className={item}
                aria-haspopup="menu"
                aria-expanded={widgetSubOpen}
                aria-controls="desktop-widget-submenu"
                onClick={openWidgetSubmenu}
                onFocus={openWidgetSubmenu}
              >
                <Plus className="size-3.5" /> Ajouter un widget
                <ChevronRight className="ml-auto size-3.5 text-foreground/40" />
              </button>
            </div>

            <div className="my-1 h-px bg-border" />
            <div className="px-2.5 pb-1 pt-0.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Fond d'écran
            </div>
            <div className="flex gap-1.5 px-2 pb-1.5">
              {WALLPAPERS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  title={wp.label}
                  onClick={() => {
                    setWallpaper(wp.id);
                    onClose();
                  }}
                  className={`size-8 rounded-lg border-2 transition ${wallpaper === wp.id ? "border-primary" : "border-border hover:border-foreground/40"}`}
                  style={{ background: wp.css }}
                />
              ))}
            </div>

            <div className="my-1 h-px bg-border" />
            <button
              type="button"
              className={item}
              onClick={() => {
                if (onExit) onExit();
                else setDesktopMode(false);
                onClose();
              }}
            >
              <MonitorOff className="size-3.5" /> Mode classique
            </button>
            <div className="flex items-center gap-2 px-2.5 py-1 text-[10px] text-muted-foreground">
              <Grid2x2 className="size-3" /> Ctrl/⌘ K pour rechercher
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {menu &&
        widgetSubOpen &&
        createPortal(
          <div
            id="desktop-widget-submenu"
            ref={widgetSubRef}
            role="menu"
            aria-label="Widgets"
            style={widgetSubPos}
            className="fixed z-[var(--z-modal)] w-44 max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-border bg-popover/95 p-1.5 shadow-2xl backdrop-blur-xl"
            onMouseLeave={(event) => closeWidgetSubmenuOnLeave(event.relatedTarget)}
          >
            {WIDGET_CHOICES.map(({ type, label, Icon }) => (
              <button
                key={type}
                type="button"
                role="menuitem"
                className={item}
                onClick={() => handleAddWidget(type)}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
