"use client";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { motion } from "motion/react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export function AlertBanner({
  kpi,
  canals,
}: {
  kpi: Types.KPISummary;
  canals: Types.CanalSummary[];
}) {
  const alerts: Array<{ level: "critical" | "warning" | "info"; msg: string }> = [];

  if (kpi.successRate < 80)
    alerts.push({
      level: "critical",
      msg: `Critique : le taux de réussite global est de ${fmtPct(kpi.successRate)} — attention immédiate requise`,
    });
  else if (kpi.successRate < 90)
    alerts.push({
      level: "warning",
      msg: `Taux de réussite inférieur à l'objectif de 90% : ${fmtPct(kpi.successRate)}`,
    });

  if (kpi.totalTransactions > 0 && kpi.declinedCount > kpi.totalTransactions * 0.15)
    alerts.push({
      level: "critical",
      msg: `Volume d'échecs élevé : ${fmtN(kpi.declinedCount)} transactions refusées (${fmtPct((kpi.declinedCount / kpi.totalTransactions) * 100)})`,
    });

  for (const c of canals) {
    if (c.successRate < 70 && c.total > 50)
      alerts.push({
        level: "critical",
        msg: `${c.label} : taux de réussite critique ${fmtPct(c.successRate)}`,
      });
    else if (c.successRate < 85 && c.total > 50)
      alerts.push({
        level: "warning",
        msg: `${c.label} : taux de réussite ${fmtPct(c.successRate)} est inférieur à 85%`,
      });
  }

  if (kpi.topErrorCode && kpi.topErrorCode !== "N/A" && kpi.topErrorCode !== "null")
    alerts.push({
      level: "info",
      msg: `Code d'erreur le plus fréquent : ${kpi.topErrorCode}`,
    });

  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2">
      {alerts.slice(0, 5).map((a, idx) => (
        <motion.div
          key={a.msg}
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            delay: idx * 0.07,
            type: "spring",
            stiffness: 350,
            damping: 28,
          }}
        >
          <Alert
            variant={a.level === "critical" ? "destructive" : "default"}
            className={cn(
              "rounded-xl py-2.5 text-xs shadow-xs",
              a.level === "warning" &&
                "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400",
              a.level === "info" &&
                "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300 [&>svg]:text-blue-600 dark:[&>svg]:text-blue-400",
            )}
          >
            {a.level === "critical" ? (
              <AlertTriangle className="size-4" />
            ) : a.level === "warning" ? (
              <AlertCircle className="size-4" />
            ) : (
              <Info className="size-4" />
            )}
            <AlertDescription className="text-xs font-medium leading-relaxed">
              {a.msg}
            </AlertDescription>
          </Alert>
        </motion.div>
      ))}
    </div>
  );
}
