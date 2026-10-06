"use client";

import { Calendar } from "lucide-react";
import type { Dataset } from "@/core/stores/data-store";
import type { DesktopSelectionKind } from "@/features/desktop/core/context-bus";
import type { TemporalExtraction } from "@/features/folders/lib/date-organizer";
import { KindIcon } from "./inspector-types";

export interface InspectorIdentityCardProps {
  kind: DesktopSelectionKind;
  title: string;
  kindLabel: string;
  datasetEntity: Dataset | null;
  temporal: {
    monthName?: string | null;
    year?: number | null;
    frequency?: string | null;
  } | null;
}

export function InspectorIdentityCard({
  kind,
  title,
  kindLabel,
  datasetEntity,
  temporal,
}: InspectorIdentityCardProps) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{
        background: "var(--glass-bg)",
        borderColor: "var(--glass-hairline)",
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl border"
          style={{
            background: "rgba(255, 255, 255, 0.05)",
            borderColor: "var(--glass-hairline)",
          }}
        >
          <KindIcon kind={kind} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-foreground" title={title}>
            {title}
          </h2>
          <div className="mt-0.5 flex items-center gap-2">
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{
                background: "rgba(255, 255, 255, 0.08)",
                color: "var(--glass-text-dim)",
              }}
            >
              {kindLabel}
            </span>
            {datasetEntity && (
              <span className="text-[11px] text-muted-foreground">
                {datasetEntity.format.toUpperCase()}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Temporal Intelligence Badge */}
      {temporal && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] text-primary">
          <Calendar className="size-3.5 shrink-0" />
          <span className="truncate">
            {temporal.monthName ? `${temporal.monthName} ` : ""}
            {temporal.year ? `${temporal.year} ` : ""}
            {temporal.frequency ? `· ${temporal.frequency}` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
