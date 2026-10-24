"use client";

import { Radio, Users, Wifi, WifiOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { COLLAB_OPEN_LAN_EVENT } from "@/features/collaboration/lib/collab-ui-events";
import { LanControlCenter } from "@/features/dashboard-shell/components/lan-control-center";
import {
  type LanRestingState,
  useLanStatus,
} from "@/features/dashboard-shell/shell/use-lan-status";
import { cn } from "@/shared/utils";

const STATE_LABEL: Record<LanRestingState, string> = {
  disabled: "Prêt à démarrer",
  offline: "Hors ligne",
  connecting: "Connexion…",
  connected: "Invités actifs",
  unreachable: "Session arrêtée",
};

/**
 * Shown only in Online workspace mode. Host-centric: start a LAN session for browser guests.
 */
export function CollabShellBar() {
  const { state, peerCount } = useLanStatus();
  const [lanOpen, setLanOpen] = useState(false);

  const connected = state === "connected";
  const live = connected || state === "connecting";

  useEffect(() => {
    const onOpenLan = () => setLanOpen(true);
    window.addEventListener(COLLAB_OPEN_LAN_EVENT, onOpenLan);
    return () => window.removeEventListener(COLLAB_OPEN_LAN_EVENT, onOpenLan);
  }, []);

  return (
    <div
      className="fixed bottom-4 right-4 z-40 hidden md:flex flex-col items-end gap-2"
      data-testid="collab-shell-bar"
    >
      <AnimatePresence>
        {lanOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            className="origin-bottom-right"
          >
            <LanControlCenter />
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        data-testid="lan-status-trigger"
        onClick={() => setLanOpen((value) => !value)}
        className={cn(
          "flex items-center gap-2 rounded-full border border-border/80 bg-background/95 px-3 py-1.5 text-[11px] shadow-lg backdrop-blur-md transition-colors hover:bg-muted/80",
          lanOpen && "ring-2 ring-primary/30",
        )}
        title="Session invités navigateur (optionnel)"
      >
        <Radio
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            connected ? "text-emerald-500" : "text-muted-foreground",
          )}
        />
        <span className="font-medium text-foreground">Invités LAN</span>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          {live ? (
            <Wifi className={cn("h-3 w-3", connected ? "text-emerald-500" : "text-amber-500")} />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          <span className={cn(connected && "text-emerald-600 dark:text-emerald-400")}>
            {STATE_LABEL[state]}
          </span>
        </span>
        {connected && (
          <span className="flex items-center gap-0.5 text-muted-foreground">
            <Users className="h-3 w-3" />
            {peerCount}
          </span>
        )}
      </button>
    </div>
  );
}
