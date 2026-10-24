import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { StatusDictionaryModal } from "@/features/telecom/components/status-dictionary-modal";
import { presentStatusBadge } from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const STATUS_ICONS = {
  SUCCESS: CheckCircle2,
  DECLINED: XCircle,
  INSTANCE: Clock,
  REFUND: RefreshCw,
  SUBMITTED: AlertCircle,
  OTHER: Info,
} as const;

export function StatusBadge({
  status,
  mapping,
  interactive = false,
  onExplain,
}: {
  status: string;
  mapping?: Types.StatusMapping[];
  interactive?: boolean;
  onExplain?: (code: string) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const { code, iconKey, className, title } = presentStatusBadge(status, mapping);
  const Icon = STATUS_ICONS[iconKey];

  const handleClick = (e: React.MouseEvent) => {
    if (!interactive && !onExplain) return;
    e.stopPropagation();
    if (onExplain) {
      onExplain(code || status);
    } else {
      setModalOpen(true);
    }
  };

  return (
    <>
      <Badge
        variant="outline"
        title={interactive ? `${title} (Cliquer pour afficher la fiche dictionnaire)` : title}
        data-testid={`status-badge-${code || "empty"}`}
        onClick={interactive || onExplain ? handleClick : undefined}
        className={cn(
          "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all",
          (interactive || onExplain) &&
            "cursor-pointer hover:ring-2 hover:ring-primary/40 hover:scale-102",
          className,
        )}
      >
        <Icon className="w-3 h-3" /> {code || "—"}
        {interactive && <HelpCircle className="w-2.5 h-2.5 opacity-60 ml-0.5" />}
      </Badge>

      {modalOpen && (
        <StatusDictionaryModal
          isOpen={modalOpen}
          initialCode={code || status}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}
