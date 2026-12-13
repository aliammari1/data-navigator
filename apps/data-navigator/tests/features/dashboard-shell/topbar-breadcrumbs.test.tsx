import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Topbar } from "@/composition/shell/topbar/topbar";

let mockPathname = "/dashboard/telecom-report/history";

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => mockPathname,
  useNavigate: () => vi.fn(),
}));

vi.mock("@/adapters/routing/host-navigation", () => ({
  HrefLink: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/adapters/runtime-mode", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/adapters/runtime-mode")>()),
  useCollaborationEnabled: () => false,
}));

vi.mock("@/adapters/auth/auth-ipc-client", () => ({
  logout: vi.fn(),
  lockApp: vi.fn(),
}));

describe("Topbar Breadcrumbs rendering", () => {
  beforeEach(() => {
    mockPathname = "/dashboard/telecom-report/history";
  });

  it("renders French-first sidebar-aligned breadcrumbs for telecom report history", () => {
    mockPathname = "/dashboard/telecom-report/history";
    render(<Topbar onCmdPalette={vi.fn()} />);

    // Should display 'Rapport' and 'Historique' (NOT 'Dashboard > Telecom Report > History')
    expect(screen.getByText("Rapport")).toBeInTheDocument();
    expect(screen.getByText("Historique")).toBeInTheDocument();
    expect(screen.queryByText("Telecom Report")).toBeNull();
    expect(screen.queryByText("History")).toBeNull();

    // The section links to the overview tab
    const rapportLink = screen.getByRole("link", { name: /Rapport/i });
    expect(rapportLink).toHaveAttribute("href", "/dashboard/telecom-report/overview");

    // The current item has aria-current="page"
    const currentItem = screen.getByText("Historique").closest("[aria-current]");
    expect(currentItem).toHaveAttribute("aria-current", "page");
  });

  it("renders sidebar-aligned breadcrumbs for Moudir AI with badge", () => {
    mockPathname = "/dashboard/moudir";
    render(<Topbar onCmdPalette={vi.fn()} />);

    expect(screen.getByText("Intelligence")).toBeInTheDocument();
    expect(screen.getByText("Moudir")).toBeInTheDocument();
    expect(screen.getByText("IA")).toBeInTheDocument();
  });

  it("renders sidebar-aligned breadcrumbs for Catalogue", () => {
    mockPathname = "/dashboard/folders";
    render(<Topbar onCmdPalette={vi.fn()} />);

    expect(screen.getByText("Données")).toBeInTheDocument();
    expect(screen.getByText("Catalogue")).toBeInTheDocument();
  });

  it("dynamically synchronizes document.title to reflect the active section and page", () => {
    mockPathname = "/dashboard/telecom-report/history";
    render(<Topbar onCmdPalette={vi.fn()} />);

    expect(document.title).toBe("Historique · Rapport · Data Navigator");
  });
});
