"use client";

import {
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ensurePersistentStorage, type OPFS_NS } from "@/platform/storage";
import { formatBytes } from "../../lib/format";
import { downloadSettingsBackup, restoreSettingsFromFile } from "../../lib/settings-backup";
import { clearCacheNamespace, readStorageStats, type StorageStats } from "../../lib/storage-stats";
import { QuotaBar, Section, SettingRow } from "../controls";

export function StoragePanel() {
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [clearing, setClearing] = useState<keyof typeof OPFS_NS | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      // ensurePersistentStorage is idempotent — also pins the origin so the OS
      // won't silently evict our IndexedDB/OPFS caches under pressure.
      await ensurePersistentStorage();
      setStats(await readStorageStats());
    } catch {
      setStats(null);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleClear = useCallback(async (id: keyof typeof OPFS_NS, label: string) => {
    setClearing(id);
    try {
      await clearCacheNamespace(id);
      toast.success(`${label} cache cleared`);
      setStats(await readStorageStats());
    } catch {
      toast.error(`Could not clear ${label.toLowerCase()} cache`);
    } finally {
      setClearing(null);
    }
  }, []);

  const handleExport = useCallback(async () => {
    setBusy(true);
    try {
      await downloadSettingsBackup();
      toast.success("Settings backup downloaded");
    } catch {
      toast.error("Could not create backup");
    } finally {
      setBusy(false);
    }
  }, []);

  const handleImport = useCallback(async (file: File) => {
    setBusy(true);
    try {
      const result = await restoreSettingsFromFile(file);
      if (result.ok) {
        toast.success("Settings restored", {
          description: `${result.restoredKeys} settings restored.`,
        });
      } else {
        toast.error("Restore failed", { description: result.error });
      }
    } catch (error) {
      toast.error("Could not restore settings", {
        description:
          error instanceof Error ? error.message : "Check the backup file and try again.",
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const overall = stats?.overall;

  return (
    <>
      <Section title="Device Storage" icon={HardDrive}>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Used</span>
            <span className="text-foreground tabular-nums">
              {loading
                ? "…"
                : !overall
                  ? "Unavailable"
                  : `${formatBytes(overall.usedMB * 1024 * 1024)} / ${formatBytes(
                      overall.quotaMB * 1024 * 1024,
                    )}`}
            </span>
          </div>
          <QuotaBar pct={overall?.pct ?? 0} ariaLabel="Device storage used" />
          {loadError && (
            <p role="alert" className="text-xs text-destructive">
              Storage details could not be loaded. Select Refresh usage to try again.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck
                className={overall?.isPersistent ? "w-3.5 h-3.5 text-emerald-400" : "w-3.5 h-3.5"}
              />
              {loadError
                ? "Protection status is unavailable"
                : overall?.isPersistent
                  ? "Your data is protected from automatic cleanup"
                  : overall?.supported === false
                    ? "Storage details are unavailable here"
                    : "Your device may clear cached data when space is low"}
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Refresh usage
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Cached Models & Data" icon={Database}>
        {loading ? (
          <p className="py-2 text-sm text-muted-foreground">Checking cached data…</p>
        ) : loadError ? (
          <p className="py-2 text-sm text-muted-foreground">Cached data could not be checked.</p>
        ) : stats && !stats.opfsAvailable ? (
          <p className="text-xs text-muted-foreground">
            Cached data is unavailable in this environment.
          </p>
        ) : stats?.caches.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">There is no cached data to clear.</p>
        ) : (
          <div className="space-y-3">
            {(stats?.caches ?? []).map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-sm text-foreground">{c.label}</div>
                  <div className="text-xs leading-relaxed text-muted-foreground">
                    {c.description}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-none">
                  <span className="text-sm text-foreground tabular-nums w-16 text-right">
                    {loading ? "…" : formatBytes(c.bytes)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={c.bytes === 0 || clearing === c.id}
                    onClick={() => void handleClear(c.id, c.label)}
                    aria-label={`Clear ${c.label} cache`}
                  >
                    {clearing === c.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Clear cache
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Backup & Restore" icon={Download}>
        <SettingRow
          label="Settings backup"
          description="Download your preferences as a JSON file, or restore them from a previous backup."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleExport()}
            >
              <Download className="w-3.5 h-3.5" /> Download backup
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" /> Restore backup
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-hidden
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = ""; // allow re-selecting the same file
                if (file) void handleImport(file);
              }}
            />
          </div>
        </SettingRow>
      </Section>
    </>
  );
}
