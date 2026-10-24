import type { LucideIcon } from "lucide-react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/shared/utils";

export function ScreenLoading({ label, className }: { label: string; className?: string }) {
  return (
    <div
      className={cn("flex flex-col items-center justify-center gap-3 px-6 py-16", className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="relative size-10" aria-hidden>
        <div className="absolute inset-0 rounded-full border-2 border-muted/80" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
      <p className="max-w-xs text-center text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function ScreenEmptyMessage({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Empty
      className={cn(
        "min-h-48 rounded-2xl border border-dashed border-border/70 bg-muted/10 p-8",
        className,
      )}
    >
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon className="size-5 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description ? <EmptyDescription>{description}</EmptyDescription> : null}
      </EmptyHeader>
      {children ? <EmptyContent>{children}</EmptyContent> : null}
    </Empty>
  );
}
