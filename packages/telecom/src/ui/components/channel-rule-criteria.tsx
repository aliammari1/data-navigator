"use client";

import { Badge } from "@dn/ui/badge";
import { cn } from "@dn/ui/utils";
import { Layers, Phone, Tag, Ticket, Users } from "lucide-react";
import { memo, useMemo } from "react";

export interface ParsedChannelBranch {
  brands: string[];
  layerId?: string;
  groupId?: string;
  msisdn?: string;
  voucherLength?: string;
  channelName?: string;
}

function splitTopLevelOr(input: string): string[] {
  const branches: string[] = [];
  let depth = 0;
  let current = "";
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === "(") {
      depth++;
      current += ch;
      i++;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      current += ch;
      i++;
      continue;
    }
    if (depth === 0 && input.slice(i, i + 4).toUpperCase() === " OR ") {
      if (current.trim()) branches.push(current.trim());
      current = "";
      i += 4;
      continue;
    }
    current += ch;
    i++;
  }
  if (current.trim()) branches.push(current.trim());
  return branches;
}

function stripOuterParens(s: string): string {
  let out = s.trim();
  while (out.startsWith("(") && out.endsWith(")")) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < out.length - 1; i++) {
      if (out[i] === "(") depth++;
      else if (out[i] === ")") {
        depth--;
        if (depth === 0) {
          wrapsWhole = false;
          break;
        }
      }
    }
    if (!wrapsWhole) break;
    out = out.slice(1, -1).trim();
  }
  return out;
}

function parseSingleBranch(raw: string): ParsedChannelBranch | null {
  const s = stripOuterParens(raw);
  const brands = new Set<string>();

  for (const m of s.matchAll(/BRAND_D(?:\s+AS\s+INT\s*)?\)?\s+IN\s*\(([^)]+)\)/gi)) {
    for (const part of m[1].split(",")) {
      const cleaned = part.replace(/['"\s]/g, "");
      if (cleaned) brands.add(cleaned);
    }
  }
  for (const m of s.matchAll(/BRAND_D(?:\s+AS\s+INT\s*)?\)?\s*=\s*'?(\d+)'?/gi)) {
    brands.add(m[1]);
  }

  const layerMatch = s.match(/ACCOUNT_LAYER_ID(?:\s+AS\s+INT\s*)?\)?\s*=\s*'?(\d+)'?/i);
  const groupMatch = s.match(/ACCOUNT_GROUP_ID(?:\s+AS\s+INT\s*)?\)?\s*=\s*'?(\d+)'?/i);
  const msisdnMatch = s.match(/ACCOUNT_MSISDN[^=]*=\s*'([^']+)'/i);
  const voucherLenMatch = s.match(/LENGTH\s*\([^)]*VOUCHER[^)]*\)\s*(>=|=)\s*(\d+)/i);
  const channelMatch = s.match(/\bCHANNEL\b[^=]*=\s*'([^']+)'/i);

  const branch: ParsedChannelBranch = {
    brands: [...brands].sort((a, b) => Number(a) - Number(b)),
    layerId: layerMatch?.[1],
    groupId: groupMatch?.[1],
    msisdn: msisdnMatch?.[1],
    voucherLength: voucherLenMatch
      ? `${voucherLenMatch[1] === ">=" ? "≥ " : ""}${voucherLenMatch[2]}`
      : undefined,
    channelName: channelMatch?.[1],
  };

  const hasAny =
    branch.brands.length > 0 ||
    branch.layerId ||
    branch.groupId ||
    branch.msisdn ||
    branch.voucherLength ||
    branch.channelName;

  return hasAny ? branch : null;
}

/**
 * Parses a channel SQL predicate into merged, human-readable business criteria.
 * Branches sharing the same Layer / Group / MSISDN / Voucher criteria have their
 * brand codes merged so users see one concise rule instead of repetitive OR clauses.
 */
