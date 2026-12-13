import { createRootRoute, Outlet } from "@tanstack/react-router";
import { ModelRequiredDialog } from "@/adapters/ai/models/ModelRequiredDialog";
import { QueryProvider } from "@/components/query-provider";
import { SWRegister } from "@/components/sw-register";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GlobalError } from "./-components/global-error";
import { NotFound } from "./-components/not-found";

export const Route = createRootRoute({
  component: RootComponent,
  errorComponent: GlobalError,
  notFoundComponent: NotFound,
});

function RootComponent() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </QueryProvider>
      <ModelRequiredDialog />
      <Toaster />
      <SWRegister />
    </ThemeProvider>
  );
}
