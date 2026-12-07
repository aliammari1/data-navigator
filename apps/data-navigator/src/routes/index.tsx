import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Database, FileSpreadsheet, Lock, ShieldCheck, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { isTauriRuntime } from "@/adapters/desktop/tauri-bridge";
import { Button } from "@/components/ui/button";
import { GlobalError } from "./-components/global-error";

export const Route = createFileRoute("/")({
  component: HomePage,
  errorComponent: GlobalError,
});

const CAPABILITIES = [
  {
    icon: Database,
    title: "Moteur analytique DuckDB 2.0",
    body: "Importez vos fichiers CSV et Parquet localement. Cache ZSTD chiffré AES-256 par trousseau système, requêtes SQL validées par AST (sqlparser) et snapshots versionnés.",
  },
  {
    icon: ShieldCheck,
    title: "Souveraineté stricte, zéro télémétrie",
    body: "Application bureau Tauri v2 en Rust sans serveur HTTP en mode hors ligne. Authentification locale scrypt, verrouillage de session et isolation matérielle des données.",
  },
  {
    icon: Terminal,
    title: "Moudir — Analyste IA & Sandbox locale",
    body: "Inférence GGUF locale (llama-server + rig-core), recommandations matérielles (llmfit-core), dictée vocale Whisper hors ligne, recherche RAG Tantivy et exécution isolée Microsandbox.",
  },
  {
    icon: FileSpreadsheet,
    title: "Rapports exécutifs natifs en Rust",
    body: "Exportez vos tableaux et synthèses en Excel (.xlsx via rust_xlsxwriter), PDF éditorial (Typst) et collaborez sur réseau local via CRDT Yjs natif (yrs) avec découverte mDNS.",
  },
] as const;

const WORKFLOW = [
  {
    step: "1",
    title: "Importer un jeu de données",
    detail:
      "Sélection native ou glisser-déposer de fichiers CSV, TSV ou Parquet. Ingestion directe en Parquet chiffré.",
  },
  {
    step: "2",
    title: "Explorer et contrôler",
    detail:
      "Profilage des colonnes, histogrammes, suivi des revenus télécom, règles de canaux et spécification YAML locale.",
  },
  {
    step: "3",
    title: "Interroger avec Moudir",
    detail:
      "Questions en langage naturel, dictée vocale Whisper ou boucle analytique vérifiée par DuckDB sans appel cloud.",
  },
  {
    step: "4",
    title: "Diffuser le rapport",
    detail:
      "Génération locale PDF (Typst) ou Excel natif et partage optionnel sur réseau local chiffré par code d'appairage.",
  },
] as const;

function HomePage() {
  const navigate = useNavigate();
  const [checkingDesktop, setCheckingDesktop] = useState(false);

  // Inside the Tauri desktop app, open straight into the workspace or sign-in screen.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    setCheckingDesktop(true);
    let active = true;
    const auth = (
      window as Window & {
        electronAuth?: { hasOwner: () => Promise<boolean>; isLocked: () => Promise<boolean> };
      }
    ).electronAuth;

    if (!auth) {
      void navigate({ to: "/login", replace: true });
      return;
    }

    void Promise.all([auth.hasOwner(), auth.isLocked()])
      .then(([hasOwner, isLocked]) => {
        if (!active) return;
        if (!hasOwner) {
          void navigate({ to: "/signup", replace: true });
        } else if (isLocked) {
          void navigate({ to: "/login", replace: true });
        } else {
          void navigate({ to: "/dashboard", replace: true });
        }
      })
      .catch(() => {
        if (active) void navigate({ to: "/login", replace: true });
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  if (checkingDesktop) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Ouverture de Data Navigator…
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top navigation */}
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Lock className="size-4 text-primary" aria-hidden="true" />
            <span>Data Navigator</span>
          </Link>

          <nav
            aria-label="Navigation principale"
            className="hidden items-center gap-6 text-sm text-muted-foreground sm:flex"
          >
            <a href="#workflow" className="transition-colors hover:text-foreground">
              Parcours
            </a>
            <a href="#capabilities" className="transition-colors hover:text-foreground">
              Capacités
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Connexion</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/dashboard">Ouvrir l&apos;espace</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6">
        {/* Hero — restrained, calm, single clear focus */}
        <section className="py-16 sm:py-24">
          <div className="max-w-2xl space-y-5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-5xl sm:leading-[1.12]">
              Analyse de données locale, souveraine et vérifiable.
            </h1>
            <p className="text-base leading-relaxed text-muted-foreground">
              Data Navigator réunit DuckDB 2.0, un analyste IA embarqué et la génération native de
              rapports dans une application bureau Rust hors ligne par défaut.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button asChild size="default">
                <Link to="/dashboard">Ouvrir l&apos;espace de travail</Link>
              </Button>
              <Button asChild variant="outline" size="default">
                <Link to="/login">Se connecter</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Workflow */}
        <section id="workflow" className="border-t border-border/70 py-14">
          <h2 className="text-lg font-semibold text-foreground">
            De vos fichiers au rapport final
          </h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW.map((item) => (
              <li key={item.step} className="space-y-1.5 border-t border-border pt-4">
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  Étape {item.step}
                </span>
                <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="border-t border-border/70 py-14">
          <h2 className="text-lg font-semibold text-foreground">
            Architecture native Tauri v2 & Rust
          </h2>
          <div className="mt-6 grid gap-8 sm:grid-cols-2">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div key={cap.title} className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Icon className="size-4 text-primary" aria-hidden="true" />
                    <h3>{cap.title}</h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">{cap.body}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-border/70 py-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-muted-foreground">
          <span>Data Navigator — Exécution locale hors ligne par défaut</span>
          <span>Tauri v2 · DuckDB 2.0 · Rust</span>
        </div>
      </footer>
    </div>
  );
}