export function parseChannelRuleCriteria(condition: string): ParsedChannelBranch[] {
  const cleaned = stripOuterParens(condition);
  const rawBranches = splitTopLevelOr(cleaned);
  const merged = new Map<string, ParsedChannelBranch>();

  for (const raw of rawBranches) {
    const parsed = parseSingleBranch(raw);
    if (!parsed) continue;
    const key = [
      parsed.layerId ?? "",
      parsed.groupId ?? "",
      parsed.msisdn ?? "",
      parsed.voucherLength ?? "",
      parsed.channelName ?? "",
    ].join("|");
    const existing = merged.get(key);
    if (existing) {
      const union = new Set([...existing.brands, ...parsed.brands]);
      existing.brands = [...union].sort((a, b) => Number(a) - Number(b));
    } else {
      merged.set(key, { ...parsed });
    }
  }

  return [...merged.values()];
}

export interface ChannelRuleCriteriaProps {
  condition: string;
  className?: string;
}

/**
 * Displays channel classification rules as readable business pills (Marques, Couche,
 * Groupe, MSISDN, Voucher) with zero raw SQL syntax exposed to the user.
 */
export const ChannelRuleCriteria = memo(function ChannelRuleCriteria({
  condition,
  className,
}: ChannelRuleCriteriaProps) {
  const branches = useMemo(() => parseChannelRuleCriteria(condition), [condition]);

  if (branches.length === 0) {
    return (
      <div className={cn("text-[11px] text-muted-foreground", className)}>
        Règle de classification personnalisée active.
      </div>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      {branches.map((branch, idx) => (
        <div
          key={`${branch.layerId ?? "any"}-${branch.groupId ?? "any"}-${branch.msisdn ?? "any"}-${idx}`}
        >
          {idx > 0 && (
            <div className="my-1.5 flex items-center gap-2">
              <div className="h-px flex-1 bg-border/60" />
              <span className="text-[10px] font-medium text-muted-foreground">OU</span>
              <div className="h-px flex-1 bg-border/60" />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-2.5 py-2 text-xs">
            {branch.brands.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground mr-0.5">
                  <Tag className="h-3 w-3 shrink-0" />
                  {branch.brands.length > 1 ? "Marques" : "Marque"}
                </span>
                {branch.brands.map((b) => (
                  <Badge
                    key={b}
                    variant="secondary"
                    className="h-5 px-1.5 text-[11px] font-medium tabular-nums"
                  >
                    {b}
                  </Badge>
                ))}
              </div>
            )}

            {branch.layerId && (
              <div className="inline-flex items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Layers className="h-3 w-3 shrink-0" />
                  Couche
                </span>
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 text-[11px] font-medium tabular-nums"
                >
                  {branch.layerId}
                </Badge>
              </div>
            )}

            {branch.groupId && (
              <div className="inline-flex items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Users className="h-3 w-3 shrink-0" />
                  Groupe
                </span>
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 text-[11px] font-medium tabular-nums"
                >
                  {branch.groupId}
                </Badge>
              </div>
            )}

            {branch.msisdn && (
              <div className="inline-flex items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Phone className="h-3 w-3 shrink-0" />
                  MSISDN
                </span>
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 text-[11px] font-medium tabular-nums"
                >
                  {branch.msisdn}
                </Badge>
              </div>
            )}

            {branch.voucherLength && (
              <div className="inline-flex items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Ticket className="h-3 w-3 shrink-0" />
                  Voucher
                </span>
                <Badge
                  variant="outline"
                  className="h-5 px-1.5 text-[11px] font-medium tabular-nums"
                >
                  {branch.voucherLength} chiffres
                </Badge>
              </div>
            )}

            {branch.channelName && (
              <div className="inline-flex items-center gap-1">
                <span className="text-[11px] text-muted-foreground">Canal</span>
                <Badge variant="outline" className="h-5 px-1.5 text-[11px] font-medium">
                  {branch.channelName}
                </Badge>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
});
