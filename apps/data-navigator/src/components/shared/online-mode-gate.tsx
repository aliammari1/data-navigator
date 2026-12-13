import { Loader2, Wifi, WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { setRuntimeMode, useRuntimeMode } from "@/adapters/runtime-mode";
import { Button } from "@/components/ui/button";
import { cn } from "@/shared/utils";

export interface OnlineModeGateProps {
  /** Content rendered ONLY when runtime mode is Online (never mounted while Offline). */
  children: ReactNode;
  /** Short title shown in the Offline gate. */
  title?: string;
  /** Explanation shown in the Offline gate. */
  description?: string;
  /** Compact variant for popovers and inline bars. */
  compact?: boolean;
  /** Optional inline variant for single-button rows (e.g., Pyodide or embeddings). */
  inline?: boolean;
  className?: string;
}

/**
 * Defense-in-depth UI gate for Online-only actions (model downloads, Pyodide download).
 *
 * Conditionally unmounts `children` while in Offline mode so download controls do not
 * exist in the DOM until the user explicitly switches to Online mode (backed by Rust's
 * authoritative `state.ensure_online()` check).
 */
export function OnlineModeGate({
  children,
  title = "Téléchargement indisponible en mode Hors-ligne",
  description = "Passez en mode En ligne pour télécharger. Une fois installé, tout fonctionne 100 % hors-ligne.",
  compact = false,
  inline = false,
  className,
}: OnlineModeGateProps) {
  const mode = useRuntimeMode((s) => s.mode);
  const [switching, setSwitching] = useState(false);

  if (mode === "online") {
    return <>{children}</>;
  }

  const handleSwitch = async (): Promise<void> => {
    setSwitching(true);
    try {
      await setRuntimeMode("online");
      toast.success("Mode En ligne activé", {
        id: "runtime-mode-online",
        description: "Les téléchargements sont maintenant disponibles.",
      });
    } catch (err) {
      toast.error("Impossible de passer en mode En ligne", {
        id: "runtime-mode-online-err",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSwitching(false);
    }
  };

  if (inline) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={switching}
        onClick={() => void handleSwitch()}
        className={cn("h-7 gap-1.5 px-2.5 text-[11px]", className)}
      >
        {switching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wifi className="h-3 w-3" />}
        Passer En ligne pour télécharger
      </Button>
    );
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-muted/40 text-center",
        compact ? "p-3.5 space-y-2.5" : "p-6 space-y-3",
        className,
      )}
    >
      <div
        className={cn(
          "mx-auto flex items-center justify-center rounded-full bg-muted text-muted-foreground",
          compact ? "h-8 w-8" : "h-10 w-10",
        )}
      >
        <WifiOff className={compact ? "h-4 w-4" : "h-5 w-5"} />
      </div>
      <div className="space-y-1">
        <p className={cn("font-medium text-foreground", compact ? "text-xs" : "text-sm")}>
          {title}
        </p>
        <p
          className={cn(
            "mx-auto leading-relaxed text-muted-foreground",
            compact ? "text-[11px] max-w-xs" : "text-xs max-w-md",
          )}
        >
          {description}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        className="h-8 gap-1.5 text-xs"
        disabled={switching}
        onClick={() => void handleSwitch()}
      >
        {switching ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Wifi className="h-3.5 w-3.5" />
        )}
        Passer en mode En ligne
      </Button>
    </div>
  );
}
