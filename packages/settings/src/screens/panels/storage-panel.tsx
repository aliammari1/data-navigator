"use client";

import { Button } from "@dn/ui";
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
import { QuotaBar } from "../../components/ExtraSettingsControls.js";
import { Section, SettingRow } from "../../components/SettingsControls.js";
import { formatBytes } from "../../format.js";
import { useSettingsHost } from "../../host.js";
import type { StorageCacheNamespaceId, StorageStats } from "../../storage-stats.js";

export function StoragePanel() {
  const { storage } = useSettingsHost();
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [clearing, setClearing] = useState<StorageCacheNamespaceId | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      // ensurePersistentStorage is idempotent — also pins the origin so the OS
      // won't silently evict our IndexedDB/OPFS caches under pressure.
      await storage.ensurePersistent();
      setStats(await storage.readStats());
    } catch {
      setStats(null);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [storage]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleClear = useCallback(
    async (id: StorageCacheNamespaceId, label: string) => {
      setClearing(id);
      try {
        await storage.clearCache(id);
        toast.success(`${label} cache cleared`);
        setStats(await storage.readStats());
      } catch {
        toast.error(`Could not clear ${label.toLowerCase()} cache`);
      } finally {
        setClearing(null);
      }
    },
    [storage],
  );

  const handleExport = useCallback(async () => {
    setBusy(true);
    try {
      await storage.downloadBackup();
      toast.success("Settings backup downloaded");
    } catch {
      toast.error("Could not create backup");
    } finally {
      setBusy(false);
    }
  }, [storage]);

  const handleImport = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const result = await storage.restoreBackup(file);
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
    },
    [storage],
  );

  const overall = stats?.overall;

  return (
    <>
      <Section title="Stockage de l'appareil" icon={HardDrive}>
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Espace utilisé</span>
            <span className="text-foreground tabular-nums">
              {loading
                ? "…"
                : !overall
                  ? "Indisponible"
                  : `${formatBytes(overall.usedMB * 1024 * 1024)} / ${formatBytes(
                      overall.quotaMB * 1024 * 1024,
                    )}`}
            </span>
          </div>
          <QuotaBar pct={overall?.pct ?? 0} ariaLabel="Espace de stockage utilisé" />
          {loadError && (
            <p role="alert" className="text-xs text-destructive">
              Impossible de charger l'état du stockage. Actualisez pour réessayer.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck
                className={overall?.isPersistent ? "w-3.5 h-3.5 text-emerald-400" : "w-3.5 h-3.5"}
              />
              {loadError
                ? "État de protection indisponible"
                : overall?.isPersistent
                  ? "Vos données locales sont protégées contre le nettoyage automatique"
                  : overall?.supported === false
                    ? "Informations de stockage non supportées sur cet environnement"
                    : "Votre appareil peut purger les caches en cas d'espace insuffisant"}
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
              Actualiser l'espace
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Modèles & Données en cache" icon={Database}>
        {loading ? (
          <p className="py-2 text-sm text-muted-foreground">Vérification des données en cache…</p>
        ) : loadError ? (
          <p className="py-2 text-sm text-muted-foreground">
            Impossible de vérifier les données en cache.
          </p>
        ) : stats && !stats.opfsAvailable ? (
          <p className="text-xs text-muted-foreground">
            Les données en cache ne sont pas disponibles dans cet environnement.
          </p>
        ) : stats?.caches.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Aucune donnée en cache à vider.</p>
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
                    aria-label={`Vider le cache ${c.label}`}
                  >
                    {clearing === c.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    Vider le cache
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Sauvegarde & Restauration" icon={Download}>
        <SettingRow
          label="Sauvegarde des paramètres"
          description="Téléchargez vos préférences dans un fichier JSON, ou restaurez-les depuis une sauvegarde."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void handleExport()}
            >
              <Download className="w-3.5 h-3.5" /> Télécharger la sauvegarde
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" /> Restaurer une sauvegarde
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
