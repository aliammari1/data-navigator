"use client";

import { Alert, AlertDescription } from "@dn/ui/alert";
import { cn } from "@dn/ui/utils";
import { AlertCircle, AlertTriangle, Info } from "lucide-react";
import { motion } from "motion/react";
import { presentTelecomAlerts } from "../../domain/telecom-presentation";
import type * as Types from "../../domain/types";

export function AlertBanner({
  kpi,
  canals,
}: {
  kpi: Types.KPISummary;
  canals: Types.CanalSummary[];
}) {
  const alerts = presentTelecomAlerts(kpi, canals);

  if (alerts.length === 0) return null;

  return (
    <div className="space-y-2">
      {alerts.map((a, idx) => (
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
            variant={a.variant}
            className={cn("rounded-xl py-2.5 text-xs shadow-xs", a.className)}
          >
            {a.icon === "critical" ? (
              <AlertTriangle className="size-4" />
            ) : a.icon === "warning" ? (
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
