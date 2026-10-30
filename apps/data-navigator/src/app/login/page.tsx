import type { Metadata } from "next";
import { Suspense } from "react";
import { OsLogin } from "@/components/auth/os-login";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre espace de travail local Data Navigator.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <OsLogin />
    </Suspense>
  );
}
