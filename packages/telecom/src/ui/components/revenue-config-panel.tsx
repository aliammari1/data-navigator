"use client";

import { Input } from "@dn/ui/input";
import { Switch } from "@dn/ui/switch";
import { cn } from "@dn/ui/utils";
import { Info, Search } from "lucide-react";
import { memo, useState } from "react";
import { toast } from "sonner";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import {
  describeChannelCriteria,
  isChannelRevenue,
  SPEC_CHANNEL_SECTIONS,
  type SpecChannelSection,
} from "../../domain/spec-channel-sections";

const REVENUE_SECTIONS = SPEC_CHANNEL_SECTIONS.filter((section) => section.revenue);

/** Toggles the Type Recharge (Revenu / Non Revenu) of every spec channel the revenue KPI uses. */
export const RevenueConfigPanel = memo(function RevenueConfigPanel() {
  const spec = useTelecomSpecStore((s) => s.spec);
  const saveSpec = useTelecomSpecStore((s) => s.saveSpec);
  const saving = useTelecomSpecStore((s) => s.saving);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const sections = REVENUE_SECTIONS.map((section) => ({
    section,
    channels: section
      .read(spec)
      .map((channel, index) => ({ channel, index, revenue: isChannelRevenue(channel) }))
      .filter(
        ({ channel }) =>
          !needle ||
          `${channel.name} ${describeChannelCriteria(channel)}`.toLowerCase().includes(needle),
      ),
  })).filter(({ channels }) => channels.length > 0);

  const all = REVENUE_SECTIONS.flatMap((section) =>
    section.read(spec).map((channel) => ({ section, channel })),
  );
  const excluded = all.filter(({ channel }) => !isChannelRevenue(channel));

  const toggle = async (section: SpecChannelSection, index: number, revenue: boolean) => {
    const next = structuredClone(spec);
    section.write(
      next,
      section.read(next).map((channel, i) => (i === index ? { ...channel, revenue } : channel)),
    );
    const name = section.read(spec)[index]?.name ?? "";
    if (await saveSpec(next)) {
      toast.success(
        revenue ? `« ${name} » compté dans le revenu.` : `« ${name} » exclu du revenu.`,
      );
    } else {
      toast.error(useTelecomSpecStore.getState().error ?? "Échec de l'enregistrement.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
          <p>
            Le KPI revenu additionne les transactions réussies des canaux marqués{" "}
            <strong className="font-medium text-foreground">Revenu</strong>. Chaque bascule est
            enregistrée dans la spécification (champ <code className="font-mono">revenue</code>) et
            tous les rapports la suivent.
          </p>
          <p className="tabular-nums">
            <span className="font-medium text-emerald-700 dark:text-emerald-300">
              {all.length - excluded.length} revenu
            </span>
            {" · "}
            <span className="font-medium text-amber-700 dark:text-amber-300">
              {excluded.length} non revenu
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-xs">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Info className="size-3.5 text-amber-600 dark:text-amber-400" />
            Exclus du revenu (Type Recharge)
          </div>
          {excluded.length === 0 ? (
            <p className="mt-2 text-muted-foreground">Tous les canaux comptent dans le revenu.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {excluded.map(({ section, channel }) => (
                <li key={`${section.id}-${channel.name}`}>
                  <strong className="font-medium text-foreground">{channel.name}</strong>{" "}
                  <span>
                    — §{section.number} {section.title}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Rechercher un canal"
          placeholder="Rechercher par nom ou critère…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-8 pl-8 text-xs"
        />
      </div>

      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {sections.map(({ section, channels }) => (
          <section key={section.id}>
            <h4 className="flex items-baseline gap-3 bg-muted/20 px-4 py-2 text-sm">
              <span className="w-14 flex-none font-mono text-xs text-muted-foreground">
                §{section.number}
              </span>
              <span className="min-w-0 truncate">
                <span className="text-muted-foreground">{section.chapter} — </span>
                <span className="font-medium text-foreground">{section.title}</span>
              </span>
            </h4>
            <div className="divide-y divide-border">
              {channels.map(({ channel, index, revenue }) => (
                <div
                  key={`${section.id}-${index}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 py-2 pr-4 pl-[4.5rem] md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_7rem_auto]"
                >
                  <span className="truncate text-sm text-foreground" title={channel.name}>
                    {channel.name}
                  </span>
                  <span className="col-start-1 row-start-2 truncate font-mono text-xs text-muted-foreground md:col-start-auto md:row-start-auto">
                    {describeChannelCriteria(channel)}
                  </span>
                  <span
                    className={cn(
                      "hidden text-right text-xs font-medium md:block",
                      revenue
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {revenue ? "Revenu" : "Non revenu"}
                  </span>
                  <Switch
                    checked={revenue}
                    disabled={saving}
                    aria-label={`Compter ${channel.name} dans le revenu`}
                    onCheckedChange={(checked) => void toggle(section, index, checked)}
                    className="row-span-2 md:row-span-1"
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
        {sections.length === 0 && (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Aucun canal ne correspond à « {query} ».
          </div>
        )}
      </div>
    </div>
  );
});
