"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { genId } from "../helpers.js";
import type { ChartSpec, QueryResult } from "../types.js";

export type WidgetSize = "sm" | "md" | "lg" | "wide" | "full";

export interface FormulatorWidget {
  id: string;
  chartSpec: ChartSpec;
  result: QueryResult | null;
  title: string;
  size: WidgetSize;
  attachedTo: string[];
  createdAt: number;
  tableName: string;
  /** Set when the chart is pinned to the dashboard/desktop. Unix ms timestamp. */
  pinnedAt?: number;
}

export interface WidgetRegistryStore {
  widgets: FormulatorWidget[];
  addWidget: (widget: Omit<FormulatorWidget, "id" | "createdAt">) => string;
  removeWidget: (id: string) => void;
  attachToPage: (widgetId: string, pageId: string) => void;
  detachFromPage: (widgetId: string, pageId: string) => void;
  updateWidget: (id: string, patch: Partial<FormulatorWidget>) => void;
  getWidgetsForPage: (pageId: string) => FormulatorWidget[];
  pinWidget: (id: string) => void;
  unpinWidget: (id: string) => void;
  getPinnedWidgets: () => FormulatorWidget[];
}

export const useWidgetRegistry = create<WidgetRegistryStore>()(
  persist(
    (set, get) => ({
      widgets: [],

      addWidget: (widget) => {
        const id = `widget_${Date.now()}_${genId()}`;
        set((s) => ({ widgets: [{ ...widget, id, createdAt: Date.now() }, ...s.widgets] }));
        return id;
      },

      removeWidget: (id) =>
        set((s) => ({
          widgets: s.widgets.filter((w) => w.id !== id),
        })),

      attachToPage: (widgetId, pageId) =>
        set((s) => ({
          widgets: s.widgets.map((w) =>
            w.id === widgetId && !w.attachedTo.includes(pageId)
              ? { ...w, attachedTo: [...w.attachedTo, pageId] }
              : w,
          ),
        })),

      detachFromPage: (widgetId, pageId) =>
        set((s) => ({
          widgets: s.widgets.map((w) =>
            w.id === widgetId ? { ...w, attachedTo: w.attachedTo.filter((p) => p !== pageId) } : w,
          ),
        })),

      updateWidget: (id, patch) =>
        set((s) => ({
          widgets: s.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
        })),

      getWidgetsForPage: (pageId) => get().widgets.filter((w) => w.attachedTo.includes(pageId)),

      pinWidget: (id) =>
        set((s) => ({
          widgets: s.widgets.map((w) => (w.id === id ? { ...w, pinnedAt: Date.now() } : w)),
        })),

      unpinWidget: (id) =>
        set((s) => ({
          widgets: s.widgets.map((w) => (w.id === id ? { ...w, pinnedAt: undefined } : w)),
        })),

      getPinnedWidgets: () => get().widgets.filter((w) => w.pinnedAt !== undefined),
    }),
    {
      name: "formulator-widget-registry-v1",
    },
  ),
);
