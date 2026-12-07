import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { OsLogin } from "@/components/auth/os-login";
import { GlobalError } from "./-components/global-error";

const loginSearchSchema = z.object({
  reason: z.enum(["expired", "locked"]).optional().catch(undefined),
  redirect: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  component: LoginPage,
  errorComponent: GlobalError,
});

function LoginPage() {
  const { reason, redirect } = Route.useSearch();
  return <OsLogin reason={reason} redirect={redirect} />;
}
