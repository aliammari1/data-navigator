"use client";

import { Bell, Check, Monitor, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/shallow";
import { Button } from "@/components/ui/button";
import { useSettingsStore } from "@/core/stores/settings-store";
import {
  ACOUSTIC_THEMES,
  type AcousticThemeId,
  type CollabSoundKind,
  getAcousticTheme,
  isCollabSoundEnabled,
  playCollabSound,
  previewAcousticTheme,
  setAcousticTheme,
  setCollabSoundEnabled,
  subscribeAcousticTheme,
  subscribeCollabSound,
} from "@/features/collaboration/lib/collab-audio";
import {
  type NotificationPermissionState,
  notificationPermission,
  requestNotificationPermission,
} from "@/platform/notifications/permission";
import { useRuntimeMode } from "@/platform/runtime-mode";
import { notify } from "../../lib/notifications";
import { Section, SettingRow, Toggle } from "../controls";

function AcousticSoundSection() {
  const [enabled, setEnabled] = useState(true);
  const [theme, setTheme] = useState<AcousticThemeId>("bubble");

  useEffect(() => {
    setEnabled(isCollabSoundEnabled());
    setTheme(getAcousticTheme());
    const unsubEnabled = subscribeCollabSound(() => setEnabled(isCollabSoundEnabled()));
    const unsubTheme = subscribeAcousticTheme(() => setTheme(getAcousticTheme()));
    return () => {
      unsubEnabled();
      unsubTheme();
    };
  }, []);

  return (
    <Section title="Effets Sonores & Retours Acoustiques" icon={Volume2}>
      <Toggle
        checked={enabled}
        onChange={(v) => {
          setCollabSoundEnabled(v);
          if (v) playCollabSound("unmute");
        }}
        label="Sons d'interface et collaboration"
        description="Micro-retours sonores pour les messages, réactions, arrivées LAN et alertes"
      />

      <SettingRow
        label="Thème sonore actif"
        description="Personnalisez la signature acoustique générée par synthèse Web Audio"
      >
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full mt-2"
          data-testid="acoustic-themes-grid"
        >
          {ACOUSTIC_THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <div
                key={t.id}
                data-testid={`acoustic-theme-card-${t.id}`}
                onClick={() => {
                  setAcousticTheme(t.id);
                  previewAcousticTheme(t.id);
                }}
                className={`relative flex flex-col justify-between p-3 rounded-lg border text-left cursor-pointer transition-all ${
                  active
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border/60 hover:border-border hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium text-xs text-foreground">
                    {active && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    <span>{t.name}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    data-testid={`preview-sound-${t.id}`}
                    aria-label={`Écouter ${t.name}`}
                    className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      previewAcousticTheme(t.id);
                    }}
                  >
                    <Play className="w-3 h-3 mr-1 fill-current" />
                    Tester
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                  {t.description}
                </p>
              </div>
            );
          })}
        </div>
      </SettingRow>

      <SettingRow
        label="Échantillons sonores"
        description="Testez chaque type de notification sonore avec le profil sélectionné"
      >
        <div className="flex flex-wrap gap-2">
          {(["pop", "send", "reaction", "join"] as const).map((kind) => {
            const labels: Record<string, string> = {
              pop: "Bulle (Pop)",
              send: "Envoi",
              reaction: "Réaction",
              join: "Arrivée LAN",
            };
            return (
              <Button
                key={kind}
                type="button"
                size="sm"
                variant="outline"
                disabled={!enabled}
                data-testid={`preview-kind-${kind}`}
                onClick={() => playCollabSound(kind)}
                className="text-xs h-7"
              >
                <Volume2 className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                {labels[kind]}
              </Button>
            );
          })}
        </div>
      </SettingRow>
    </Section>
  );
}

function DesktopNotificationsSection() {
  const [permission, setPermission] = useState<NotificationPermissionState>("default");
  const permissionLabel =
    permission === "granted"
      ? "On"
      : permission === "denied"
        ? "Blocked in system settings"
        : permission === "unsupported"
          ? "Unavailable on this device"
          : "Not enabled";

  useEffect(() => {
    setPermission(notificationPermission());
  }, []);

  return (
    <Section title="Desktop Notifications" icon={Monitor}>
      <SettingRow
        label="Desktop alerts"
        description={`Status: ${permissionLabel}. Alerts from Channel Monitor and Telecom Report can appear while this window is in the background.`}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={
            permission === "granted" || permission === "denied" || permission === "unsupported"
          }
          onClick={async () => setPermission(await requestNotificationPermission())}
        >
          {permission === "granted"
            ? "Enabled"
            : permission === "denied"
              ? "Blocked"
              : permission === "unsupported"
                ? "Unavailable"
                : "Enable alerts"}
        </Button>
      </SettingRow>
    </Section>
  );
}

export function NotificationsPanel() {
  const online = useRuntimeMode((s) => s.mode === "online");
  const { uploads, queries, errors, collaboration, digest } = useSettingsStore(
    useShallow((s) => ({
      uploads: s.notifications.uploads,
      queries: s.notifications.queries,
      errors: s.notifications.errors,
      collaboration: s.notifications.collaboration,
      digest: s.notifications.digest,
    })),
  );
  const setNotifications = useSettingsStore((s) => s.setNotifications);

  return (
    <>
      <DesktopNotificationsSection />
      <Section title="Notification Preferences" icon={Bell}>
        <Toggle
          checked={uploads}
          onChange={(v) => setNotifications({ uploads: v })}
          label="File uploads"
          description="Notify when a file finishes uploading or fails"
        />
        <Toggle
          checked={queries}
          onChange={(v) => setNotifications({ queries: v })}
          label="Long-running queries"
          description="Alert when a query takes more than 5 seconds"
        />
        <Toggle
          checked={errors}
          onChange={(v) => setNotifications({ errors: v })}
          label="Errors & warnings"
          description="DuckDB errors, parse failures, data quality issues"
        />
        {online && (
          <Toggle
            checked={collaboration}
            onChange={(v) => setNotifications({ collaboration: v })}
            label="Collaboration"
            description="Comments, mentions, and team activity (LAN-only)"
          />
        )}
        <Toggle
          checked={digest}
          onChange={(v) => setNotifications({ digest: v })}
          label="Daily digest"
          description="Summary of activity (stored locally, fully offline)"
        />
      </Section>

      <AcousticSoundSection />

      <Section title="Try a notification" icon={Bell}>
        <SettingRow
          label="Send a sample alert"
          description="Samples use your preferences above. Turn on a category to preview its alert."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const shown = notify("uploads", "Upload complete", {
                  kind: "success",
                  description: "sample.csv · 12,304 rows",
                });
                if (!shown)
                  toast.info("Upload notifications are off", {
                    description: "Enable 'File uploads' above to see them.",
                  });
              }}
            >
              Preview file upload
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                const shown = notify("queries", "Query finished", {
                  description: "SELECT … took 6.2s",
                });
                if (!shown)
                  toast.info("Query notifications are off", {
                    description: "Enable 'Long-running queries' above.",
                  });
              }}
            >
              Preview long query
            </Button>
          </div>
        </SettingRow>
      </Section>
    </>
  );
}
