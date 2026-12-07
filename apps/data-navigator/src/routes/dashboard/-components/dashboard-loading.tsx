import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-level Suspense fallback for dashboard pages.
 * Uses a 150ms delayed reveal (`dn-delayed-reveal`) so fast local desktop routes
 * never flash a skeleton, and a calm low-contrast sheen when loading takes longer.
 */
export function DashboardLoading() {
  return (
    <div
      className="dn-delayed-reveal space-y-6"
      role="status"
      aria-busy="true"
      aria-label="Chargement"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2.5">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Skeleton className="h-64 rounded-xl lg:col-span-2" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
