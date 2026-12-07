"use client";

import { Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type DockAnimatedIcon as AnimatedIcon,
  type HostedDesktopApp as DesktopApp,
  type DockIconHandle as IconHandle,
  useDesktopChrome,
} from "../chrome-host.js";

/**
 * macOS Launchpad — a full-screen frosted-glass grid of every app with a search
 * field. Click an app to open it (single-instance apps focus). Escape / click
 * the backdrop to close. Glass + accent are palette-driven (`--glass-*`).
 */
export function Launcher() {
  const {
    desktop: { useDesktopActions, useLauncherOpen },
    launcherApps: LAUNCHER_APPS,
    useOnline,
  } = useDesktopChrome();
  const open = useLauncherOpen();
  const { setLauncherOpen, openApp } = useDesktopActions();
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const online = useOnline();

  useEffect(() => {
    if (!open) {
      return;
    }
    setQ("");
    const t = setTimeout(() => inputRef.current?.focus(), 80);
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLauncherOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onEscape);
    };
  }, [open, setLauncherOpen]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return LAUNCHER_APPS.filter((a) => online || a.id !== "collaboration");
    return LAUNCHER_APPS.filter(
      (a) =>
        (online || a.id !== "collaboration") &&
        (a.title.toLowerCase().includes(term) ||
          a.blurb.toLowerCase().includes(term) ||
          a.id.includes(term)),
    );
  }, [q, online]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[var(--z-palette)] flex flex-col items-center overflow-y-auto px-4 py-[min(8vh,4rem)] sm:px-6"
          style={{
            background: "var(--glass-bg)",
            backdropFilter: "blur(40px) saturate(1.5)",
            WebkitBackdropFilter: "blur(40px) saturate(1.5)",
          }}
          onClick={() => setLauncherOpen(false)}
        >
          <motion.div
            initial={{ y: 18, scale: 0.98, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 10, opacity: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
            className="flex w-full max-w-5xl flex-col gap-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-2xl font-semibold tracking-tight sm:text-3xl"
                  style={{ color: "var(--glass-text)" }}
                >
                  Applications
                </h2>
                <p className="mt-1 text-sm" style={{ color: "var(--glass-text-dim)" }}>
                  Choisissez une application ou recherchez-la par nom.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLauncherOpen(false)}
                aria-label="Fermer les applications"
                className="grid size-9 shrink-0 place-items-center rounded-full border transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ borderColor: "var(--glass-border)", color: "var(--glass-text)" }}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="relative w-full max-w-lg">
              <Search
                className="absolute left-4 top-1/2 size-4 -translate-y-1/2"
                style={{ color: "var(--glass-text-dim)" }}
              />
              <input
                ref={inputRef}
                type="search"
                aria-label="Rechercher une application"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) openApp(results[0].id);
                }}
                placeholder="Rechercher une application"
                className="w-full rounded-xl border py-3 pl-11 pr-4 text-sm outline-none focus-visible:ring-2"
                style={{
                  background: "var(--glass-bg-strong)",
                  borderColor: "var(--glass-border)",
                  color: "var(--glass-text)",
                  backdropFilter: "blur(12px)",
                }}
              />
            </div>

            {/* App grid */}
            <div className="grid w-full max-h-[62vh] grid-cols-3 gap-x-3 gap-y-6 overflow-y-auto pb-8 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-6 lg:grid-cols-7">
              {results.map((app, i) => {
                const Icon = app.icon;
                return (
                  <motion.button
                    key={app.id}
                    type="button"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: Math.min(i * 0.012, 0.25) }}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => openApp(app.id)}
                    className="flex min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <span
                      className="grid size-16 place-items-center rounded-[22px] border shadow-lg"
                      style={{
                        background: `linear-gradient(155deg, hsl(${app.hue} 78% 72%), hsl(${app.hue} 60% 54%))`,
                        borderColor: "rgba(255,255,255,0.35)",
                      }}
                    >
                      <Icon className="size-8 text-white drop-shadow" />
                    </span>
                    <span
                      className="line-clamp-2 text-center text-xs font-medium leading-tight drop-shadow"
                      style={{ color: "var(--glass-text)" }}
                    >
                      {app.title}
                    </span>
                  </motion.button>
                );
              })}
              {results.length === 0 && (
                <p
                  className="col-span-full py-12 text-center text-sm"
                  style={{ color: "var(--glass-text-dim)" }}
                >
                  Aucune application trouvée. Essayez un autre nom.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
