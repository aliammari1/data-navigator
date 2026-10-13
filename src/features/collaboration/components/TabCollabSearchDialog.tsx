"use client";

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Filter,
  MessageSquare,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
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
import {
  broadcastFollowMe,
  getLANPeers,
  type LANPeer,
  readLANSettings,
  subscribeLAN,
} from "@/platform/lan/lan-collab";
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

type FilterCategory = "all" | "kpis" | "notes" | "channels" | "anomalies" | "peers";

const FILTER_CHIPS: Array<{ id: FilterCategory; label: string }> = [
  { id: "all", label: "Tous" },
  { id: "kpis", label: "Métriques & KPIs" },
  { id: "notes", label: "Notes & Commentaires" },
  { id: "channels", label: "Canaux & Opérateurs" },
  { id: "anomalies", label: "Anomalies" },
  { id: "peers", label: "Collaborateurs" },
];

export function TabCollabSearchDialog() {
  const router = useRouter();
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

  const peersOnTab = useMemo(
    () =>
      peers.filter(
        (p) =>
          p.id !== myId && (p.page === tabHref || (Boolean(p.page) && p.page?.startsWith(tabHref))),
      ),
    [peers, myId, tabHref],
  );

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      void navigator.clipboard.writeText(`${window.location.origin}${tabHref}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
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

  // Mock domain-relevant metrics/items for the tab to search through
  const mockDomainItems = useMemo(
    () => [
      {
        id: "kpi-revenue",
        category: "kpis" as FilterCategory,
        title: "Chiffre d'affaires global",
        desc: "Montant cumulé des transactions réussies",
        tag: "KPI",
      },
      {
        id: "kpi-success-rate",
        category: "kpis" as FilterCategory,
        title: "Taux de succès des transactions",
        desc: "Pourcentage de transactions abouties sans erreur",
        tag: "KPI",
      },
      {
        id: "kpi-volume",
        category: "kpis" as FilterCategory,
        title: "Volume total de transactions",
        desc: "Nombre brut de transactions enregistrées",
        tag: "KPI",
      },
      {
        id: "canal-ussd",
        category: "channels" as FilterCategory,
        title: "Canal USSD (Djezzy, Mobilis, Ooredoo)",
        desc: "Transactions initiées par code court",
        tag: "Canal",
      },
      {
        id: "canal-mobile-money",
        category: "channels" as FilterCategory,
        title: "Canal Mobile Money & Portefeuille",
        desc: "Paiements via applications mobiles",
        tag: "Canal",
      },
      {
        id: "anomaly-timeout",
        category: "anomalies" as FilterCategory,
        title: "Dépassement de délai (Timeout réseau)",
        desc: "Erreurs 504 et temps de réponse > 4000ms",
        tag: "Anomalie",
      },
      {
        id: "anomaly-failure",
        category: "anomalies" as FilterCategory,
        title: "Rejets de solde insuffisant",
        desc: "Transactions échouées avec code E_INSUFFICIENT_FUNDS",
        tag: "Anomalie",
      },
    ],
    [],
  );

  const filteredResults = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    const items: Array<{
      id: string;
      category: FilterCategory;
      title: string;
      desc: string;
      tag: string;
      action?: () => void;
    }> = [];

    // Add domain items
    mockDomainItems.forEach((item) => {
      if (activeCategory !== "all" && item.category !== activeCategory) return;
      if (q && !item.title.toLowerCase().includes(q) && !item.desc.toLowerCase().includes(q)) {
        return;
      }
      items.push({ ...item, action: handleNavigate });
    });

    // Add notes
    notes.forEach((note) => {
      if (activeCategory !== "all" && activeCategory !== "notes") return;
      if (q && !note.text.toLowerCase().includes(q) && !note.author.toLowerCase().includes(q)) {
        return;
      }
      items.push({
        id: `note-${note.id}`,
        category: "notes",
        title: `Note par ${note.author}`,
        desc: note.text,
        tag: note.resolved ? "Résolu" : "Note",
      });
    });

    // Add peers
    peersOnTab.forEach((peer) => {
      if (activeCategory !== "all" && activeCategory !== "peers") return;
      if (q && !peer.name.toLowerCase().includes(q)) return;
      items.push({
        id: `peer-${peer.id}`,
        category: "peers",
        title: `${peer.name} (${peer.role})`,
        desc: "Actuellement sur cet onglet",
        tag: "En ligne",
        action: () => {
          startFollowing({ id: peer.id, name: peer.name });
          closeDialog();
          router.push(tabHref);
        },
      });
    });

    return items;
  }, [
    searchQuery,
    activeCategory,
    mockDomainItems,
    notes,
    peersOnTab,
    tabHref,
    closeDialog,
    router,
    startFollowing,
    handleNavigate,
  ]);

  if (!isOpen || !params) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden rounded-2xl gap-0">
        {/* Header */}
        <DialogHeader className="p-5 border-b border-border/70 bg-muted/20 flex-none">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-none">
                <SlidersHorizontal className="size-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold text-foreground flex items-center gap-2">
                  <span>{tabTitle}</span>
                  <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                    {tabHref}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Collaboration d'équipe, notes en direct et recherche filtrée
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-none">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyLink}
                className="h-8 gap-1 text-xs"
              >
                {copiedLink ? (
                  <>
                    <Check className="size-3 text-emerald-500" />
                    <span>Copié</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span className="hidden sm:inline">Lien direct</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handleNavigate}
                className="h-8 gap-1 text-xs"
              >
                <span>Ouvrir l'onglet</span>
                <ArrowRight className="size-3" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Search & Category Filter Chips */}
        <div className="p-4 border-b border-border/70 bg-card space-y-3 flex-none">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Rechercher dans ${tabTitle} (KPIs, données, annotations, anomalies)...`}
              className="pl-9 pr-8 h-9 text-xs rounded-xl"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveCategory(chip.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                  activeCategory === chip.id
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dialog Body — Scrollable with Two Sections: Collab & Search Results */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Section: Live Collaborators on this tab */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="size-3.5 text-primary" />
                <span>Collaborateurs sur cet onglet</span>
                <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                  {peersOnTab.length}
                </Badge>
              </h3>

              {isHost && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => broadcastFollowMe(tabHref)}
                  className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary/10"
                >
                  <Radio className="size-3 animate-pulse" />
                  <span>Amener l'équipe ici</span>
                </Button>
              )}
            </div>

            {peersOnTab.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {peersOnTab.map((peer) => {
                  const isFollowing = followingPeerId === peer.id;
                  const color = peer.color && SAFE_COLOR.test(peer.color) ? peer.color : undefined;
                  return (
                    <div
                      key={peer.id}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-border/70 bg-card hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-7 border border-background">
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
                          <p className="text-xs font-semibold truncate text-foreground">
                            {peer.name}
                          </p>
                          <p className="text-[10.5px] text-muted-foreground truncate">
                            {peer.role} · Sur cet onglet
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
                        className="h-7 text-xs gap-1"
                      >
                        <Radio className="size-3" />
                        <span>{isFollowing ? "En cours" : "Suivre"}</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/10 p-3 text-center">
                <p className="text-xs text-muted-foreground">
                  Aucun autre collaborateur n'est actuellement sur cet onglet.
                </p>
              </div>
            )}
          </div>

          {/* Section: Notes & Annotations on this tab */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MessageSquare className="size-3.5 text-primary" />
              <span>Notes d'équipe ({notes.length})</span>
            </h3>

            {/* Add note composer */}
            <form onSubmit={handleAddNote} className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder={`Ajouter une note d'équipe pour ${tabTitle}...`}
                  className="h-8 text-xs rounded-xl flex-1"
                />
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
                          ? "scale-125 ring-2 ring-primary ring-offset-1"
                          : "opacity-70",
                      )}
                    />
                  ))}
                </div>
                <Button type="submit" size="sm" className="h-8 text-xs gap-1 rounded-xl">
                  <Plus className="size-3" />
                  <span>Ajouter</span>
                </Button>
              </div>
            </form>

            {/* Note items */}
            {notes.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {notes.map((note) => (
                  <div
                    key={note.id}
                    className={cn(
                      "flex items-start justify-between gap-2 p-2 rounded-xl border text-xs",
                      note.resolved
                        ? "bg-muted/30 border-border/40 text-muted-foreground line-through"
                        : "bg-accent/40 border-border/70 text-foreground",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[11px] text-muted-foreground">
                        {note.author}
                      </p>
                      <p className="text-xs break-words">{note.text}</p>
                    </div>
                    {!note.resolved && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => resolveNote(note.id)}
                        className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-emerald-500"
                        title="Marquer comme résolu"
                      >
                        <CheckCircle2 className="size-3 mr-0.5" />
                        Résoudre
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section: Filtered Search Results */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Filter className="size-3.5 text-primary" />
              <span>Résultats & Filtres ({filteredResults.length})</span>
            </h3>

            {filteredResults.length > 0 ? (
              <div className="space-y-1.5">
                {filteredResults.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => item.action?.()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") item.action?.();
                    }}
                    role="button"
                    tabIndex={0}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-border/70 bg-card hover:border-primary/40 hover:bg-accent/40 transition-colors text-left cursor-pointer group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                          {item.tag}
                        </Badge>
                        <p className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                          {item.title}
                        </p>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                    <ArrowRight className="size-3.5 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-none ml-2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/10 p-4 text-center">
                <p className="text-xs text-muted-foreground">
                  Aucun résultat ne correspond à votre recherche pour cette vue.
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
