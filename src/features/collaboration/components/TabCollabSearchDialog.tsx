"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  MessageSquare,
  Plus,
  Radio,
  Search,
  Users,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useFollowStore } from "@/features/collaboration/hooks/use-follow-mode";
import { useAnnotations } from "@/features/collaboration/hooks/useAnnotations";
import { useTabCollabDialogStore } from "@/features/collaboration/stores/tab-collab-dialog-store";
import { copyTextToClipboard } from "@/platform/collab/copy-text";
import {
  broadcastFollowMe,
  getLANPeers,
  type LANPeer,
  readLANSettings,
  subscribeLAN,
} from "@/platform/lan/lan-collab";
import { useCollaborationEnabled } from "@/platform/runtime-mode";
import { cn } from "@/shared/utils";

const EMPTY_PEERS: LANPeer[] = [];
const getEmptyPeers = () => EMPTY_PEERS;

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

type FilterCategory = "all" | "notes" | "peers";

const FILTER_CHIPS: Array<{ id: FilterCategory; label: string }> = [
  { id: "all", label: "Tout" },
  { id: "notes", label: "Notes" },
  { id: "peers", label: "Collaborateurs" },
];

export function TabCollabSearchDialog() {
  const collaborationEnabled = useCollaborationEnabled();
  const router = useRouter();
  const pathname = usePathname();
  const isOpen = useTabCollabDialogStore((s) => s.isOpen);
  const params = useTabCollabDialogStore((s) => s.params);
  const closeDialog = useTabCollabDialogStore((s) => s.closeDialog);

  const [activeCategory, setActiveCategory] = useState<FilterCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [newNoteColor, setNewNoteColor] = useState<"yellow" | "blue" | "green" | "pink">("yellow");

  const peers = useSyncExternalStore(subscribeLAN, getLANPeers, getEmptyPeers);
  const settings = useMemo(() => (typeof window !== "undefined" ? readLANSettings() : null), []);
  const myId = settings?.peer?.id;
  const isHost = settings?.peer?.role === "host";

  const startFollowing = useFollowStore((s) => s.startFollowing);
  const followingPeerId = useFollowStore((s) => s.followingPeerId);

  const sectionId = params?.sectionId ?? "overview";
  const { notes, addNote, resolveNote } = useAnnotations(sectionId);

  const tabHref = params?.href ?? "/dashboard/telecom-report/overview";
  const tabTitle = params?.title ?? "Onglet";
  const onThisTab =
    pathname === tabHref || (Boolean(pathname) && Boolean(tabHref) && pathname.startsWith(tabHref));

  const peersOnTab = useMemo(
    () =>
      peers.filter(
        (p) =>
          p.id !== myId && (p.page === tabHref || (Boolean(p.page) && p.page?.startsWith(tabHref))),
      ),
    [peers, myId, tabHref],
  );

  const q = searchQuery.toLowerCase().trim();

  const visiblePeers = useMemo(() => {
    if (activeCategory === "notes") return [];
    return peersOnTab.filter((peer) => !q || peer.name.toLowerCase().includes(q));
  }, [activeCategory, peersOnTab, q]);

  const visibleNotes = useMemo(() => {
    if (activeCategory === "peers") return [];
    return notes.filter(
      (note) => !q || note.text.toLowerCase().includes(q) || note.author.toLowerCase().includes(q),
    );
  }, [activeCategory, notes, q]);

  const handleCopyLink = async () => {
    if (typeof window !== "undefined") {
      try {
        await copyTextToClipboard(`${window.location.origin}${tabHref}`);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      } catch {
        setCopiedLink(false);
        toast.error("Impossible de copier le lien");
      }
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    addNote(newNoteText.trim(), newNoteColor, "normal");
    setNewNoteText("");
  };

  const handleNavigate = useCallback(() => {
    closeDialog();
    router.push(tabHref);
  }, [closeDialog, router, tabHref]);

  if (!collaborationEnabled || !isOpen || !params) return null;

  const showPeersSection = activeCategory !== "notes";
  const showNotesSection = activeCategory !== "peers";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl p-0">
        <DialogHeader className="flex-none border-b border-border/70 bg-muted/20 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className="flex size-9 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15"
                aria-hidden
              >
                <Users className="size-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold tracking-tight text-foreground">
                  {tabTitle}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-muted-foreground">
                  Présence LAN et notes d&apos;équipe sur cet onglet
                </DialogDescription>
              </div>
            </div>

            <div className="flex flex-none items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                className="h-8 gap-1 rounded-lg text-xs"
              >
                {copiedLink ? (
                  <>
                    <Check className="size-3 text-emerald-500" />
                    <span>Copié</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span className="hidden sm:inline">Copier le lien</span>
                  </>
                )}
              </Button>
              {!onThisTab && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={handleNavigate}
                  className="h-8 gap-1 rounded-lg text-xs"
                >
                  <span>Ouvrir</span>
                  <ArrowRight className="size-3" />
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-none space-y-3 border-b border-border/70 bg-card p-4">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une note ou un collaborateur…"
              className="h-9 rounded-xl pl-9 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Effacer la recherche"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveCategory(chip.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                  activeCategory === chip.id
                    ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {showPeersSection && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <Users className="size-3.5 text-primary" />
                  Collaborateurs
                  <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                    {visiblePeers.length}
                  </Badge>
                </h3>

                {isHost && peersOnTab.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => broadcastFollowMe(tabHref)}
                    className="h-7 gap-1 border-primary/30 text-xs text-primary hover:bg-primary/10"
                  >
                    <Radio className="size-3" />
                    <span>Amener l&apos;équipe ici</span>
                  </Button>
                )}
              </div>

              {visiblePeers.length > 0 ? (
                <div className="space-y-2">
                  {visiblePeers.map((peer) => {
                    const isFollowing = followingPeerId === peer.id;
                    const color =
                      peer.color && SAFE_COLOR.test(peer.color) ? peer.color : undefined;
                    return (
                      <div
                        key={peer.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-card p-2.5 transition-colors hover:border-primary/35"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar className="size-8 border border-background">
                            <AvatarFallback
                              className="text-[10px] font-bold text-white"
                              style={
                                color ? { backgroundColor: color } : { backgroundColor: "#3b82f6" }
                              }
                            >
                              {initials(peer.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {peer.name}
                            </p>
                            <p className="truncate text-[10px] text-muted-foreground capitalize">
                              {peer.role}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={isFollowing ? "secondary" : "outline"}
                          onClick={() => {
                            startFollowing({ id: peer.id, name: peer.name });
                            closeDialog();
                            router.push(tabHref);
                          }}
                          className="h-7 shrink-0 text-xs"
                        >
                          {isFollowing ? "Suivi" : "Suivre"}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-3 py-4 text-center text-xs text-muted-foreground">
                  {q
                    ? "Aucun collaborateur ne correspond à la recherche."
                    : "Personne d'autre sur cet onglet pour le moment."}
                </p>
              )}
            </section>
          )}

          {showNotesSection && (
            <section className="space-y-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <MessageSquare className="size-3.5 text-primary" />
                Notes d&apos;équipe
                <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">
                  {visibleNotes.length}
                </Badge>
              </h3>

              <form
                onSubmit={handleAddNote}
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
              >
                <Input
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Ajouter une note pour l'équipe…"
                  className="h-9 flex-1 rounded-xl text-xs"
                />
                <div className="flex items-center justify-between gap-2 sm:justify-end">
                  <div className="flex items-center gap-1">
                    {(["yellow", "blue", "green", "pink"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewNoteColor(c)}
                        aria-label={`Couleur ${c}`}
                        className={cn(
                          "size-4 rounded-full border transition-transform",
                          c === "yellow" && "bg-yellow-400 border-yellow-500",
                          c === "blue" && "bg-blue-400 border-blue-500",
                          c === "green" && "bg-emerald-400 border-emerald-500",
                          c === "pink" && "bg-pink-400 border-pink-500",
                          newNoteColor === c
                            ? "scale-110 ring-2 ring-primary ring-offset-1"
                            : "opacity-70 hover:opacity-100",
                        )}
                      />
                    ))}
                  </div>
                  <Button type="submit" size="sm" className="h-9 gap-1 rounded-xl text-xs">
                    <Plus className="size-3" />
                    Ajouter
                  </Button>
                </div>
              </form>

              {visibleNotes.length > 0 ? (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
                  {visibleNotes.map((note) => (
                    <div
                      key={note.id}
                      className={cn(
                        "flex items-start justify-between gap-2 rounded-xl border p-2.5 text-xs",
                        note.resolved
                          ? "border-border/40 bg-muted/30 text-muted-foreground line-through"
                          : "border-border/70 bg-accent/30 text-foreground",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          {note.author}
                        </p>
                        <p className="mt-0.5 break-words">{note.text}</p>
                      </div>
                      {!note.resolved && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => resolveNote(note.id)}
                          className="h-7 shrink-0 px-2 text-[10px] text-muted-foreground hover:text-emerald-600"
                        >
                          <CheckCircle2 className="mr-0.5 size-3" />
                          Résolu
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-3 py-4 text-center text-xs text-muted-foreground">
                  {q
                    ? "Aucune note ne correspond à la recherche."
                    : "Aucune note pour cet onglet. Ajoutez un rappel pour l'équipe."}
                </p>
              )}
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
