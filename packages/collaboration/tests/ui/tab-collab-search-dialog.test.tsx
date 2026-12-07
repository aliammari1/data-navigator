/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  pathname: "/dashboard/collaborative",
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

vi.mock("../../src/ui/hooks/useAnnotations.js", () => ({
  useAnnotations: () => ({
    notes: mocks.notes,
    addNote: (text: string, color: string) => {
      mocks.addedNotes.push({ text, color });
    },
    resolveNote: vi.fn(),
  }),
}));

import { TooltipProvider } from "@dn/ui/tooltip";
import { useTabCollabDialogStore } from "../../src/client/tab-collab-dialog-store.js";
import { configureCollaborationHost } from "../../src/host/index.js";
import { TabCollabSearchDialog } from "../../src/ui/components/TabCollabSearchDialog.js";
import { createTestHost } from "./host-fixture.js";

describe("TabCollabSearchDialog", () => {
  beforeEach(() => {
    configureCollaborationHost(
      createTestHost({
        useCollaborationEnabled: () => true,
        useRouter: () => ({ push: mocks.push, replace: vi.fn() }),
        usePathname: () => mocks.pathname,
        lan: {
          getLANPeers: () => mocks.peers as never,
          readLANSettings: () => mocks.settings as never,
          broadcastFollowMe: (page: string) => {
            mocks.broadcastCalls.push(page);
          },
          subscribeLAN: (fn: () => void) => {
            mocks.watchers.add(fn);
            return () => {
              mocks.watchers.delete(fn);
            };
          },
        },
      }),
    );
    mocks.push.mockReset();
    mocks.broadcastCalls = [];
    mocks.addedNotes = [];
    mocks.pathname = "/dashboard/collaborative";
    useTabCollabDialogStore.getState().openDialog({
      title: "Vue d'ensemble",
      href: "/dashboard/telecom-report/overview",
      sectionId: "overview",
    });
  });

  afterEach(() => {
    configureCollaborationHost(createTestHost({ useCollaborationEnabled: () => false }));
  });

  it("renders dialog with tab title, peers, and note filters", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    expect(screen.getByRole("heading", { name: /vue d'ensemble/i })).toBeTruthy();
    expect(screen.getAllByText("Alice Partner")[0]).toBeTruthy();
    expect(screen.getByPlaceholderText(/rechercher une note/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Notes" })).toBeTruthy();
    expect(screen.queryByText("Chiffre d'affaires global")).toBeNull();
  });

  it("filters notes when clicking the Notes chip", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Notes" }));

    expect(screen.getByText(/vérifier le pic d'erreurs ussd/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /suivre/i })).toBeNull();
  });

  it("allows host to broadcast 'Amener l'équipe ici'", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /amener l'équipe ici/i }));

    expect(mocks.broadcastCalls).toContain("/dashboard/telecom-report/overview");
  });

  it("adds a team note when submitted", () => {
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    fireEvent.change(screen.getByPlaceholderText(/ajouter une note/i), {
      target: { value: "Revue nécessaire pour les canaux" },
    });
    fireEvent.click(screen.getByRole("button", { name: /ajouter/i }));

    expect(mocks.addedNotes).toHaveLength(1);
    expect(mocks.addedNotes[0]?.text).toBe("Revue nécessaire pour les canaux");
  });

  it("shows Ouvrir when the user is not already on the tab href", () => {
    mocks.pathname = "/dashboard/collaborative";
    render(
      <TooltipProvider>
        <TabCollabSearchDialog />
      </TooltipProvider>,
    );

    expect(screen.getByRole("button", { name: /^ouvrir$/i })).toBeTruthy();
  });
});
