import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardClientShell } from "@/features/dashboard-shell/components/dashboard-client-shell";
import {
  readSessionTokenFromCookieStore,
  resolveDashboardSession,
} from "@/platform/auth/resolve-dashboard-session";
import { getHostSecret, verifySessionToken } from "@/platform/lan/lan-common";
import { isInstallOwnerSession } from "@/server/install-owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function DashboardRootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const guestToken = cookieStore.get("dn_guest_session")?.value;
  if (guestToken) {
    const guest = await verifySessionToken(guestToken, getHostSecret());
    if (guest) {
      return (
        <DashboardClientShell
          user={{
            id: guest.sub,
            name: guest.name,
            role: guest.role,
            isGuest: true,
            permissions: guest.permissions,
          }}
        >
          {children}
        </DashboardClientShell>
      );
    }
  }

  const token = readSessionTokenFromCookieStore((name) => cookieStore.get(name));
  const session = resolveDashboardSession(token);

  if (!session) redirect("/login?reason=expired");
  if (!isInstallOwnerSession(session)) redirect("/login?reason=unauthorized");

  return <DashboardClientShell user={session.user}>{children}</DashboardClientShell>;
}
