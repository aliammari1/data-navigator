"use client";

import { Check, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDashboardAccess } from "@/platform/auth/dashboard-access";
import {
  getActiveLANSettings,
  getLANStatus,
  readLANSettings,
  subscribeLAN,
} from "@/platform/lan/lan-collab";
import { GUEST_PERMISSIONS, type GuestPermission } from "@/platform/lan/lan-common";

interface PendingGuest {
  id: string;
  name: string;
  role: "viewer" | "editor" | "reviewer";
  requestedAt: number;
}

const POLL_INTERVAL_MS = 3000;
const ROLES = ["viewer", "editor", "reviewer"] as const;
type Role = (typeof ROLES)[number];

const PERMISSION_LABELS: Record<GuestPermission, { label: string; description: string }> = {
  viewReports: {
    label: "Voir les rapports",
    description: "Lire les analyses et tableaux de bord partagés",
  },
  uploadData: {
    label: "Importer des données",
    description: "Téléverser des fichiers CSV/Excel dans la session",
  },
  exportData: {
    label: "Exporter les données",
    description: "Télécharger les analyses et résultats en CSV/PNG",
  },
  editComments: {
    label: "Modifier les commentaires",
    description: "Ajouter, répondre et résoudre les annotations",
  },
  useAI: {
    label: "Utiliser l'IA (Moudir / Formulateur)",
    description: "Poser des questions en langage naturel et générer des visualisations",
  },
  manageUsers: {
    label: "Gérer les utilisateurs",
    description: "Inviter, révoquer ou changer le rôle d'autres invités",
  },
  accessSettings: {
    label: "Accéder aux paramètres",
    description: "Modifier la configuration, le thème et les préférences",
  },
};

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<Role, GuestPermission[]> = {
  reviewer: ["viewReports", "editComments"],
  viewer: ["viewReports"],
  editor: ["viewReports", "uploadData", "exportData", "editComments"],
};

