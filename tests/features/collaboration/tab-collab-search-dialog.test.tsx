/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  peers: [
    {
      id: "peer-1",
      name: "Alice Partner",
      role: "editor",
      color: "#10b981",
      active: true,
      page: "/dashboard/telecom-report/overview",
    },
  ],
  settings: {
    peer: { id: "host-id", name: "Host User", role: "host" },
    room: "collab-room",
  },
  broadcastCalls: [] as string[],
  watchers: new Set<() => void>(),
  notes: [
    {
      id: "note-1",
      section: "overview",
      author: "Alice Partner",
      text: "Vérifier le pic d'erreurs USSD",
      color: "yellow",
      priority: "normal",
      resolved: false,
      createdAt: Date.now(),
    },
  ],
  addedNotes: [] as Array<{ text: string; color: string }>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("@/platform/lan/lan-collab", () => ({
  getLANPeers: () => mocks.peers,
  readLANSettings: () => mocks.settings,
  broadcastFollowMe: (page: string) => {
    mocks.broadcastCalls.push(page);
  },
  subscribeLAN: (fn: () => void) => {
    mocks.watchers.add(fn);
    return () => mocks.watchers.delete(fn);
  },
}));

vi.mock("@/features/collaboration/hooks/useAnnotations", () => ({
  useAnnotations: () => ({
    notes: mocks.notes,
    addNote: (text: string, color: string) => {
      mocks.addedNotes.push({ text, color });
    },
    resolveNote: vi.fn(),
  }),
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { TabCollabSearchDialog } from "@/features/collaboration/components/TabCollabSearchDialog";
import { useTabCollabDialogStore } from "@/features/collaboration/stores/tab-collab-dialog-store";

describe("TabCollabSearchDialog", () => {
  beforeEach(() => {
    mocks.push.mockReset();
    mocks.broadcastCalls = [];
    mocks.addedNotes = [];
    useTabCollabDialogStore.getState().openDialog({
      title: "Vue d'ensemble",
      href: "/dashboard/telecom-report/overview",
      sectionId: "overview",
    });
  });

  it("renders dialog with tab title, active peers, and search with filter chips", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    expect(screen.getByRole("heading", { name: /vue d'ensemble/i })).toBeInTheDocument();
    expect(screen.getAllByText("Alice Partner")[0]).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/rechercher dans vue d'ensemble/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Métriques & KPIs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anomalies" })).toBeInTheDocument();
  });

  it("filters results when clicking category chips", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    const anomaliesChip = screen.getByRole("button", { name: "Anomalies" });
    fireEvent.click(anomaliesChip);

    expect(screen.getByText("Dépassement de délai (Timeout réseau)")).toBeInTheDocument();
    expect(screen.queryByText("Chiffre d'affaires global")).not.toBeInTheDocument();
  });

  it("allows host to broadcast 'Amener l'équipe ici'", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    const broadcastBtn = screen.getByRole("button", { name: /amener l'équipe ici/i });
    fireEvent.click(broadcastBtn);

    expect(mocks.broadcastCalls).toContain("/dashboard/telecom-report/overview");
  });

  it("adds a team note when submitted", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    const input = screen.getByPlaceholderText(/ajouter une note d'équipe/i);
    fireEvent.change(input, { target: { value: "Revue nécessaire pour les canaux" } });

    const addBtn = screen.getByRole("button", { name: /ajouter/i });
    fireEvent.click(addBtn);

    expect(mocks.addedNotes).toHaveLength(1);
    expect(mocks.addedNotes[0]?.text).toBe("Revue nécessaire pour les canaux");
  });
});
