"use client";

import { cn } from "@dn/ui/utils";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  Link2,
  Save,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { BriefActionStatus, BriefSections, OperationsBrief } from "../../index";

const ACTION_STATUS_OPTIONS: ReadonlyArray<{ value: BriefActionStatus; labelFr: string }> = [
  { value: "a-faire", labelFr: "À faire" },
  { value: "en-cours", labelFr: "En cours" },
  { value: "fait", labelFr: "Fait" },
];

/**
 * Props for {@link OperationsBriefCard}.
 */
export interface OperationsBriefCardProps {
  brief: OperationsBrief;
  revisionConflict?: boolean;
  isSaving?: boolean;
  onSaveRevision: (
    briefId: string,
    expectedRevision: number,
    updatedContent: BriefSections,
  ) => void | Promise<void>;
  onUpdateAction: (
    actionId: string,
    expectedRevision: number,
    patch: { ownerLabel?: string; status?: BriefActionStatus },
  ) => void | Promise<void>;
  onExport: (briefId: string, format: "md" | "pdf") => void | Promise<void>;
  onSelectResult?: (resultId: string) => void;
  onMergeProposal?: (proposalId: string) => void;
  onDismissProposal?: (proposalId: string) => void;
  className?: string;
}

/**
 * Editable operations brief card separating verified facts from open hypotheses,
 * preserving user edits when a model proposal arrives concurrently, managing
 * local action items, and triggering exports only on explicit user action.
 */
