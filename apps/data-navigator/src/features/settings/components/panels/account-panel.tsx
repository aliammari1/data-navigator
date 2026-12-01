"use client";

import { useForm } from "@tanstack/react-form";
import { KeyRound, Lock, LogIn, LogOut, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCollabHubStore } from "@/core/stores/collab-hub-store";
import { useSession } from "@/platform/auth/auth-client";
import {
  changePassword as changePasswordIpc,
  lockApp as lockAppIpc,
  logout as logoutIpc,
} from "@/platform/auth/auth-ipc-client";
import { Section, SettingRow } from "../controls";

function AccessSection() {
  const username = useCollabHubStore.use.username();
  const setUsername = useCollabHubStore.use.setUsername();
  const [nameDraft, setNameDraft] = useState(username);

  return (
    <Section title="Accès & Identité" icon={ShieldCheck}>
      <SettingRow
        label="Nom d'affichage"
        description="Visible par vos collaborateurs dans les commentaires, sessions et audits"
      >
        <input
          aria-label="Nom d'affichage"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={() => {
            const trimmed = nameDraft.trim();
            if (trimmed && trimmed !== username) setUsername(trimmed);
            else setNameDraft(username);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="w-48 max-w-[42vw] rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      </SettingRow>
      <SettingRow label="Rôle" description="Votre niveau d'accès sur cet appareil.">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
          <ShieldCheck className="size-3.5" />
          Administrateur
        </span>
      </SettingRow>
    </Section>
  );
}

// ─── Change-password form schema (TanStack Form consumes Zod via Standard Schema) ─

const ChangePasswordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password"),
    next: z.string().min(8, "At least 8 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, {
    path: ["confirm"],
    message: "Passwords don't match",
  });

function ChangePasswordForm() {
  const form = useForm({
    defaultValues: { current: "", next: "", confirm: "" },
    validators: { onChange: ChangePasswordSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await changePasswordIpc({
          currentPassword: value.current,
          newPassword: value.next,
        });
        toast.success("Password updated");
        formApi.reset();
      } catch (err) {
        toast.error("Could not change password", {
          description: err instanceof Error ? err.message : undefined,
        });
      }
    },
  });

  return (
    <form
      className="max-w-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="current">
        {(field) => (
          <div className="space-y-1">
            <Label htmlFor={field.name}>Current password</Label>
            <Input
              id={field.name}
              name={field.name}
              type="password"
              autoComplete="current-password"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
            />
            <FieldError messages={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="next">
        {(field) => (
          <div className="space-y-1">
            <Label htmlFor={field.name}>Nouveau mot de passe</Label>
            <Input
              id={field.name}
              name={field.name}
              type="password"
              autoComplete="new-password"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
            />
            <FieldError messages={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Field name="confirm">
        {(field) => (
          <div className="space-y-1">
            <Label htmlFor={field.name}>Confirmer le nouveau mot de passe</Label>
            <Input
              id={field.name}
              name={field.name}
              type="password"
              autoComplete="new-password"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
            />
            <FieldError messages={field.state.meta.errors} />
          </div>
        )}
      </form.Field>

      <form.Subscribe selector={(s) => [s.canSubmit, s.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <Button type="submit" size="sm" disabled={!canSubmit || isSubmitting}>
            <KeyRound className="w-3.5 h-3.5" />
            {isSubmitting ? "Mise à jour…" : "Mettre à jour le mot de passe"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

/** TanStack Form errors are `string | { message }` issues; flatten to text. */
function FieldError({ messages }: { messages: unknown[] }) {
  if (!messages || messages.length === 0) return null;
  const text = messages
    .map((m) =>
      typeof m === "string"
        ? m
        : typeof m === "object" && m && "message" in m
          ? String((m as { message: unknown }).message)
          : "",
    )
    .filter(Boolean)
    .join(", ");
  if (!text) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {text}
    </p>
  );
}

export function AccountPanel() {
  const router = useRouter();
  const session = useSession();
  const [signingOut, setSigningOut] = useState(false);

  if (session.isPending) {
    return (
      <>
        <AccessSection />
        <Section title="Compte" icon={User}>
          <p className="text-sm text-muted-foreground">Chargement de la session…</p>
        </Section>
      </>
    );
  }

  if (!session.data) {
    return (
      <>
        <AccessSection />
        <Section title="Compte" icon={User}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-sm">
              <div className="text-sm font-medium text-foreground">Vous n'êtes pas connecté</div>
              <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Connectez-vous pour gérer votre compte et modifier votre mot de passe.
              </div>
            </div>
            <Button asChild size="sm">
              <Link href="/login?redirect=/dashboard/settings">
                <LogIn className="w-3.5 h-3.5" /> Se connecter
              </Link>
            </Button>
          </div>
        </Section>
      </>
    );
  }

  const user = session.data.user;

  return (
    <>
      <AccessSection />
      <Section title="Compte" icon={User}>
        <SettingRow label="Connecté en tant que">
          <span className="text-sm text-foreground font-mono">{user.email}</span>
        </SettingRow>
        {user.name && (
          <SettingRow label="Nom">
            <span className="text-sm text-foreground">{user.name}</span>
          </SettingRow>
        )}
        <SettingRow
          label="Session"
          description="Déconnectez-vous pour clore votre session sur cet appareil."
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={signingOut}
            data-testid="account-signout-btn"
            onClick={async () => {
              setSigningOut(true);
              try {
                await logoutIpc();
                toast.success("Session clôturée");
                router.replace("/login");
                router.refresh();
              } catch {
                toast.error("Impossible de se déconnecter");
                setSigningOut(false);
              }
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            {signingOut ? "Déconnexion…" : "Se déconnecter"}
          </Button>
        </SettingRow>
        <SettingRow
          label="Verrouiller l'espace"
          description="Exige votre mot de passe pour rouvrir l'application. Votre session reste active jusqu'à minuit."
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await lockAppIpc();
                router.replace("/login?reason=locked");
              } catch {
                toast.error("Impossible de verrouiller l'espace");
              }
            }}
          >
            <Lock className="w-3.5 h-3.5" />
            Verrouiller l'espace
          </Button>
        </SettingRow>
      </Section>

      <Section title="Changer le mot de passe" icon={KeyRound}>
        <ChangePasswordForm />
      </Section>
    </>
  );
}
