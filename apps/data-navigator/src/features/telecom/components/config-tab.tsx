"use client";

import { CircleDollarSign, Database, ListFilter, Settings2, Tag } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo } from "react";
import type { ConfigSection } from "@/features/telecom/hooks/use-config-tab";
import { useConfigTab } from "@/features/telecom/hooks/use-config-tab";
import { ALL_CANAL_RULES } from "@/features/telecom/lib/canal-rule-defaults";
import { mergeCanalRules } from "@/features/telecom/lib/canal-rules";
import { hasUnmappedStatuses } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";
import type { ServiceCodeRow } from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { CanalDetectorPanel } from "./canal-detector-panel";
import { CanalRulesPanel } from "./canal-rules-panel";
import { RevenueConfigPanel } from "./revenue-config-panel";
import { Section } from "./section";
import { StatusConfigPanel } from "./status-config-panel";
import { StorageInfoPanel } from "./storage-info-panel";

export const ConfigTab = memo(function ConfigTab({
  m,
  rawStatuses,
  statusMapping,
  onStatusMappingChange,
  tableName,
  fetchServiceCodeRows,
}: {
  m: Types.ColumnMapping;
  rawStatuses: Types.RawStatusRow[];
  statusMapping: Types.StatusMapping[];
  onStatusMappingChange: (m: Types.StatusMapping[]) => void;
  tableName: string;
  fetchServiceCodeRows: (m: Types.ColumnMapping) => Promise<ServiceCodeRow[]>;
}) {
  const { section, setSection, canalRules, setCanalRules, fetchUnclassifiedCanalCombos } =
    useConfigTab(tableName);
  const mergedCanalRuleCount = mergeCanalRules(canalRules).length;

  const sections: Array<{
    key: ConfigSection;
    label: string;
    icon: React.ElementType;
    badge?: string;
    activeClass: string;
  }> = [
    {
      key: "status",
      label: "Config. Statuts",
      icon: Tag,
      badge: hasUnmappedStatuses(rawStatuses, statusMapping) ? "!" : undefined,
      activeClass: "bg-amber-800 dark:bg-amber-700 text-white shadow-sm shadow-amber-800/30",
    },
    {
      key: "rules",
      label: "Règles de canaux",
      icon: Settings2,
      badge:
        mergedCanalRuleCount > 0
          ? String(mergedCanalRuleCount)
          : ALL_CANAL_RULES.length > 0
            ? String(ALL_CANAL_RULES.length)
            : undefined,
      activeClass: "bg-cyan-600 dark:bg-cyan-500 text-white shadow-sm shadow-cyan-500/30",
    },
    {
      key: "revenue",
      label: "Config. Revenu",
      icon: CircleDollarSign,
      activeClass: "bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm shadow-emerald-500/30",
    },
    {
      key: "canals",
      label: "Détection Canal",
      icon: ListFilter,
      activeClass: "bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm shadow-emerald-500/30",
    },
    {
      key: "storage",
      label: "Stockage",
      icon: Database,
      activeClass: "bg-rose-600 dark:bg-rose-500 text-white shadow-sm shadow-rose-500/30",
    },
  ];

  return (
    <div className="space-y-5">
      <h2 className="sr-only">Configuration du rapport</h2>
      <div className="flex items-center gap-1 bg-muted/50 border border-border rounded-xl p-1">
        {sections.map(({ key, label, icon: Icon, badge, activeClass }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all flex-1 justify-center",
              section === key
                ? activeClass
                : "text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
            {badge && (
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-muted/400 font-bold">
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
            <Section title="Configuration des Codes Statut" icon={<Tag className="w-4 h-4" />}>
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
              icon={<Settings2 className="w-4 h-4" />}
            >
              <CanalRulesPanel
                mapping={m}
                rules={canalRules}
                onRulesChange={setCanalRules}
                fetchUnclassifiedCanalCombos={fetchUnclassifiedCanalCombos}
              />
            </Section>
          )}
          {section === "revenue" && (
            <Section
              title="Configuration Type Recharge et KPI Revenu"
              icon={<CircleDollarSign className="w-4 h-4" />}
            >
              <RevenueConfigPanel />
            </Section>
          )}
          {section === "canals" && (
            <Section
              title="Détecteur de Classification Canal"
              icon={<ListFilter className="w-4 h-4" />}
            >
              <CanalDetectorPanel m={m} fetchServiceCodeRows={fetchServiceCodeRows} />
            </Section>
          )}
          {section === "storage" && <StorageInfoPanel tableName={tableName} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
});