export function OperationsBriefCard({
  brief,
  revisionConflict = false,
  isSaving = false,
  onSaveRevision,
  onUpdateAction,
  onExport,
  onSelectResult,
  onMergeProposal,
  onDismissProposal,
  className,
}: OperationsBriefCardProps) {
  const [situation, setSituation] = useState(brief.sections.situation);
  const [impact, setImpact] = useState(brief.sections.impact);
  const [syncedRevision, setSyncedRevision] = useState(brief.revision);
  const [ownerDrafts, setOwnerDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(brief.actions.map((action) => [action.id, action.ownerLabel])),
  );

  // Sync local text fields only when the persisted brief revision advances
  // (never clobbering unsaved user edits when a pendingProposal arrives on the same revision).
  useEffect(() => {
    if (brief.revision !== syncedRevision) {
      setSituation(brief.sections.situation);
      setImpact(brief.sections.impact);
      setSyncedRevision(brief.revision);
    }
  }, [brief.revision, brief.sections.situation, brief.sections.impact, syncedRevision]);

  useEffect(() => {
    setOwnerDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const action of brief.actions) {
        next[action.id] = prev[action.id] ?? action.ownerLabel;
      }
      return next;
    });
  }, [brief.actions]);

  function handleSave() {
    void onSaveRevision(brief.id, brief.revision, {
      ...brief.sections,
      situation,
      impact,
    });
  }

  return (
    <section
      data-testid="operations-brief-card"
      aria-label={`Brief opérationnel : ${brief.titleFr}`}
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-xs",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Brief opérationnel
            </span>
            <span
              data-testid="brief-revision-badge"
              className="rounded-full border border-border/70 bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
            >
              Rév. {brief.revision}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-foreground">{brief.titleFr}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            data-testid="brief-save-button"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Save aria-hidden className="size-3.5" />
            <span>{isSaving ? "Enregistrement..." : "Enregistrer"}</span>
          </button>
          <button
            type="button"
            onClick={() => void onExport(brief.id, "md")}
            data-testid="brief-export-md-button"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download aria-hidden className="size-3.5" />
            <span>Exporter MD</span>
          </button>
          <button
            type="button"
            onClick={() => void onExport(brief.id, "pdf")}
            data-testid="brief-export-pdf-button"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download aria-hidden className="size-3.5" />
            <span>Exporter PDF</span>
          </button>
        </div>
      </header>

      {revisionConflict ? (
        <div
          role="alert"
          data-testid="brief-conflict-warning"
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
        >
          <AlertTriangle
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
          />
          <span>
            Conflit de révision détecté : ce brief a été modifié entre-temps. Vérifiez vos
            modifications avant de réenregistrer.
          </span>
        </div>
      ) : null}

      {brief.pendingProposal ? (
        <div
          role="status"
          data-testid="brief-pending-proposal-banner"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-foreground"
        >
          <div className="flex min-w-0 items-start gap-2">
            <Sparkles
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400"
            />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">
                Proposition en attente (basée sur la révision {brief.pendingProposal.baseRevision})
              </span>
              <span className="text-muted-foreground">
                {brief.pendingProposal.summaryFr ??
                  "Vos modifications locales sont conservées et n'ont pas été écrasées."}
              </span>
            </div>
          </div>
          {(() => {
            const proposalId = brief.pendingProposal.proposalId;
            if (!onMergeProposal && !onDismissProposal) {
              return null;
            }
            return (
              <div className="flex items-center gap-1.5">
                {onMergeProposal ? (
                  <button
                    type="button"
                    onClick={() => onMergeProposal(proposalId)}
                    className="cursor-pointer rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Examiner
                  </button>
                ) : null}
                {onDismissProposal ? (
                  <button
                    type="button"
                    onClick={() => onDismissProposal(proposalId)}
                    className="cursor-pointer rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    Ignorer
                  </button>
                ) : null}
              </div>
            );
          })()}
        </div>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground">Situation</span>
          <textarea
            aria-label="Situation"
            data-testid="brief-situation-input"
            value={situation}
            onChange={(event) => setSituation(event.target.value)}
            rows={4}
            className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-foreground">Impact</span>
          <textarea
            aria-label="Impact"
            data-testid="brief-impact-input"
            value={impact}
            onChange={(event) => setImpact(event.target.value)}
            rows={4}
            className="w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div
          data-testid="brief-verified-facts-section"
          className="flex flex-col gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 aria-hidden className="size-3.5" />
            <span>Faits vérifiés</span>
          </div>
          {brief.sections.faitsVerifies.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun fait vérifié rattaché.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {brief.sections.faitsVerifies.map((fact, idx) => (
                <li
                  key={fact.id ?? `fact-${idx}-${fact.resultId}`}
                  className="flex flex-col gap-1 text-xs text-foreground"
                >
                  <span>{fact.textFr}</span>
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectResult?.(fact.resultId)}
                      data-testid={`brief-fact-evidence-${fact.resultId}`}
                      aria-label={`Ouvrir la preuve ${fact.resultId}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-0.5 font-mono text-[10px] text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Link2 aria-hidden className="size-2.5 text-muted-foreground" />
                      <span>{fact.resultId}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          data-testid="brief-open-points-section"
          className="flex flex-col gap-2 rounded-lg border border-sky-500/25 bg-sky-500/5 p-3"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
            <FlaskConical aria-hidden className="size-3.5" />
            <span>Points ouverts / Hypothèses</span>
          </div>
          {brief.sections.pointsOuverts.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun point ouvert.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {brief.sections.pointsOuverts.map((point, idx) => (
                <li
                  key={point.id ?? `open-${idx}`}
                  className="flex items-start gap-2 text-xs text-foreground"
                >
                  <span className="mt-0.5 shrink-0 rounded-full border border-sky-500/30 bg-background px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    Hypothèse
                  </span>
                  <span>{point.textFr}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div data-testid="brief-actions-section" className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold text-foreground">Actions locales</h4>
        {brief.actions.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucune action enregistrée.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {brief.actions.map((action) => {
              const ownerValue = ownerDrafts[action.id] ?? action.ownerLabel;
              return (
                <li
                  key={action.id}
                  data-testid={`brief-action-row-${action.id}`}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-background/70 p-2.5"
                >
                  <span className="min-w-[180px] flex-1 text-xs text-foreground">
                    {action.textFr}
                  </span>
                  <input
                    type="text"
                    aria-label={`Responsable pour ${action.textFr}`}
                    data-testid={`brief-action-owner-${action.id}`}
                    value={ownerValue}
                    placeholder="Responsable"
                    onChange={(event) => {
                      const nextOwner = event.target.value;
                      setOwnerDrafts((prev) => ({ ...prev, [action.id]: nextOwner }));
                    }}
                    onBlur={() => {
                      if (ownerValue !== action.ownerLabel) {
                        void onUpdateAction(action.id, action.revision, {
                          ownerLabel: ownerValue,
                        });
                      }
                    }}
                    className="w-36 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <select
                    aria-label={`Statut pour ${action.textFr}`}
                    data-testid={`brief-action-status-${action.id}`}
                    value={action.status}
                    onChange={(event) => {
                      const nextStatus = event.target.value as BriefActionStatus;
                      void onUpdateAction(action.id, action.revision, {
                        status: nextStatus,
                      });
                    }}
                    className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {ACTION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.labelFr}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
