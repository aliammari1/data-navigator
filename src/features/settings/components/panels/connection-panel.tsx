"use client";

import { Wifi, WifiOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { disconnectLAN } from "@/platform/lan/lan-collab";
import { type RuntimeMode, setRuntimeMode, useRuntimeMode } from "@/platform/runtime-mode";
import { Section } from "../controls";

export function ConnectionPanel() {
  const mode = useRuntimeMode((s) => s.mode);
  const [busy, setBusy] = useState(false);

  const changeMode = async (next: RuntimeMode) => {
    if (next === mode || busy) return;
    setBusy(true);
    try {
      if (next === "offline") await disconnectLAN();
      const selected = await setRuntimeMode(next);
      toast.success(selected === "offline" ? "Offline mode is active" : "Online mode is active");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change connection mode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Connection mode" icon={Wifi}>
      <p className="mb-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Choose whether this workspace can connect to other devices. It starts offline each time you
        open the app.
      </p>
      <div role="group" aria-label="Connection mode" className="grid gap-3 sm:grid-cols-2">
        {[
          {
            id: "offline" as const,
            icon: WifiOff,
            title: "Offline",
            description: "Work on this device only. Any active collaboration session will end.",
          },
          {
            id: "online" as const,
            icon: Wifi,
            title: "Online",
            description: "Make collaboration available and check for updates when you choose.",
          },
        ].map((option) => {
          const Icon = option.icon;
          const selected = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              disabled={busy}
              onClick={() => void changeMode(option.id)}
              className={`min-h-32 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-accent"}`}
            >
              <Icon
                className={`mb-3 size-5 ${selected ? "text-primary" : "text-muted-foreground"}`}
              />
              <span className="block text-sm font-semibold text-foreground">{option.title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
      {mode === "online" && (
        <p className="mt-4 text-xs text-muted-foreground">
          Other devices can join only while you host a session. Guests need your invite link and
          access code, and you approve each request.
        </p>
      )}
    </Section>
  );
}
