"use client";

import type { ComponentProps } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/shared/utils";

function ShimmerPanel({ className, children, ...rest }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-2xl border border-border/60 bg-card/80 p-4 shadow-2xs", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function OverviewScorecardShimmer() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement de la synthèse">
      <ShimmerPanel className="p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-3 w-full max-w-[180px]" />
            </div>
          ))}
        </div>
      </ShimmerPanel>

      <ShimmerPanel className="p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-4 w-56" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28 rounded-xl" />
            <Skeleton className="h-8 w-24 rounded-xl" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      </ShimmerPanel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <ShimmerPanel className="lg:col-span-7 p-4">
          <Skeleton className="mb-4 h-4 w-48" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </ShimmerPanel>
        <ShimmerPanel className="lg:col-span-5 p-4">
          <Skeleton className="mb-4 h-4 w-40" />
          <Skeleton className="mx-auto h-44 w-44 rounded-full" />
        </ShimmerPanel>
      </div>
    </div>
  );
}

export function OverviewFlowShimmer() {
  return (
    <ShimmerPanel
      className="flex h-[760px] w-full flex-col gap-4 p-4"
      aria-busy="true"
      aria-label="Chargement du graphe de flux"
    >
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 w-40 rounded-2xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
        <Skeleton className="h-9 w-28 rounded-xl" />
      </div>
      <div className="relative flex-1 rounded-xl border border-border/50 bg-background/50">
        <div className="absolute inset-0 grid place-items-center gap-3">
          <Skeleton className="h-4 w-36" />
          <div className="flex flex-wrap items-center justify-center gap-6 px-6">
            <Skeleton className="h-24 w-52 rounded-xl" />
            <Skeleton className="h-2 w-16 rounded-full" />
            <Skeleton className="h-20 w-48 rounded-xl" />
            <Skeleton className="h-2 w-12 rounded-full" />
            <Skeleton className="h-16 w-40 rounded-xl" />
          </div>
        </div>
      </div>
    </ShimmerPanel>
  );
}
