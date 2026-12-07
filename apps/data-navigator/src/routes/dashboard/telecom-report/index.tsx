import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/telecom-report/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/telecom-report/overview", replace: true });
  },
});
