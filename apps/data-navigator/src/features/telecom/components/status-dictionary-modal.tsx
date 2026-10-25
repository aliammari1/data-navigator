"use client";

import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Info,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  lookupStatusCode,
  type StatusCategory,
  type StatusCodeDefinition,
  type StatusSeverity,
  searchStatusDictionary,
} from "@/features/telecom/lib/telecom-status-dictionary";
import { cn } from "@/shared/utils";

const CATEGORY_TABS: Array<{ id: StatusCategory | "ALL"; label: string }> = [
  { id: "ALL", label: "Tous les codes" },
  { id: "DECLINED", label: "Échecs & Déclins" },
  { id: "ERROR_CODE", label: "Codes Erreurs Techniques" },
  { id: "INSTANCE", label: "Instance & Doute" },
  { id: "SUCCESS", label: "Succès" },
  { id: "REFUND", label: "Remboursements" },
];

const SEVERITY_CONFIG: Record<
  StatusSeverity,
  { label: string; badgeClass: string; dotClass: string }
> = {
  nominal: {
    label: "Nominal",
    badgeClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
    dotClass: "bg-emerald-500",
  },
  low: {
    label: "Faible",
    badgeClass: "bg-blue-500/10 text-blue-600 border-blue-500/30",
    dotClass: "bg-blue-500",
  },
  medium: {
    label: "Moyen",
    badgeClass: "bg-amber-500/10 text-amber-600 border-amber-500/30",
    dotClass: "bg-amber-500",
  },
  high: {
    label: "Élevé",
    badgeClass: "bg-orange-500/10 text-orange-600 border-orange-500/30",
    dotClass: "bg-orange-500",
  },
  critical: {
    label: "Critique",
    badgeClass: "bg-rose-500/10 text-rose-600 border-rose-500/30",
    dotClass: "bg-rose-500 animate-pulse",
  },
};

