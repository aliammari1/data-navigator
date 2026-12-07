// @vitest-environment jsdom
import {
  DatasetPicker,
  NavButton,
  NavGroup,
  NotificationsBell,
  ShellNavProvider,
} from "@dn/desktop/ui";
import { TooltipProvider } from "@dn/ui/tooltip";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

const host = {
  Link: ({ href, children, ...props }: { href: string; children?: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  CollabTrigger: ({ title }: { title: string }) => <span>collab:{title}</span>,
  useCollabAvailable: () => true,
};

function renderNav(ui: ReactNode, collab = true) {
  return render(
    <ShellNavProvider host={{ ...host, useCollabAvailable: () => collab }}>
      <TooltipProvider>{ui}</TooltipProvider>
    </ShellNavProvider>,
  );
}

const item = { title: "Folders", href: "/dashboard/folders", icon: Table2, description: "" };

afterEach(() => cleanup());

describe("@dn/desktop navigation chrome bound through the host port", () => {
  test("NavButton renders the host link and collaboration trigger only when available", () => {
    const { rerender } = renderNav(<NavButton item={item} collapsed={false} active />);
    expect(screen.getByRole("link", { name: /Folders/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByText("collab:Folders")).not.toBeNull();
    rerender(
      <ShellNavProvider host={{ ...host, useCollabAvailable: () => false }}>
        <TooltipProvider>
          <NavButton item={item} collapsed={false} active />
        </TooltipProvider>
      </ShellNavProvider>,
    );
    expect(screen.queryByText("collab:Folders")).toBeNull();
  });

  test("NavButton locks items without navigation", () => {
    renderNav(
      <NavButton
        item={{ ...item, locked: true, requiredPermission: "x" }}
        collapsed={false}
        active={false}
      />,
    );
    expect(
      screen.queryByRole("link", { name: /Folders/ })?.getAttribute("href") ?? null,
    ).toBeNull();
  });

  test("NavGroup expands children through the same host", () => {
    renderNav(
      <NavGroup
        item={{ ...item, children: [{ ...item, title: "Child", href: "/dashboard/folders/a" }] }}
        collapsed={false}
        pathname="/dashboard/folders"
        groupActive={false}
      />,
    );
    expect(screen.queryByText("Child")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Développer Folders/ }));
    expect(screen.queryByText("Child")).not.toBeNull();
  });
});

describe("@dn/desktop topbar chrome", () => {
  test("NotificationsBell clears through the host callback", () => {
    const onClear = vi.fn();
    render(
      <NotificationsBell
        items={[
          {
            id: "1",
            message: "Selected dataset A",
            createdAt: "bad",
            icon: Table2,
            toneClassName: "",
          },
        ]}
        onClear={onClear}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    fireEvent.click(screen.getByText("Clear activity"));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  test("DatasetPicker selects through the host callback", () => {
    const onSelect = vi.fn();
    render(
      <DatasetPicker
        datasets={[{ id: "d1", name: "Sales", format: "csv", rowCount: 1500, tableName: "t1" }]}
        activeDatasetId={null}
        loadedTableNames={["t1"]}
        onSelect={onSelect}
        onUpload={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTitle("Switch active dataset"));
    fireEvent.click(screen.getByText("Sales"));
    expect(onSelect).toHaveBeenCalledWith("d1");
  });
});
