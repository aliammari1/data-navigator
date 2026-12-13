"use client";

import { cn } from "@dn/ui/utils";
import { CircleDollarSign, Database, FileCode2, ListFilter, Settings2, Tag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo } from "react";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import { SPEC_CHANNEL_SECTIONS } from "../../domain/spec-channel-sections";
import { hasUnmappedStatuses } from "../../domain/telecom-presentation";
import type * as Types from "../../domain/types";
import type { ConfigSection } from "../hooks/use-config-tab";
import { useConfigTab } from "../hooks/use-config-tab";
import { telecomShellHost } from "../host-shell-ports";
import { CanalDetectorPanel } from "./canal-detector-panel";
import { CanalRulesPanel } from "./canal-rules-panel";
import { RevenueConfigPanel } from "./revenue-config-panel";
import { Section } from "./section";
import { SpecYamlPanel } from "./spec-yaml-panel";
import { StatusConfigPanel } from "./status-config-panel";

function StorageInfoPanelHost({ tableName }: { tableName: string }) {
  const { StorageInfoPanel } = telecomShellHost.get();
  return <StorageInfoPanel tableName={tableName} />;
}

export const ConfigTab = memo(function ConfigTab({
  m,
  rawStatuses,
  statusMapping,
  onStatusMappingChange,
  tableName,
}: {
  m: Types.ColumnMapping;
  rawStatuses: Types.RawStatusRow[];
  statusMapping: Types.StatusMapping[];
  onStatusMappingChange: (m: Types.StatusMapping[]) => void;
  tableName: string;
}) {
  const {
    section,
    setSection,
    pendingCombo,
    createRuleFromCombo,
    clearPendingCombo,
    fetchUnclassifiedCanalCombos,
    fetchSpecChannelCounts,
  } = useConfigTab(tableName);
  const spec = useTelecomSpecStore((s) => s.spec);
  const channelCount = SPEC_CHANNEL_SECTIONS.reduce(
    (sum, specSection) => sum + specSection.read(spec).length,
    0,
  );

  const sections: Array<{
    key: ConfigSection;
    label: string;
    icon: React.ElementType;
    badge?: string;
  }> = [
    {
      key: "status",
      label: "Config. Statuts",
      icon: Tag,
      badge: hasUnmappedStatuses(rawStatuses, statusMapping) ? "!" : undefined,
    },
    {
      key: "rules",
      label: "Règles de canaux",
      icon: Settings2,
      badge: String(channelCount),
    },
    {
      key: "revenue",
      label: "Config. Revenu",
      icon: CircleDollarSign,
    },
    {
      key: "canals",
      label: "Détection Canal",
      icon: ListFilter,
    },
    {
      key: "spec",
      label: "Spec YAML",
      icon: FileCode2,
    },
    {
      key: "storage",
      label: "Stockage",
      icon: Database,
    },
  ];

  return (
    <div className="space-y-5">
      <h2 className="sr-only">Configuration du rapport</h2>
      <div className="flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1">
        {sections.map(({ key, label, icon: Icon, badge }) => (
          <button
            key={key}
            type="button"
            aria-pressed={section === key}
            title={label}
            onClick={() => setSection(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              section === key
                ? "bg-background text-foreground shadow-sm ring-1 ring-border/70"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground",
            )}
          >
            <Icon className={cn("size-3.5", section === key && "text-primary")} />
            <span className="hidden sm:inline">{label}</span>
            {badge && (
              <span
                className={cn(
                  "min-w-4 rounded-full px-1.5 py-px text-[10px] font-semibold tabular-nums",
                  badge === "!"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {badge}
              </span>
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15 }}
        >
          {section === "status" && (
            <Section
              title="Configuration des Codes Statut"
              description="Associez chaque code brut à une catégorie pour calculer les taux de réussite."
              icon={<Tag className="size-4" />}
            >
              <StatusConfigPanel
                rawStatuses={rawStatuses}
                mapping={statusMapping}
                onUpdateMapping={onStatusMappingChange}
                tableName={tableName}
              />
            </Section>
          )}
          {section === "rules" && (
            <Section
              title="Règles de classification des canaux"
              description="Canaux de la spécification, section par section : marque, couche, groupe ou MSISDN."
              icon={<Settings2 className="size-4" />}
            >
              <CanalRulesPanel
                mapping={m}
                fetchUnclassifiedCanalCombos={fetchUnclassifiedCanalCombos}
                pendingCombo={pendingCombo}
                onPendingComboHandled={clearPendingCombo}
              />
            </Section>
          )}
          {section === "revenue" && (
            <Section
              title="Configuration Type Recharge et KPI Revenu"
              description="Canaux comptés ou exclus du KPI revenu, selon la spécification active."
              icon={<CircleDollarSign className="size-4" />}
            >
              <RevenueConfigPanel />
            </Section>
          )}
          {section === "canals" && (
            <Section
              title="Détecteur de Classification Canal"
              description="Répartition du jeu de données dans chaque canal de la spécification, section par section."
              icon={<ListFilter className="size-4" />}
            >
              <CanalDetectorPanel
                mapping={m}
                statusMapping={statusMapping}
                fetchSpecChannelCounts={fetchSpecChannelCounts}
                fetchUnclassifiedCanalCombos={fetchUnclassifiedCanalCombos}
                onCreateRule={createRuleFromCombo}
              />
            </Section>
          )}
          {section === "spec" && <SpecYamlPanel />}
          {section === "storage" && <StorageInfoPanelHost tableName={tableName} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
});
