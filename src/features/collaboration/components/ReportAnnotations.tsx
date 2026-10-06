"use client";

import { Activity, StickyNote } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { useAnnotations } from "../hooks/useAnnotations";
import { StickyNoteAnnotation } from "./StickyNoteAnnotation";

export const REPORT_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "transactions", label: "Transactions" },
  { id: "channels", label: "Channels" },
  { id: "anomalies", label: "Anomalies" },
  { id: "operators", label: "Operators" },
  { id: "regions", label: "Regions" },
];

export function HubLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Activity className="size-4 animate-pulse" />
      Loading collaboration data…
    </div>
  );
}

export function SectionAnnotationRow({
  section,
  onCount,
}: {
  section: (typeof REPORT_SECTIONS)[number];
  onCount: (sectionId: string, count: number) => void;
}) {
  const { notes, unresolvedCount } = useAnnotations(section.id);

  useEffect(() => {
    onCount(section.id, notes.length);
  }, [section.id, notes.length, onCount]);

  if (notes.length === 0) return null;

  return (
    <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
      <div className="flex items-center gap-3">
        <StickyNote className="size-4 text-amber-500 shrink-0" />
        <div>
          <p className="text-sm font-medium text-foreground">{section.label}</p>
          <p className="text-xs text-muted-foreground">
            {notes.length} note{notes.length !== 1 ? "s" : ""}
            {unresolvedCount > 0 && ` · ${unresolvedCount} unresolved`}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {unresolvedCount > 0 && (
          <Badge className="bg-amber-500 text-white text-[10px]">{unresolvedCount}</Badge>
        )}
        <StickyNoteAnnotation sectionId={section.id} sectionLabel={section.label} />
      </div>
    </div>
  );
}

export function ReportAnnotationsEmpty() {
  return (
    <div className="flex flex-col items-center gap-3 py-12">
      <StickyNote className="size-10 text-muted-foreground/30" />
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">No annotations yet</p>
        <p className="text-xs text-muted-foreground mt-1">
          Add notes to any report section using the sticky note button.
        </p>
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        {REPORT_SECTIONS.map((s) => (
          <div
            key={s.id}
            className="flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2"
          >
            <span className="text-xs text-muted-foreground">{s.label}</span>
            <StickyNoteAnnotation sectionId={s.id} sectionLabel={s.label} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportAnnotations() {
  const [counts, setCounts] = useState<Record<string, number>>({});

  const handleCount = useCallback((sectionId: string, count: number) => {
    setCounts((prev) => (prev[sectionId] === count ? prev : { ...prev, [sectionId]: count }));
  }, []);

  const hasAny = useMemo(() => Object.values(counts).some((c) => c > 0), [counts]);

  // Always mount the rows so each `useAnnotations` hook stays subscribed and
  // reports its count; toggle the empty-state overlay from the reactive totals.
  return (
    <div className="space-y-3">
      {REPORT_SECTIONS.map((section) => (
        <SectionAnnotationRow key={section.id} section={section} onCount={handleCount} />
      ))}
      {!hasAny && <ReportAnnotationsEmpty />}
    </div>
  );
}
