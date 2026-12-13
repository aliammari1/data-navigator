"use client";

import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@dn/ui/select";
import { cn } from "@dn/ui/utils";
import { FileCode2, Plus, Sparkles, Tag, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import { fmtN, fmtPct } from "../../domain/format";
import {
  moveStatusCode,
  STATUS_BUCKETS,
  type StatusBucket,
  statusBucketForSemantic,
  statusBucketOf,
} from "../../domain/spec-status-buckets";
import { STATUS_AUTO_SEMANTIC_BY_CODE } from "../../domain/status-definitions";
import { buildStatusMapping } from "../../domain/status-mapping";
import {
  getStatusConfigView,
  STATUS_PRESENTATION,
  upsertStatusMapping,
} from "../../domain/telecom-presentation";
import type { TelecomSpec } from "../../domain/telecom-spec-schema";
import type * as Types from "../../domain/types";
import {
  STATUS_CONFIG_SECTION_ID,
  useStatusConfigPresence,
} from "../hooks/use-status-config-presence";
import { telecomCollabHost } from "../host-shell-ports";

const OUTSIDE_SPEC = "outside";

function BucketDot({ semantic }: { semantic: Types.StatusSemantic }) {
  return (
    <span
      className="size-2 flex-none rounded-full"
      style={{ backgroundColor: STATUS_PRESENTATION[semantic].color }}
      aria-hidden
    />
  );
}

function BucketSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-label={label} className="h-8 w-full text-xs sm:w-52">
        <SelectValue placeholder="Non classé" />
      </SelectTrigger>
      <SelectContent>
        {STATUS_BUCKETS.map((bucket) => (
          <SelectItem key={bucket.key} value={bucket.key} className="text-xs">
            <span className="flex items-center gap-2">
              <BucketDot semantic={bucket.semantic} />
              {bucket.label}
              <span className="font-mono text-muted-foreground">{bucket.specName}</span>
            </span>
          </SelectItem>
        ))}
        <SelectItem value={OUTSIDE_SPEC} className="text-xs">
          <span className="flex items-center gap-2">
            <BucketDot semantic="other" />
            Hors spécification
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}

/**
 * Classifies status codes into the spec status lists (§1: SUCCESS, DECLINED,
 * REFUND, HOLD, DOUBT, SUBMITTED). Codes outside the spec stay in the session.
 */
