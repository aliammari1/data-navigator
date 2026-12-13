import { type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Dashboard-segment error boundary. Rendered INSIDE the dashboard layout, so the
 * sidebar/topbar/AI panel stay mounted — a render error in one route no longer
 * blows away the whole shell (critic gap #3).
 */
export function DashboardError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className=" flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="grid size-12 place-items-center rounded-2xl border border-warning/30 bg-warning/10">
        <TriangleAlert className="size-5 text-warning" />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">
        Une erreur est survenue dans cette vue.
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Vos données locales sont intactes. Réessayez, ou revenez à l'accueil.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          onClick={() => {
            reset();
            void router.invalidate();
          }}
        >
          <RotateCcw className="size-4" /> Réessayer
        </Button>
        <Button asChild variant="outline">
          <Link to="/dashboard">Retour à l'accueil</Link>
        </Button>
      </div>
    </div>
  );
}
