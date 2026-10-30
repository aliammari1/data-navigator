import { BookOpen, Loader2, PieChart } from "lucide-react";
import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EChart } from "@/features/telecom/components/echart";
import {
  StatusDictionaryButton,
  StatusDictionaryModal,
} from "@/features/telecom/components/status-dictionary-modal";
import { useSpecStatusTable } from "@/features/telecom/hooks/use-spec-status-table";
import { fmtN } from "@/features/telecom/lib/format";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { SpecStatusResult } from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export function SpecStatusTable({
  channels,
  dateFrom,
  dateTo,
  fetchSpecStatusStats,
}: {
  channels: ChannelDef[];
  dateFrom: string;
  dateTo: string;
  fetchSpecStatusStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecStatusResult>;
}) {
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  const [targetCode, setTargetCode] = useState<string>("DCT");

  const { loading, data, model } = useSpecStatusTable(
    channels,
    dateFrom,
    dateTo,
    fetchSpecStatusStats,
  );
  const { rows, total, successRate, statusDonutOption } = model;

  const handleOpenDictionary = (code?: string) => {
    if (code) setTargetCode(code);
    setDictionaryOpen(true);
  };

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        Calcul des statuts…
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center justify-between pb-2">
        <span className="text-xs font-semibold text-foreground">
          Tableau des Statuts & Répartition
        </span>
        <StatusDictionaryButton onClick={() => handleOpenDictionary("DCT")} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div
          className={cn(
            "overflow-x-auto rounded-xl border border-border bg-card/60 shadow-xs flex flex-col justify-between",
            statusDonutOption ? "lg:col-span-7" : "lg:col-span-12",
          )}
        >
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="bg-muted/40 border-b border-border/60">
                <TableHead className="px-3.5 py-2.5 text-left text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Status
                </TableHead>
                <TableHead className="px-3.5 py-2.5 text-right text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Total Number
                </TableHead>
                <TableHead className="w-16 px-2 py-2.5 text-center text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                  Aide
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.status}
                  data-testid={`spec-status-row-${row.status}`}
                  onClick={() => handleOpenDictionary(row.status)}
                  className="border-b border-border/20 last:border-0 hover:bg-muted/20 even:bg-muted/5 transition-colors cursor-pointer"
                >
                  <TableCell className={cn("px-3.5 py-2 font-medium", row.textClass)}>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleOpenDictionary(row.status);
                      }}
                      className="flex items-center gap-2 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                      aria-label={`Consulter la fiche ${row.status}`}
                    >
                      <span
                        className={cn("inline-block w-2 h-2 rounded-full flex-none", row.dotClass)}
                      />
                      {row.status}
                    </button>
                  </TableCell>
                  <TableCell
                    className={cn(
                      "px-3.5 py-2 text-right tabular-nums font-semibold",
                      row.textClass,
                    )}
                  >
                    {fmtN(row.nombre)}
                  </TableCell>
                  <TableCell className="px-2 py-2 text-center">
                    <button
                      type="button"
                      data-testid={`explain-status-btn-${row.status}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenDictionary(row.status);
                      }}
                      className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors"
                      title={`Consulter la fiche ${row.status}`}
                    >
                      <BookOpen className="size-3.5" />
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            {total && (
              <TableFooter>
                <TableRow className="bg-muted/50 border-t-2 border-border/80">
                  <TableCell className="px-3.5 py-2.5 font-bold text-foreground">
                    {total.status}
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 text-right tabular-nums font-bold text-foreground">
                    {fmtN(total.nombre)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>

        {statusDonutOption && (
          <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-border/50 bg-muted/10 p-3 overflow-hidden shadow-xs">
            <div className="px-1 pt-0.5 pb-2 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-primary" /> Répartition par statut
              </span>
              {total && (
                <span className="text-[10px] font-bold text-foreground tabular-nums">
                  {fmtN(total.nombre)} tx
                </span>
              )}
            </div>
            <div className="w-full flex-1 flex flex-col justify-center min-h-[170px]">
              <EChart option={statusDonutOption} height={180} className="w-full" />
            </div>
          </div>
        )}
      </div>

      <StatusDictionaryModal
        isOpen={dictionaryOpen}
        initialCode={targetCode}
        onClose={() => setDictionaryOpen(false)}
      />
    </>
  );
}