export function StatusDictionaryModal({
  isOpen,
  onClose,
  initialCode,
}: {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<StatusCategory | "ALL">("ALL");
  const [selectedCode, setSelectedCode] = useState<string>(initialCode || "DCT");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedCode(initialCode || "DCT");
      setCopied(false);
      setCopyError(false);
    }
  }, [isOpen, initialCode]);

  const filteredCodes = useMemo(() => {
    return searchStatusDictionary(searchQuery, activeCategory);
  }, [searchQuery, activeCategory]);

  const activeDetail: StatusCodeDefinition = useMemo(() => {
    return lookupStatusCode(selectedCode);
  }, [selectedCode]);

  const severityStyle = SEVERITY_CONFIG[activeDetail.severity];

  const handleCopyReport = async () => {
    const text = [
      `[FICHE STATUT TÉLÉCOM - ${activeDetail.code}] ${activeDetail.name}`,
      `Catégorie: ${activeDetail.category} | Sévérité: ${activeDetail.severity.toUpperCase()}`,
      `Résumé: ${activeDetail.summary}`,
      `Cause racine: ${activeDetail.rootCause}`,
      `Détails techniques: ${activeDetail.technicalDetails}`,
      `Impact SLA: ${activeDetail.slaImpact}`,
      `Procédure de résolution:`,
      ...activeDetail.recoverySteps.map((step, i) => `  ${i + 1}. ${step}`),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopyError(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        data-testid="status-dictionary-modal"
        showCloseButton={false}
        className="flex h-[88vh] w-full max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border border-border/80 bg-background p-0 shadow-2xl sm:max-w-5xl"
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-border/70 px-5 py-3.5 bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BookOpen className="size-4.5" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold tracking-tight text-foreground flex items-center gap-2">
                Dictionnaire des Statuts & Codes Erreurs Télécom
                <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                  Connaissance Réseau & Métier
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-[11px] text-muted-foreground">
                Base documentaire opérationnelle des codes de transaction, causes racines et
                procédures support
              </DialogDescription>
            </div>
          </div>

          <Button
            size="icon"
            variant="ghost"
            data-testid="close-dictionary-modal-btn"
            className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
            onClick={onClose}
            aria-label="Fermer le dictionnaire"
          >
            <X className="size-4" />
          </Button>
        </header>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-2.5 border-b border-border/60 p-4 bg-muted/10">
          <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-1.5 shadow-2xs">
            <Search className="size-4 text-muted-foreground shrink-0" />
            <input
              data-testid="dictionary-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par code (ex: DCT, HLD, ERR_TIMEOUT), mot-clé, cause racine…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  data-testid={`category-filter-${tab.id.toLowerCase()}`}
                  onClick={() => setActiveCategory(tab.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Two-Column Explorer */}
        <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left Column: Code List */}
          <aside className="md:col-span-5 border-r border-border/60 overflow-y-auto p-3 space-y-1.5 bg-muted/5">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {filteredCodes.length} code(s) répertorié(s)
            </div>

            {filteredCodes.map((item) => {
              const isSelected = item.code === activeDetail.code;
              const sev = SEVERITY_CONFIG[item.severity];
              return (
                <button
                  key={item.code}
                  data-testid={`status-code-item-${item.code}`}
                  onClick={() => setSelectedCode(item.code)}
                  className={cn(
                    "w-full text-left rounded-xl p-2.5 transition-all border cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/5 shadow-2xs"
                      : "border-border/50 bg-background hover:bg-muted/30 hover:border-border",
                  )}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-mono text-xs font-bold text-foreground">{item.code}</span>
                    <div className="flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-full", sev.dotClass)} />
                      <Badge
                        variant="outline"
                        className={cn("px-1.5 py-0 text-[9px] font-semibold", sev.badgeClass)}
                      >
                        {item.category}
                      </Badge>
                    </div>
                  </div>
                  <div className="text-[11px] font-medium text-foreground line-clamp-1">
                    {item.name}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted-foreground line-clamp-1">
                    {item.summary}
                  </div>
                </button>
              );
            })}

            {filteredCodes.length === 0 && (
              <div className="p-8 text-center text-xs text-muted-foreground">
                Aucun code ne correspond à votre recherche « {searchQuery} ».
              </div>
            )}
          </aside>

          {/* Right Column: In-Depth Detail Pane */}
          <main
            data-testid="status-code-detail-pane"
            className="md:col-span-7 flex flex-col justify-between overflow-y-auto p-5 bg-background space-y-5"
          >
            <div className="space-y-4">
              {/* Title & Badges */}
              <div className="border-b border-border/70 pb-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold text-primary">
                      {activeDetail.code}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px] font-semibold", severityStyle.badgeClass)}
                    >
                      Sévérité : {severityStyle.label}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] font-semibold">
                      Catégorie : {activeDetail.category}
                    </Badge>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    data-testid="copy-status-detail-btn"
                    className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    onClick={handleCopyReport}
                  >
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-emerald-500" />
                        <span>Copié !</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        <span>Copier la fiche</span>
                      </>
                    )}
                  </Button>
                  {copyError && (
                    <span role="alert" className="text-xs text-destructive">
                      Copie impossible. Vérifiez l'accès au presse-papiers.
                    </span>
                  )}
                </div>

                <h3 className="text-base font-bold text-foreground">{activeDetail.name}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {activeDetail.summary}
                </p>
              </div>

              {/* Technical Root Cause */}
              <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  <span>Cause Racine & Diagnostic Technique</span>
                </div>
                <p className="text-xs text-foreground/90 leading-relaxed">
                  {activeDetail.rootCause}
                </p>
                <div className="mt-1 text-[11px] font-mono text-muted-foreground bg-background/60 p-2 rounded-lg border border-border/40">
                  {activeDetail.technicalDetails}
                </div>
              </div>

              {/* SLA Impact */}
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <Activity className="size-3.5" />
                  <span>Impact sur le SLA & KPI Réseau</span>
                </div>
                <p className="text-xs text-blue-900/80 dark:text-blue-200/80 leading-relaxed">
                  {activeDetail.slaImpact}
                </p>
              </div>

              {/* Actionable Recovery Checklist */}
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="size-3.5" />
                  <span>Procédure Opérationnelle de Résolution (NOC & Support)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-emerald-950 dark:text-emerald-100">
                  {activeDetail.recoverySteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        {idx + 1}
                      </span>
                      <span className="leading-snug">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Related Codes */}
              {activeDetail.relatedCodes.length > 0 && (
                <div className="pt-2">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-2">
                    Codes associés :
                  </span>
                  <div className="inline-flex flex-wrap gap-1 mt-1">
                    {activeDetail.relatedCodes.map((relCode) => (
                      <button
                        key={relCode}
                        data-testid={`related-code-pill-${relCode}`}
                        onClick={() => setSelectedCode(relCode)}
                        className="rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 font-mono text-[11px] font-medium text-foreground hover:bg-primary/10 hover:border-primary cursor-pointer transition-colors"
                      >
                        {relCode}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Advice Footer */}
            <div className="mt-4 border-t border-border/60 pt-3 text-[11px] text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Info className="size-3.5 text-primary" />
                Conseil d'exploitation : {activeDetail.occurrenceAdvice}
              </span>
            </div>
          </main>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Compact Status Dictionary Trigger Button
 */
export function StatusDictionaryButton({
  onClick,
  className,
}: {
  onClick?: () => void;
  className?: string;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      data-testid="open-status-dictionary-btn"
      onClick={onClick}
      className={cn("h-7 gap-1.5 px-2.5 text-xs font-medium", className)}
      title="Consulter le dictionnaire des statuts et codes d'erreurs"
    >
      <BookOpen className="size-3.5 text-primary" />
      <span>Dictionnaire Statuts</span>
    </Button>
  );
}