export function StatusConfigPanel({
  rawStatuses,
  mapping,
  onUpdateMapping,
  tableName,
}: {
  rawStatuses: Types.RawStatusRow[];
  mapping: Types.StatusMapping[];
  onUpdateMapping: (m: Types.StatusMapping[]) => void;
  tableName: string;
}) {
  const spec = useTelecomSpecStore((s) => s.spec);
  const saveSpec = useTelecomSpecStore((s) => s.saveSpec);
  const saving = useTelecomSpecStore((s) => s.saving);
  const [newCode, setNewCode] = useState("");
  const [newBucket, setNewBucket] = useState<string>("success");

  const tableRef = useRef<HTMLDivElement | null>(null);
  const collab = telecomCollabHost.get();
  const { PeerPresenceOnSection, RemoteCursorOverlay } = collab;
  collab.useCurrentPage("status-config", STATUS_CONFIG_SECTION_ID);
  useStatusConfigPresence();

  const configView = getStatusConfigView(rawStatuses, mapping);
  const detectedCodes = new Set(rawStatuses.map((status) => status.rawCode));
  const mappedVolumeShare = configView.rows.reduce(
    (sum, row) => (row.mapping ? sum + row.percentage : sum),
    0,
  );

  const persist = async (next: TelecomSpec, message: string) => {
    if (await saveSpec(next)) {
      toast.success(message);
      return true;
    }
    toast.error(useTelecomSpecStore.getState().error ?? "Échec de l'enregistrement.");
    return false;
  };

  const classify = async (code: string, value: string) => {
    const target = value === OUTSIDE_SPEC ? null : (value as StatusBucket["key"]);
    const moved = moveStatusCode(spec, code, target);
    if (!moved.spec) {
      toast.error(moved.error);
      return;
    }
    const bucket = STATUS_BUCKETS.find((b) => b.key === target);
    const saved = await persist(
      moved.spec,
      bucket
        ? `${code} classé ${bucket.specName} dans la spécification.`
        : `${code} retiré de la spécification.`,
    );
    if (saved && !target && !mapping.some((m) => m.rawCode === code)) {
      onUpdateMapping(upsertStatusMapping(mapping, code, code, "other"));
    }
  };

  const autoClassify = async () => {
    let next = spec;
    const outside: Types.StatusMapping[] = [];
    for (const row of configView.rows.filter((r) => !r.mapping)) {
      const code = row.status.rawCode;
      const semantic = STATUS_AUTO_SEMANTIC_BY_CODE[code] ?? "other";
      const bucket = statusBucketForSemantic(semantic);
      const moved = bucket ? moveStatusCode(next, code, bucket.key) : null;
      if (moved?.spec) {
        next = moved.spec;
      } else {
        outside.push(buildStatusMapping(code, code, "other"));
      }
    }
    if (next !== spec && !(await persist(next, "Codes reconnus ajoutés à la spécification."))) {
      return;
    }
    if (outside.length > 0) {
      onUpdateMapping([...mapping, ...outside]);
    }
  };

  const addCode = async () => {
    const code = newCode.trim().toUpperCase();
    if (!code) {
      return;
    }
    if (
      await persist(
        moveStatusCode(spec, code, newBucket as StatusBucket["key"]).spec ?? spec,
        `${code} ajouté à la spécification.`,
      )
    ) {
      setNewCode("");
    }
  };

  return (
    <div className="relative space-y-5">
      <PeerPresenceOnSection
        sectionId={STATUS_CONFIG_SECTION_ID}
        className="absolute -top-2 right-0 z-10"
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div className="flex items-baseline gap-1.5">
            <dd className="text-base font-semibold tabular-nums text-foreground">
              {configView.detectedCount}
            </dd>
            <dt className="text-muted-foreground">codes détectés</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd className="text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {rawStatuses.filter((s) => statusBucketOf(spec, s.rawCode)).length}
            </dd>
            <dt className="text-muted-foreground">dans la spécification</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd
              className={cn(
                "text-base font-semibold tabular-nums",
                configView.unmappedCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground",
              )}
            >
              {configView.unmappedCount}
            </dd>
            <dt className="text-muted-foreground">non classés</dt>
          </div>
        </dl>
        <div className="flex min-w-40 flex-1 items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${mappedVolumeShare}%` }}
            />
          </div>
          <span className="flex-none text-xs tabular-nums text-muted-foreground">
            {fmtPct(mappedVolumeShare)} du volume classé
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void autoClassify()}
          disabled={configView.unmappedCount === 0 || saving}
          className="h-8 gap-1.5 text-xs"
        >
          <Sparkles className="size-3.5 text-primary" /> Classer Automatiquement
        </Button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
          <span>
            Codes bruts lus dans <code className="font-mono text-foreground">{tableName}</code>
          </span>
          <span className="flex items-center gap-1.5">
            <FileCode2 className="size-3.5" /> Chaque choix est enregistré dans la spécification
          </span>
        </div>
        <div
          ref={tableRef}
          className="relative divide-y divide-border overflow-hidden rounded-xl border border-border"
        >
          {configView.rows.map(({ status, mapping: m, percentage, barWidth }, rowIndex) => {
            const bucket = statusBucketOf(spec, status.rawCode);
            const semantic = bucket?.semantic ?? m?.semantic;
            return (
              <div
                key={status.rawCode}
                onPointerEnter={() =>
                  collab.publishSectionCursor({
                    sectionId: STATUS_CONFIG_SECTION_ID,
                    row: rowIndex,
                  })
                }
                onPointerLeave={() => collab.clearSectionCursor()}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-card px-4 py-2.5 transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(6rem,10rem)_minmax(0,1fr)_6rem_auto]"
              >
                <code
                  className="truncate font-mono text-sm font-semibold text-foreground"
                  title={status.rawCode}
                >
                  {status.rawCode}
                </code>
                <div className="col-span-2 row-start-2 h-1 overflow-hidden rounded-full bg-muted sm:col-span-1 sm:row-start-auto">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: semantic ? STATUS_PRESENTATION[semantic].color : "#94a3b8",
                    }}
                  />
                </div>
                <div className="hidden text-right text-xs sm:block">
                  <span className="font-medium tabular-nums text-foreground">
                    {fmtN(status.count)}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {" "}
                    · {fmtPct(percentage)}
                  </span>
                </div>
                <BucketSelect
                  value={bucket?.key ?? (m ? OUTSIDE_SPEC : "")}
                  onChange={(value) => void classify(status.rawCode, value)}
                  label={`Catégorie du statut ${status.rawCode}`}
                  disabled={saving}
                />
              </div>
            );
          })}
          {rawStatuses.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Tag className="size-5 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Chargez un jeu de données pour détecter ses codes statut.
              </p>
            </div>
          )}
          <RemoteCursorOverlay sectionId={STATUS_CONFIG_SECTION_ID} containerRef={tableRef} />
        </div>
      </div>

      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="space-y-0.5">
          <h4 className="text-sm font-medium text-foreground">Listes de la spécification</h4>
          <p className="text-xs text-muted-foreground">
            Codes absents du jeu de données en gris. Retirez un code avec ×, ou ajoutez-en un.
          </p>
        </div>
        <div className="grid gap-x-6 gap-y-3 md:grid-cols-2">
          {STATUS_BUCKETS.map((bucket) => {
            const codes = spec.dailyReport.statuses[bucket.key];
            return (
              <div key={bucket.key} className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <BucketDot semantic={bucket.semantic} />
                  <span className="font-medium text-foreground">{bucket.label}</span>
                  <span className="font-mono text-muted-foreground">{bucket.specName}</span>
                  <span className="ml-auto tabular-nums text-muted-foreground">{codes.length}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {codes.map((code) => (
                    <span
                      key={code}
                      className={cn(
                        "flex items-center gap-0.5 rounded-md border py-px pr-0.5 pl-1.5 font-mono text-[11px]",
                        detectedCodes.has(code)
                          ? "border-border bg-muted/40 text-foreground"
                          : "border-dashed border-border text-muted-foreground",
                      )}
                    >
                      {code}
                      <button
                        type="button"
                        aria-label={`Retirer ${code} de ${bucket.specName}`}
                        disabled={saving || codes.length <= 1}
                        onClick={() => void classify(code, OUTSIDE_SPEC)}
                        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-destructive disabled:opacity-30"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void addCode();
          }}
          className="flex flex-wrap items-center gap-2 border-t border-border pt-3"
        >
          <Input
            type="text"
            aria-label="Code brut"
            placeholder="Code brut, ex. PST3"
            value={newCode}
            onChange={(event) => setNewCode(event.target.value.toUpperCase())}
            className="h-8 w-40 font-mono text-xs placeholder:font-sans"
          />
          <BucketSelect value={newBucket} onChange={setNewBucket} label="Liste du nouveau code" />
          <Button
            type="submit"
            size="sm"
            disabled={!newCode.trim() || newBucket === OUTSIDE_SPEC || saving}
            className="h-8 gap-1.5 text-xs"
          >
            <Plus className="size-3.5" /> Ajouter
          </Button>
        </form>
      </section>
    </div>
  );
}
