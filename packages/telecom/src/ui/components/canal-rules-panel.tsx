"use client";

import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@dn/ui/select";
import { Switch } from "@dn/ui/switch";
import { cn } from "@dn/ui/utils";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  FileCode2,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  describeChannelCriteria,
  isChannelRevenue,
  SPEC_CHANNEL_SECTIONS,
} from "../../domain/spec-channel-sections";
import type { ColumnMapping, UnclassifiedCanalCombo } from "../../domain/types";
import { type ChannelScope, useSpecChannelEditor } from "../hooks/use-spec-channel-editor";

export interface CanalRulesPanelProps {
  mapping: ColumnMapping;
  fetchUnclassifiedCanalCombos: (mapping: ColumnMapping) => Promise<UnclassifiedCanalCombo[]>;
  pendingCombo?: UnclassifiedCanalCombo | null;
  onPendingComboHandled?: () => void;
}

const SCOPE_OPTIONS: Array<{ value: ChannelScope; label: string }> = [
  { value: "brand", label: "Marque seule" },
  { value: "layer", label: "Marque + Couche" },
  { value: "layer-group", label: "Marque + Couche + Groupe" },
  { value: "msisdn", label: "Marque + MSISDN" },
];

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }
  return (
    <p role="alert" className="mt-1 text-xs text-destructive">
      {message}
    </p>
  );
}

