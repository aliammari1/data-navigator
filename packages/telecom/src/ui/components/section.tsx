"use client";

import { cn } from "@dn/ui/utils";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

/** Card with an icon header used by every configuration panel. */
export function Section({
  title,
  description,
  icon,
  children,
  badge,
  action,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string;
  description?: React.ReactNode;
  icon: React.ReactNode;
  children: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: collapsible sections toggled by button inside heading */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: intentional — section header acts as toggle */}
      <div
        className={cn(
          "flex items-center justify-between gap-4 border-b border-border/70 bg-muted/20 px-5 py-4",
          collapsible && "cursor-pointer select-none transition-colors hover:bg-muted/40",
        )}
        onClick={() => collapsible && setOpen((v) => !v)}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="flex size-9 flex-none items-center justify-center rounded-xl bg-background/80 text-muted-foreground ring-1 ring-border/60"
            aria-hidden
          >
            {icon}
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-sm font-semibold tracking-tight text-foreground">
                {title}
              </h3>
              {badge && (
                <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {badge}
                </span>
              )}
            </div>
            {description && (
              <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
            )}
          </div>
        </div>
        <div className="flex flex-none items-center gap-2">
          {action}
          {collapsible && (
            <ChevronDown
              className={cn(
                "w-4 h-4 text-muted-foreground transition-transform duration-200",
                !open && "-rotate-90",
              )}
            />
          )}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {(!collapsible || open) && (
          <motion.div
            initial={collapsible ? { height: 0, opacity: 0 } : false}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            <div className="p-5 pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