function elapsedLabel(ms: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

function canModerateJoinRequests(
  sessionRole: "host" | "editor" | "reviewer" | "viewer" | null,
  canManageUsers: boolean,
): boolean {
  if (sessionRole === "host" || canManageUsers) return true;
  const active = getActiveLANSettings();
  if (active?.peer.role === "host") return true;
  try {
    const saved = readLANSettings();
    return saved.peer.role === "host";
  } catch {
    return false;
  }
}

export function JoinRequestDialog() {
  const lanStatus = useSyncExternalStore(subscribeLAN, getLANStatus, () => "off" as const);
  const { sessionRole, permissions } = useDashboardAccess();
  const isHostOrAdmin = useMemo(
    () => canModerateJoinRequests(sessionRole, permissions.canManageUsers),
    [sessionRole, permissions.canManageUsers],
  );

  const [guests, setGuests] = useState<PendingGuest[]>([]);
  const [open, setOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [grants, setGrants] = useState<Record<string, GuestPermission[]>>({});
  const [selectedRoles, setSelectedRoles] = useState<Record<string, Role>>({});

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/guest/pending", { cache: "no-store" });
      if (!r.ok) {
        setError(`Status ${r.status}`);
        return;
      }
      const data = (await r.json()) as { guests?: PendingGuest[] };
      const list = data.guests ?? [];
      setGuests(list);
      setOpen(list.length > 0);
      setGrants((prev) => {
        const next: Record<string, GuestPermission[]> = { ...prev };
        for (const g of list) {
          if (!next[g.id]) next[g.id] = [...DEFAULT_PERMISSIONS_BY_ROLE[g.role]];
        }
        return next;
      });
      setSelectedRoles((prev) => {
        const next: Record<string, Role> = { ...prev };
        for (const g of list) {
          if (!next[g.id]) next[g.id] = g.role;
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  }, []);

  useEffect(() => {
    if (!isHostOrAdmin || lanStatus !== "connected") {
      setGuests([]);
      setOpen(false);
      return;
    }

    let timerId: number | null = null;

    const tick = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      void refresh();
    };

    tick();
    timerId = window.setInterval(tick, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (timerId !== null) window.clearInterval(timerId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isHostOrAdmin, lanStatus, refresh]);

  const approve = useCallback(
    async (id: string, role: Role) => {
      setPendingId(id);
      setError(null);
      try {
        const permissions = grants[id] ?? DEFAULT_PERMISSIONS_BY_ROLE[role];
        if (!permissions.includes("viewReports")) {
          setError("viewReports is required for any guest");
          return;
        }
        const r = await fetch("/api/guest/approve", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, role, permissions }),
        });
        if (!r.ok) {
          setError(`Approve failed: ${r.status}`);
          return;
        }
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Network error");
      } finally {
        setPendingId(null);
      }
    },
    [grants, refresh],
  );

  const deny = useCallback(
    async (id: string) => {
      setPendingId(id);
      setError(null);
      try {
        const r = await fetch("/api/guest/deny", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id }),
        });
        if (!r.ok) {
          setError(`Deny failed: ${r.status}`);
          return;
        }
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Network error");
      } finally {
        setPendingId(null);
      }
    },
    [refresh],
  );

  const pickRole = useCallback((guestId: string, role: Role) => {
    setSelectedRoles((prev) => ({ ...prev, [guestId]: role }));
    setGrants((prev) => ({ ...prev, [guestId]: [...DEFAULT_PERMISSIONS_BY_ROLE[role]] }));
  }, []);

  const toggleGrant = useCallback((guestId: string, permission: GuestPermission) => {
    setGrants((prev) => {
      const current = prev[guestId] ?? [];
      const next = current.includes(permission)
        ? current.filter((p) => p !== permission)
        : [...current, permission];
      return { ...prev, [guestId]: next };
    });
  }, []);

  const selectAll = useCallback((guestId: string) => {
    setGrants((prev) => ({ ...prev, [guestId]: [...GUEST_PERMISSIONS] }));
  }, []);

  const selectNone = useCallback((guestId: string) => {
    setGrants((prev) => ({ ...prev, [guestId]: [] }));
  }, []);

  if (!isHostOrAdmin) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Demandes d'accès invité</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {guests.length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-6">
              Aucune demande en attente.
            </div>
          ) : (
            guests.map((g) => {
              const busy = pendingId === g.id;
              const selectedRole = selectedRoles[g.id] ?? g.role;
              const granted = grants[g.id] ?? DEFAULT_PERMISSIONS_BY_ROLE[selectedRole];
              const canApprove = granted.includes("viewReports") && granted.length > 0;
              return (
                <div key={g.id} className="rounded-lg border border-border bg-card p-3 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-foreground">{g.name}</div>
                      <div className="text-xs text-muted-foreground">
                        en attente depuis {elapsedLabel(g.requestedAt)} · rôle demandé : {g.role}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label="Refuser la demande"
                      onClick={() => void deny(g.id)}
                    >
                      <X className="size-3" />
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Rôle de session
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ROLES.map((r) => (
                        <Button
                          key={r}
                          type="button"
                          size="sm"
                          variant={r === selectedRole ? "default" : "outline"}
                          disabled={busy}
                          onClick={() => pickRole(g.id, r)}
                        >
                          {r}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <fieldset className="border-t border-border pt-2 space-y-1.5">
                    <legend className="text-xs font-semibold text-muted-foreground px-1">
                      Permissions ({granted.length}/{GUEST_PERMISSIONS.length})
                    </legend>
                    <div className="flex items-center justify-end gap-1 text-xs">
                      <button
                        type="button"
                        className="text-primary hover:underline disabled:opacity-50"
                        onClick={() => selectAll(g.id)}
                        disabled={busy || granted.length === GUEST_PERMISSIONS.length}
                      >
                        Tout
                      </button>
                      <span className="text-muted-foreground/50">·</span>
                      <button
                        type="button"
                        className="text-primary hover:underline disabled:opacity-50"
                        onClick={() => selectNone(g.id)}
                        disabled={busy || granted.length === 0}
                      >
                        Aucun
                      </button>
                    </div>
                    <ul className="grid grid-cols-1 gap-1">
                      {GUEST_PERMISSIONS.map((permission) => {
                        const checked = granted.includes(permission);
                        const meta = PERMISSION_LABELS[permission];
                        return (
                          <li key={permission}>
                            <label
                              className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer hover:bg-accent/40 ${
                                busy ? "opacity-50" : ""
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5 size-3.5 accent-primary"
                                checked={checked}
                                disabled={busy}
                                onChange={() => toggleGrant(g.id, permission)}
                                aria-describedby={`perm-desc-${g.id}-${permission}`}
                              />
                              <span className="flex-1 min-w-0">
                                <span className="font-medium text-foreground block">
                                  {meta.label}
                                </span>
                                <span
                                  id={`perm-desc-${g.id}-${permission}`}
                                  className="text-muted-foreground block"
                                >
                                  {meta.description}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </fieldset>

                  <Button
                    type="button"
                    className="w-full"
                    disabled={busy || !canApprove}
                    aria-label={`Approve as ${selectedRole}`}
                    onClick={() => void approve(g.id, selectedRole)}
                  >
                    <Check className="size-4" />
                    Approuver en tant que {selectedRole}
                  </Button>
                  {!canApprove ? (
                    <p className="text-xs text-muted-foreground">
                      Accordez au moins &quot;Voir les rapports&quot; avant d'approuver.
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        {error ? <div className="text-xs text-rose-600 dark:text-rose-400">{error}</div> : null}
      </DialogContent>
    </Dialog>
  );
}
