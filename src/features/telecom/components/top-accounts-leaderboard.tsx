"use client";

import { Crown, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import { fetchTopAccounts, type TopAccountRow } from "@/features/telecom/lib/period-queries";
import type { ColumnMapping } from "@/features/telecom/types";

export function TopAccountsLeaderboard({
  table,
  mapping,
  dateFrom,
  dateTo,
}: {
  table: string;
  mapping: ColumnMapping;
  dateFrom: string;
  dateTo: string;
}) {
  const [by, setBy] = useState<"amount" | "count">("amount");
  const [rows, setRows] = useState<TopAccountRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchTopAccounts(table, mapping, dateFrom, dateTo, 25, by).then((r) => {
      if (!cancelled) {
        setRows(r);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [table, mapping, dateFrom, dateTo, by]);

  const max = rows[0] ? (by === "amount" ? rows[0].amount : rows[0].total) : 1;

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
        <Crown className="w-3.5 h-3.5 text-amber-500" />
        <span className="text-xs font-semibold">Top abonnés</span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={by === "amount" ? "secondary" : "ghost"}
            onClick={() => setBy("amount")}
            className="h-6 px-2 text-[10px] font-medium"
          >
            <TrendingUp className="w-3 h-3 mr-0.5" /> Montant
          </Button>
          <Button
            type="button"
            size="sm"
            variant={by === "count" ? "secondary" : "ghost"}
            onClick={() => setBy("count")}
            className="h-6 px-2 text-[10px] font-medium"
          >
            <Users className="w-3 h-3 mr-0.5" /> Volume
          </Button>
        </div>
      </div>

      <div className="max-h-[420px] overflow-y-auto">
        <Table className="text-xs">
          <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur z-10">
            <TableRow className="border-b border-border">
              {["#", "MSISDN", "Nom", "Tx", "Réussite", "Montant", "Canal favori"].map((h) => (
                <TableHead
                  key={h}
                  className="px-3 py-2 text-left text-[10px] uppercase tracking-wide text-muted-foreground font-semibold"
                >
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => {
              const value = by === "amount" ? r.amount : r.total;
              const pct = max > 0 ? (value / max) * 100 : 0;
              return (
                <TableRow
                  key={r.msisdn}
                  className="border-b border-border last:border-0 hover:bg-muted/40 transition-colors"
                >
                  <TableCell className="px-3 py-2 text-muted-foreground tabular-nums w-8">
                    {i + 1}
                  </TableCell>
                  <TableCell className="px-3 py-2 font-mono text-foreground">{r.msisdn}</TableCell>
                  <TableCell className="px-3 py-2 text-foreground truncate max-w-45">
                    {r.name}
                  </TableCell>
                  <TableCell className="px-3 py-2 tabular-nums text-foreground">
                    {fmtN(r.total)}
                  </TableCell>
                  <TableCell className="px-3 py-2 tabular-nums">
                    <span
                      className={
                        r.successRate >= 90
                          ? "text-emerald-600 dark:text-emerald-400"
                          : r.successRate >= 70
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-red-600 dark:text-red-400"
                      }
                    >
                      {fmtPct(r.successRate)}
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-2 tabular-nums text-foreground">
                    <div className="flex items-center gap-2">
                      <span>{fmtAmount(r.amount)}</span>
                      <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden min-w-[40px]">
                        <div
                          className="h-full bg-amber-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground text-[10px] truncate max-w-[140px]">
                    {r.favCanal}
                  </TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 && !loading && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="px-3 py-6 text-center text-xs text-muted-foreground"
                >
                  Aucun abonné.
                </TableCell>
              </TableRow>
            )}
            {loading && rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="px-3 py-6 text-center text-xs text-muted-foreground animate-pulse"
                >
                  Chargement…
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