function comboLabel(combo: UnclassifiedCanalCombo): string {
  return [
    `Marque ${combo.brandD || "∅"}`,
    combo.accountLayerId && `Couche ${combo.accountLayerId}`,
    combo.accountGroupId && `Groupe ${combo.accountGroupId}`,
    combo.accountMsisdn && `MSISDN ${combo.accountMsisdn}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Edits the channel identification rules of the spec, section by section (spec §2 to §6). */
export function CanalRulesPanel(props: CanalRulesPanelProps) {
  const editor = useSpecChannelEditor(props);
  const { spec, draft, errors, updateDraft } = editor;
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const needle = query.trim().toLowerCase();

  const sections = SPEC_CHANNEL_SECTIONS.map((section) => ({
    section,
    channels: section
      .read(spec)
      .map((channel, index) => ({ channel, index }))
      .filter(
        ({ channel }) =>
          !needle ||
          `${channel.name} ${describeChannelCriteria(channel)}`.toLowerCase().includes(needle),
      ),
  })).filter(({ channels }) => channels.length > 0);
  const channelCount = SPEC_CHANNEL_SECTIONS.reduce((sum, s) => sum + s.read(spec).length, 0);
  const draftSection = draft
    ? SPEC_CHANNEL_SECTIONS.find((section) => section.id === draft.sectionId)
    : undefined;

  const toggleSection = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Rechercher un canal"
            placeholder="Rechercher un canal, une marque, un MSISDN…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-9 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
            <FileCode2 className="size-3.5" />
            {channelCount} canaux · enregistrés dans la spécification
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={editor.refresh}
            disabled={editor.loading}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw className={cn("size-3.5", editor.loading && "animate-spin")} />
            Actualiser
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => editor.createChannel()}
            className="h-9 gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            Nouveau Canal
          </Button>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <section
            className={cn(
              "overflow-hidden rounded-xl border",
              editor.unknownCombos.length > 0
                ? "border-amber-500/30 bg-amber-500/5"
                : "border-border bg-card",
            )}
          >
            <div className="flex items-center gap-2.5 px-4 py-2.5">
              {editor.unknownCombos.length > 0 ? (
                <AlertTriangle className="size-4 flex-none text-amber-600 dark:text-amber-400" />
              ) : (
                <CheckCircle2 className="size-4 flex-none text-emerald-600 dark:text-emerald-400" />
              )}
              <p className="text-sm font-medium text-foreground">
                {editor.unknownCombos.length > 0
                  ? "Combinaisons sans canal"
                  : "Toutes les transactions correspondent à un canal"}
              </p>
              <p className="ml-auto text-xs tabular-nums text-muted-foreground">
                {editor.loading ? "Analyse…" : editor.unknownCombos.length || ""}
              </p>
            </div>
            {editor.unknownCombos.length > 0 && (
              <div className="max-h-64 divide-y divide-amber-500/20 overflow-y-auto border-t border-amber-500/20">
                {editor.unknownCombos.map((combo) => (
                  <button
                    key={`${combo.brandD}|${combo.accountLayerId}|${combo.accountGroupId}|${combo.accountMsisdn}`}
                    type="button"
                    onClick={() => editor.createFromCombo(combo)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-amber-500/10"
                  >
                    <code className="min-w-0 break-words font-mono text-xs text-foreground">
                      {comboLabel(combo)}
                    </code>
                    <span className="flex flex-none items-center gap-2 text-xs text-muted-foreground">
                      <span className="tabular-nums">{combo.total.toLocaleString("fr-FR")} tx</span>
                      <Plus className="size-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {sections.map(({ section, channels }) => {
              const open = needle.length > 0 || !collapsed.has(section.id);
              return (
                <div key={section.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleSection(section.id)}
                    className="flex w-full items-center gap-3 bg-muted/20 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                  >
                    <ChevronRight
                      className={cn(
                        "size-4 flex-none text-muted-foreground transition-transform",
                        open && "rotate-90",
                      )}
                    />
                    <span className="w-14 flex-none font-mono text-xs text-muted-foreground">
                      §{section.number}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">
                      <span className="text-muted-foreground">{section.chapter} — </span>
                      <span className="font-medium text-foreground">{section.title}</span>
                    </span>
                    <span className="flex-none text-xs tabular-nums text-muted-foreground">
                      {channels.length}
                    </span>
                  </button>
                  {open && (
                    <div className="divide-y divide-border">
                      {channels.map(({ channel, index }) => {
                        const active =
                          draft?.originSectionId === section.id && draft.index === index;
                        return (
                          <button
                            key={`${section.id}-${index}`}
                            type="button"
                            onClick={() => editor.selectChannel(section.id, index)}
                            className={cn(
                              "relative grid w-full grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 py-2.5 pr-4 pl-11 text-left transition-colors hover:bg-muted/40",
                              active &&
                                "bg-primary/10 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
                            )}
                          >
                            <span className="truncate text-sm text-foreground" title={channel.name}>
                              {channel.name}
                            </span>
                            <span className="truncate font-mono text-xs text-muted-foreground">
                              {describeChannelCriteria(channel)}
                            </span>
                            {section.revenue && !isChannelRevenue(channel) ? (
                              <span className="rounded-md bg-amber-500/10 px-1.5 py-px text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                Non revenu
                              </span>
                            ) : (
                              <span />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {sections.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                Aucun canal ne correspond à « {query} ».
              </div>
            )}
          </div>
        </div>

        <aside className="h-fit rounded-xl border border-border bg-card p-4 shadow-xs lg:sticky lg:top-4">
          {!draft ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
              <MousePointerClick className="size-5 text-muted-foreground" aria-hidden />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Sélectionnez un canal ou une combinaison sans canal, ou créez un nouveau canal.
              </p>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void editor.save();
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-foreground">
                  {draft.index === null ? "Nouveau canal" : "Modifier le canal"}
                </h4>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Fermer"
                  onClick={editor.closeDraft}
                  className="size-7 text-muted-foreground"
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  Section de la spécification
                </span>
                <Select
                  value={draft.sectionId}
                  onValueChange={(sectionId) => updateDraft({ sectionId })}
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SPEC_CHANNEL_SECTIONS.filter(
                      (section) => !section.single || section.id === draft.originSectionId,
                    ).map((section) => (
                      <SelectItem key={section.id} value={section.id} className="text-xs">
                        §{section.number} {section.chapter} — {section.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground">Nom du canal</span>
                <Input
                  value={draft.name}
                  aria-invalid={Boolean(errors.name)}
                  onChange={(event) => updateDraft({ name: event.target.value })}
                  placeholder="Ex. IZIPAY, SMT, NEWPAY"
                  className="h-9"
                />
                <FieldError message={errors.name} />
              </label>

              <fieldset>
                <legend className="text-xs font-medium text-foreground">
                  Critères d'identification
                </legend>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {SCOPE_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors",
                        draft.scope === option.value
                          ? "border-primary/60 bg-primary/10 text-foreground"
                          : "border-border text-muted-foreground hover:bg-muted/40",
                      )}
                    >
                      <input
                        type="radio"
                        name="spec-channel-scope"
                        checked={draft.scope === option.value}
                        onChange={() => updateDraft({ scope: option.value })}
                        className="accent-primary"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-foreground">
                  Marques <span className="font-normal text-muted-foreground">BRAND_D</span>
                </span>
                <Input
                  value={draft.brands}
                  aria-invalid={Boolean(errors.brands)}
                  onChange={(event) => updateDraft({ brands: event.target.value })}
                  placeholder="Ex. 56, 57, 58, 59"
                  className="h-9 font-mono"
                />
                <FieldError message={errors.brands} />
              </label>

              {(draft.scope === "layer" || draft.scope === "layer-group") && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-foreground">
                      Couche <span className="font-normal text-muted-foreground">LAYER_ID</span>
                    </span>
                    <Input
                      value={draft.layer}
                      aria-invalid={Boolean(errors.layer)}
                      onChange={(event) => updateDraft({ layer: event.target.value })}
                      className="h-9 font-mono"
                    />
                    <FieldError message={errors.layer} />
                  </label>
                  {draft.scope === "layer-group" && (
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-foreground">
                        Groupe <span className="font-normal text-muted-foreground">GROUP_ID</span>
                      </span>
                      <Input
                        value={draft.group}
                        aria-invalid={Boolean(errors.group)}
                        onChange={(event) => updateDraft({ group: event.target.value })}
                        className="h-9 font-mono"
                      />
                      <FieldError message={errors.group} />
                    </label>
                  )}
                </div>
              )}

              {draft.scope === "msisdn" && (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-foreground">
                    MSISDN <span className="font-normal text-muted-foreground">ACCOUNT_MSISDN</span>
                  </span>
                  <Input
                    value={draft.msisdn}
                    aria-invalid={Boolean(errors.msisdn)}
                    onChange={(event) => updateDraft({ msisdn: event.target.value })}
                    placeholder="Ex. 21619444555"
                    className="h-9 font-mono"
                  />
                  <FieldError message={errors.msisdn} />
                </label>
              )}

              {draftSection?.revenue && (
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2.5">
                  <span>
                    <span className="block text-xs font-medium text-foreground">Type Recharge</span>
                    <span className="block text-xs text-muted-foreground">
                      {draft.revenue
                        ? "Revenu — compté dans le KPI revenu"
                        : "Non revenu — exclu du KPI revenu"}
                    </span>
                  </span>
                  <Switch
                    checked={draft.revenue}
                    onCheckedChange={(revenue) => updateDraft({ revenue })}
                  />
                </label>
              )}

              <div className="flex gap-2 border-t border-border pt-4">
                <Button
                  type="submit"
                  disabled={editor.saving}
                  className="h-9 flex-1 gap-1.5 text-xs"
                >
                  {editor.saving ? (
                    <RefreshCw className="size-3.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5" />
                  )}
                  Enregistrer dans la Spécification
                </Button>
                {draft.index !== null && !draftSection?.single && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={editor.duplicate}
                      className="size-9"
                      title="Dupliquer"
                      aria-label="Dupliquer le canal"
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => void editor.remove()}
                      className="size-9 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      title="Supprimer"
                      aria-label="Supprimer le canal"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
