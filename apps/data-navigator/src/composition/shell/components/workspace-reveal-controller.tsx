import {
  JOURNEY_CELEBRATE_MS,
  JOURNEY_EASE,
  JOURNEY_REVEAL_MS,
  JOURNEY_SETTLED_MS,
} from "@dn/desktop";
import { useNavigate } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useSettingsStore } from "@/core/stores/settings-store";
import { useShellStore } from "@/core/stores/shell-store";

/**
 * Drives the post-first-import shell reveal: success beat on upload, morph to
 * the standard import layout with chrome, brief hold, then navigate away.
 */
export function WorkspaceRevealController() {
  const navigate = useNavigate();
  const workspaceReveal = useShellStore((s) => s.workspaceReveal);
  const setWorkspaceRevealPhase = useShellStore((s) => s.setWorkspaceRevealPhase);
  const clearWorkspaceReveal = useShellStore((s) => s.clearWorkspaceReveal);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);

  useEffect(() => {
    if (!workspaceReveal || workspaceReveal.phase !== "celebrating") return;

    const delay = animationsEnabled ? JOURNEY_CELEBRATE_MS : 160;
    const timer = window.setTimeout(() => {
      setWorkspaceRevealPhase("revealing");
    }, delay);

    return () => window.clearTimeout(timer);
  }, [animationsEnabled, setWorkspaceRevealPhase, workspaceReveal]);

  useEffect(() => {
    if (!workspaceReveal || workspaceReveal.phase !== "revealing") return;

    const delay = animationsEnabled ? JOURNEY_REVEAL_MS : 0;
    const timer = window.setTimeout(() => {
      setWorkspaceRevealPhase("settled");
    }, delay);

    return () => window.clearTimeout(timer);
  }, [animationsEnabled, setWorkspaceRevealPhase, workspaceReveal]);

  useEffect(() => {
    if (!workspaceReveal || workspaceReveal.phase !== "settled") return;

    const delay = animationsEnabled ? JOURNEY_SETTLED_MS : 80;
    const timer = window.setTimeout(() => {
      void navigate({ href: workspaceReveal.destinationPath });
      clearWorkspaceReveal();
    }, delay);

    return () => window.clearTimeout(timer);
  }, [animationsEnabled, clearWorkspaceReveal, navigate, workspaceReveal]);

  const celebrating = workspaceReveal?.phase === "celebrating";

  return (
    <AnimatePresence>
      {celebrating ? (
        <motion.div
          key="workspace-reveal-celebration"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: animationsEnabled ? 0.35 : 0.1,
            ease: JOURNEY_EASE,
          }}
          className="pointer-events-none fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-background/80 backdrop-blur-md"
        >
          <motion.div
            initial={animationsEnabled ? { scale: 0.9, y: 16, opacity: 0 } : false}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={animationsEnabled ? { scale: 0.96, y: -8, opacity: 0 } : { opacity: 0 }}
            transition={{ duration: animationsEnabled ? 0.65 : 0.12, ease: JOURNEY_EASE }}
            className="mx-4 max-w-md rounded-2xl border border-border bg-card px-8 py-7 text-center shadow-[var(--shadow-2)]"
          >
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-7 w-7" aria-hidden />
            </div>
            <p className="text-lg font-semibold text-foreground">Import terminé</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Préparation de votre espace de travail…
            </p>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
