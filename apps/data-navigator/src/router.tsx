import { createRouter } from "@tanstack/react-router";
import { DashboardError } from "./routes/dashboard/-components/dashboard-error";
import { DashboardLoading } from "./routes/dashboard/-components/dashboard-loading";
import { routeTree } from "./routeTree.gen";

/**
 * Routes are files under `src/routes`; `routeTree.gen.ts` is generated from them by the TanStack
 * Router Vite plugin. A route without its own error or pending component falls back to the dashboard
 * versions, which render inside the parent layout so the shell stays mounted.
 */
export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  defaultErrorComponent: DashboardError,
  defaultPendingComponent: DashboardLoading,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
