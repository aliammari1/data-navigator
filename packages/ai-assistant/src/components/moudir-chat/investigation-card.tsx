"use client";

import { cn } from "@dn/ui/utils";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileSearch,
  FlaskConical,
  History,
  Link2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type {
  FindingKind,
  FindingStatus,
  InvestigationFinding,
  InvestigationRecord,
  InvestigationStatus,
} from "../../index";

const INVESTIGATION_STATUS_META: Record<
  InvestigationStatus,
  { labelFr: string; badgeClass: string }
> = {
  ouverte: {
    labelFr: "Ouverte",
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
  },
  "en-pause": {
    labelFr: "En pause",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  close: {
    labelFr: "Close",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

const FINDING_KIND_META: Record<FindingKind, { labelFr: string; badgeClass: string }> = {
  constat: {
    labelFr: "Constat",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  hypothese: {
    labelFr: "Hypothèse",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
};

const FINDING_STATUS_META: Record<FindingStatus, { labelFr: string; badgeClass: string }> = {
  etabli: {
    labelFr: "Établi",
    badgeClass: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  "a-verifier": {
    labelFr: "À vérifier",
    badgeClass: "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  contredit: {
    labelFr: "Contredit",
    badgeClass: "border-destructive/40 bg-destructive/10 text-destructive",
  },
};

function FindingStatusIcon({ status }: { status: FindingStatus }) {
  if (status === "etabli") {
    return <CheckCircle2 aria-hidden className="size-3 shrink-0" />;
  }
  if (status === "contredit") {
    return <XCircle aria-hidden className="size-3 shrink-0" />;
  }
  return <Clock aria-hidden className="size-3 shrink-0" />;
}

/**
 * Props for {@link InvestigationCard}.
 */
export interface InvestigationCardProps {
  investigation: InvestigationRecord;
  onSelectResult?: (resultId: string) => void;
  className?: string;
}

function FindingRow({
  finding,
  onSelectResult,
}: {
  finding: InvestigationFinding;
  onSelectResult?: (resultId: string) => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(
    finding.status === "contredit" && finding.events.length > 0,
  );
  const kindMeta = FINDING_KIND_META[finding.kind];
  const statusMeta = FINDING_STATUS_META[finding.status];

  return (
    <li
      data-testid={`investigation-finding-${finding.id}`}
      className="flex flex-col gap-2 rounded-lg border border-border/70 bg-background/70 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            data-testid={`finding-kind-${finding.id}`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              kindMeta.badgeClass,
            )}
          >
            {finding.kind === "constat" ? (
              <FileSearch aria-hidden className="size-3" />
            ) : (
              <FlaskConical aria-hidden className="size-3" />
            )}
            <span>{kindMeta.labelFr}</span>
          </span>
          <span
            data-testid={`finding-status-${finding.id}`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              statusMeta.badgeClass,
            )}
          >
            <FindingStatusIcon status={finding.status} />
            <span>{statusMeta.labelFr}</span>
          </span>
        </div>

        {finding.events.length > 0 ? (
          <button
            type="button"
            onClick={() => setHistoryOpen((open) => !open)}
            aria-expanded={historyOpen}
            aria-label={`Historique du point ${finding.id}`}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <History aria-hidden className="size-3" />
            <span>Historique ({finding.events.length})</span>
            {historyOpen ? (
              <ChevronDown aria-hidden className="size-3" />
            ) : (
              <ChevronRight aria-hidden className="size-3" />
            )}
          </button>
        ) : null}
      </div>

      <p
        data-testid={`finding-statement-${finding.id}`}
        className="text-sm leading-relaxed text-foreground"
      >
        {finding.statementFr}
      </p>

      {finding.nextCheckFr ? (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <AlertCircle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>Prochaine vérification : {finding.nextCheckFr}</span>
        </p>
      ) : null}

      {finding.evidenceResultIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {finding.evidenceResultIds.map((resultId) => (
            <button
              key={resultId}
              type="button"
              onClick={() => onSelectResult?.(resultId)}
              data-testid={`finding-evidence-${resultId}`}
              aria-label={`Ouvrir la preuve ${resultId}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Link2 aria-hidden className="size-3 text-muted-foreground" />
              <span>{resultId}</span>
            </button>
          ))}
        </div>
      ) : null}

      {historyOpen && finding.events.length > 0 ? (
        <div
          data-testid={`finding-history-${finding.id}`}
          className="mt-1 flex flex-col gap-1.5 rounded-md border border-border/60 bg-muted/40 p-2.5"
        >
          <span className="text-[11px] font-medium text-muted-foreground">
            Historique des statuts (énoncé initial conservé)
          </span>
          <ol className="flex flex-col gap-1.5">
            {finding.events.map((event, idx) => {
              const fromLabel = event.fromStatus
                ? FINDING_STATUS_META[event.fromStatus].labelFr
                : "Initial";
              const toLabel = FINDING_STATUS_META[event.toStatus].labelFr;
              return (
                <li
                  key={event.id ?? `${finding.id}-evt-${idx}`}
                  className="flex flex-col gap-1 text-xs text-foreground"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">
                      {fromLabel} → {toLabel}
                    </span>
                    <span className="text-muted-foreground">·</span>
                    <span>{event.reasonFr}</span>
                  </div>
                  {event.evidenceResultIds.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1">
                      {event.evidenceResultIds.map((resultId) => (
                        <button
                          key={`${idx}-${resultId}`}
                          type="button"
                          onClick={() => onSelectResult?.(resultId)}
                          aria-label={`Ouvrir la preuve d'historique ${resultId}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Link2 aria-hidden className="size-2.5 text-muted-foreground" />
                          <span>{resultId}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </li>
  );
}

/**
 * Displays a persisted operational investigation with its objective, status badge,
 * findings distinguishing verified `Constat` entries from `Hypothèse` entries,
 * clickable evidence result chips, and append-only contradiction history.
 */
export function InvestigationCard({
  investigation,
  onSelectResult,
  className,
}: InvestigationCardProps) {
  const statusMeta = INVESTIGATION_STATUS_META[investigation.status];

  return (
    <section
      data-testid="investigation-card"
      aria-label={`Enquête : ${investigation.objectiveFr}`}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xs",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Enquête opérationnelle
          </span>
          <h3 className="text-sm font-semibold text-foreground">{investigation.objectiveFr}</h3>
        </div>
        <span
          data-testid="investigation-status-badge"
          className={cn(
            "inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
            statusMeta.badgeClass,
          )}
        >
          {statusMeta.labelFr}
        </span>
      </header>

      {investigation.findings.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucun constat ou hypothèse enregistré pour le moment.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {investigation.findings.map((finding) => (
            <FindingRow key={finding.id} finding={finding} onSelectResult={onSelectResult} />
          ))}
        </ul>
      )}
    </section>
  );
}
