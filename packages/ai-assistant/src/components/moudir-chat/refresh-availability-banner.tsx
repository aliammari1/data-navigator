"use client";

import { cn } from "@dn/ui/utils";
import { AlertTriangle, Check, Pause, Play, RefreshCw, X } from "lucide-react";
import type { RefreshRun } from "../../services/operations-chat-client.js";

/**
 * Props for `RefreshAvailabilityBanner`.
 */
export interface RefreshAvailabilityBannerProps {
  /** Refresh run associated with the brief or pinned analysis. */
  run: RefreshRun;
  /** Human-readable provenance summary of the currently displayed results. */
  previousProvenance?: string;
  /** Human-readable provenance summary of the newly computed results. */
  newProvenance?: string;
  /** Whether automatic import-triggered refresh is currently enabled. */
  refreshEnabled: boolean;
  /** Explicit flag when comparison coverage between old and new periods is unequal. */
  unequalComparison?: boolean;
  /** Explicit list of incomplete dates in the refreshed result window. */
  incompleteDays?: string[];
  /** Disables the adopt action while adoption is in flight. */
  isAdopting?: boolean;
  /** Disables the cancel action while cancellation is in flight. */
  isCancelling?: boolean;
  /** Creates a new brief revision or pin without overwriting manual edits. */
  onAdopt?: (runId: string) => void;
  /** Cancels an in-progress or pending refresh run. */
  onCancel?: (runId: string) => void;
  /** Pauses or reactivates automatic refresh for the underlying saved analysis. */
  onToggleEnabled?: (nextEnabled: boolean) => void;
  className?: string;
}

const ACTION_BUTTON_BASE =
  "inline-flex cursor-pointer items-center gap-1 rounded-md border border-border/70 bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Compact French banner indicating newly available or in-progress refresh
 * results for a brief or pin. Surfaces provenance changes, explicit
 * comparability caveats, and manual adoption/cancellation/pause controls so
 * user edits are never overwritten silently.
 */
export function RefreshAvailabilityBanner({
  run,
  previousProvenance,
  newProvenance,
  refreshEnabled,
  unequalComparison,
  incompleteDays,
  isAdopting = false,
  isCancelling = false,
  onAdopt,
  onCancel,
  onToggleEnabled,
  className,
}: RefreshAvailabilityBannerProps) {
  const isCompleted = run.status === "termine";
  const isInProgress = run.status === "en-cours" || run.status === "en-attente";

  if (!isCompleted && !isInProgress) {
    return null;
  }

  const resolvedPrevious =
    previousProvenance?.trim() ||
    run.diff?.previousPeriod?.trim() ||
    run.diff?.previousGeneration?.trim() ||
    null;
  const resolvedNext =
    newProvenance?.trim() ||
    run.diff?.targetPeriod?.trim() ||
    run.diff?.targetGeneration?.trim() ||
    run.targetGeneration;

  const hasUnequalComparison = Boolean(unequalComparison ?? run.diff?.unequalComparison);
  const resolvedIncompleteDays = incompleteDays ?? run.diff?.incompleteDays ?? [];
  const hasIncompleteDays = resolvedIncompleteDays.length > 0;
  const hasCaveat = hasUnequalComparison || hasIncompleteDays;

  const headline = isCompleted
    ? "Nouveaux résultats disponibles"
    : run.status === "en-cours"
      ? "Actualisation en cours…"
      : "Actualisation en attente…";

  return (
    <div
      role="status"
      data-testid="refresh-availability-banner"
      aria-label={headline}
      className={cn(
        "flex flex-col gap-2 rounded-xl border border-border/70 bg-muted/50 px-3 py-2 text-xs text-foreground",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <RefreshCw
              aria-hidden
              className={cn("size-3.5 shrink-0 text-primary", isInProgress && "animate-spin")}
            />
            <span>{headline}</span>
          </span>

          <span data-testid="refresh-provenance-summary" className="truncate text-muted-foreground">
            {resolvedPrevious
              ? `${resolvedPrevious} → ${resolvedNext}`
              : `Nouvelle génération : ${resolvedNext}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isCompleted && onAdopt ? (
            <button
              type="button"
              disabled={isAdopting}
              onClick={() => onAdopt(run.id)}
              data-testid="refresh-adopt-button"
              className={cn(
                ACTION_BUTTON_BASE,
                "border-primary/40 bg-primary/10 text-foreground hover:bg-primary/20",
              )}
            >
              <Check aria-hidden className="size-3 shrink-0" />
              <span>Adopter (nouvelle révision)</span>
            </button>
          ) : null}

          {isInProgress && onCancel ? (
            <button
              type="button"
              disabled={isCancelling}
              onClick={() => onCancel(run.id)}
              data-testid="refresh-cancel-button"
              className={ACTION_BUTTON_BASE}
            >
              <X aria-hidden className="size-3 shrink-0" />
              <span>Annuler</span>
            </button>
          ) : null}

          {onToggleEnabled ? (
            <button
              type="button"
              onClick={() => onToggleEnabled(!refreshEnabled)}
              data-testid="refresh-toggle-button"
              className={ACTION_BUTTON_BASE}
            >
              {refreshEnabled ? (
                <>
                  <Pause aria-hidden className="size-3 shrink-0" />
                  <span>Mettre en pause</span>
                </>
              ) : (
                <>
                  <Play aria-hidden className="size-3 shrink-0" />
                  <span>Réactiver</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {hasCaveat ? (
        <div
          role="alert"
          data-testid="refresh-comparability-warning"
          className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-foreground"
        >
          <AlertTriangle
            aria-hidden
            className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
          />
          {hasUnequalComparison ? (
            <span>Couverture de comparaison inégale — comparabilité non garantie.</span>
          ) : null}
          {hasIncompleteDays ? (
            <span>Jours incomplets : {resolvedIncompleteDays.join(", ")}.</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
