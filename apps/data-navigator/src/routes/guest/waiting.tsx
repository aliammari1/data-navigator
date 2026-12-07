import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { readLANSettings, saveLANSettings } from "@/adapters/lan/lan-collab";
import { setRuntimeMode } from "@/adapters/runtime-mode";
import { GlobalError } from "../-components/global-error";

const guestWaitingSearchSchema = z.object({
  id: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/guest/waiting")({
  validateSearch: guestWaitingSearchSchema,
  component: GuestWaitingPage,
  errorComponent: GlobalError,
});

type Status = "loading" | "pending" | "approved" | "denied" | "expired" | "missing";
type StatusPayload = {
  status: string;
  name?: string;
  approvedRole?: string;
  pendingId?: string;
};

const POLL_INTERVAL_MS = 2000;

function GuestWaitingPage() {
  const id = Route.useSearch().id ?? null;
  const [status, setStatus] = useState<Status>("loading");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stoppedRef = useRef(false);
  const activatedRef = useRef(false);
  const activate = useCallback(async (pendingId: string) => {
    if (activatedRef.current) return;
    activatedRef.current = true;
    try {
      const r = await fetch("/api/guest/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pendingId }),
      });
      if (r.ok) {
        setError(null);
        // Persist LAN settings and establish the WebSocket connection so the
        // guest lands on the dashboard already synchronized with the host.
        const acceptData = (await r.json().catch(() => ({}))) as {
          room?: string;
          url?: string;
          pairingCode?: string;
          sessionToken?: string;
          name?: string;
          role?: string;
        };
        const current = readLANSettings();
        const updated = {
          ...current,
          room: acceptData.room ?? current.room,
          url: acceptData.url ?? current.url,
          // The approved session credential takes the credential slot; no host code is handed out.
          pairingCode: acceptData.sessionToken ?? current.pairingCode,
          peer: {
            ...current.peer,
            name: acceptData.name ?? current.peer.name,
            role: (acceptData.role ?? current.peer.role) as
              | "viewer"
              | "editor"
              | "reviewer"
              | "host",
          },
        };
        saveLANSettings(updated);
        await setRuntimeMode("online");
        // Redirect first. The dashboard's LAN access gate reconnects from these
        // persisted approved settings, keeping a single long-lived provider.
        window.location.replace("/dashboard/collaborative");
      } else {
        activatedRef.current = false;
        setError(`Connexion impossible (${r.status}). Réessayez.`);
      }
    } catch (err) {
      activatedRef.current = false;
      setError(err instanceof Error ? err.message : "Erreur réseau. Réessayez.");
    }
  }, []);

  useEffect(() => {
    if (!id) {
      setStatus("missing");
      return;
    }
    let cancelled = false;
    const tick = async () => {
      if (cancelled || stoppedRef.current) return;
      try {
        const r = await fetch(`/api/guest/status?id=${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (!r.ok && r.status !== 410) {
          setError(`Status ${r.status}`);
          return;
        }
        const data = (await r.json()) as StatusPayload;
        if (cancelled) return;
        if (data.status === "approved") {
          stoppedRef.current = true;
          setName(data.name ?? null);
          setStatus("approved");
          void activate(id);
          return;
        }
        if (data.status === "denied") {
          stoppedRef.current = true;
          setStatus("denied");
          return;
        }
        if (data.status === "expired" || r.status === 410) {
          stoppedRef.current = true;
          setStatus("expired");
          return;
        }
        if (data.status === "pending") {
          setName(data.name ?? null);
          setStatus("pending");
          return;
        }
        setStatus("pending");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Network error");
      }
    };
    void tick();
    const id2 = window.setInterval(() => void tick(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id2);
    };
  }, [id, activate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-lg sm:p-8">
        <h1 className="mb-2 text-lg font-bold text-foreground">
          {status === "approved"
            ? error
              ? "Connexion impossible"
              : "Connexion à la session…"
            : null}
          {status === "pending" ? "En attente de l'hôte" : null}
          {status === "denied" ? "Demande refusée" : null}
          {status === "expired" ? "Cette invitation a expiré" : null}
          {status === "missing" ? "Identifiant d'invitation manquant" : null}
          {status === "loading" ? "Connexion en cours…" : null}
        </h1>
        {status === "pending" ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {name ? <strong className="text-foreground">{name}</strong> : "L'invité"} a demandé à
            rejoindre la session de l'hôte. L'hôte recevra une notification et pourra approuver ou
            refuser. Cette page sera automatiquement redirigée dès acceptation.
          </p>
        ) : null}
        {status === "approved" && !error ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Demande approuvée. Redirection vers le tableau de bord…
          </p>
        ) : null}
        {status === "denied" ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            L'hôte a refusé votre demande. Demandez à l'hôte de vous envoyer une nouvelle
            invitation.
          </p>
        ) : null}
        {status === "expired" ? (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Demandez à l'hôte de vous envoyer un nouveau lien d'invitation.
          </p>
        ) : null}
        {error ? <p className="mt-3 text-xs text-destructive">{error}</p> : null}
        {status === "approved" && error && id ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              void activate(id);
            }}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Réessayer la connexion
          </button>
        ) : null}
      </div>
    </div>
  );
}
