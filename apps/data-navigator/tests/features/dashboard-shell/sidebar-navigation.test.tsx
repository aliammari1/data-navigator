import { AppSidebar, type ShellNavHost, ShellNavProvider } from "@dn/desktop/ui";
import { TooltipProvider } from "@dn/ui/tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import { ChartColumn } from "lucide-react";
import { describe, expect, it } from "vitest";

const host: ShellNavHost = {
  Link: (props) => <a {...props} />,
  CollabTrigger: () => null,
  useCollabAvailable: () => false,
};
const report = { title: "Rapport", href: "/report", icon: ChartColumn, description: "" };
const child = { ...report, title: "Revenu", href: "/report/revenue" };

function sidebar(pathname: string, collapsed = false) {
  return (
    <TooltipProvider>
      <ShellNavProvider host={host}>
        <AppSidebar
          collapsed={collapsed}
          onToggle={() => {}}
          pathname={pathname}
          engineLabel="DuckDB"
          pinnedItems={[]}
          sections={[{ label: "Analyse", items: [{ ...report, children: [child] }] }]}
          footerItems={[]}
        />
      </ShellNavProvider>
    </TooltipProvider>
  );
}

describe("Sidebar navigation", () => {
  it("reveals the current page after external navigation and respects manual collapse", () => {
    const { rerender } = render(sidebar("/dashboard"));
    rerender(sidebar(child.href));
    expect(screen.getByRole("link", { name: child.title, current: "page" })).toHaveAttribute(
      "href",
      child.href,
    );
    fireEvent.click(screen.getByRole("button", { name: "Réduire Rapport" }));
    expect(screen.queryByRole("link", { name: child.title })).toBeNull();
  });

  it("names the icon-only link in the collapsed rail", () => {
    render(sidebar(report.href, true));
    expect(screen.getByRole("link", { name: report.title })).toHaveAttribute("href", report.href);
  });
});
