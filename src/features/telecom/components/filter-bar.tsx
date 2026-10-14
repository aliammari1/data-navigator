"use client";
import { Filter, RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type * as Types from "@/features/telecom/types";

export function FilterBar({
  filters,
  onChange,
  operators,
  regions,
}: {
  filters: Types.FilterState;
  onChange: (f: Types.FilterState) => void;
  operators: string[];
  regions: string[];
}) {
  const set = (k: keyof Types.FilterState, v: string) => onChange({ ...filters, [k]: v });
  const hasAny = Object.values(filters).some((v) => v !== "");

  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/80 bg-card/60 p-3 shadow-2xs backdrop-blur-xs">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Filter className="size-3.5 text-primary flex-none" />
        <span className="hidden sm:inline">Filtres</span>
      </div>

      {/* Search Input */}
      <div className="flex min-w-44 flex-1 items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs shadow-2xs focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-3.5 text-muted-foreground shrink-0" />
        <input
          type="text"
          aria-label="Rechercher un numéro MSISDN"
          placeholder="Rechercher MSISDN…"
          value={filters.search}
          onChange={(e) => set("search", e.target.value)}
          className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
        />
        {filters.search && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Effacer la recherche"
            onClick={() => set("search", "")}
            className="text-muted-foreground hover:text-foreground size-4 p-0"
          >
            <X className="size-3" />
          </Button>
        )}
      </div>

      {/* Status Filter */}
      <Select
        value={filters.status || "all"}
        onValueChange={(val) => set("status", val === "all" ? "" : val)}
      >
        <SelectTrigger size="sm" className="h-8 min-w-32 bg-background text-xs" aria-label="Statut">
          <SelectValue placeholder="Tous les statuts" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tous les statuts</SelectItem>
          {["SUCCESS", "DECLINED", "INSTANCE", "REFUND", "SUBMITTED", "OTHER"].map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Channel & Category Filter */}
      <Select
        value={filters.canal || "all"}
        onValueChange={(val) => set("canal", val === "all" ? "" : val)}
      >
        <SelectTrigger
          size="sm"
          className="h-8 max-w-48 min-w-36 bg-background text-xs truncate"
          aria-label="Canal / Catégorie"
        >
          <SelectValue placeholder="Tous les canaux" />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          <SelectItem value="all">Tous les canaux et catégories</SelectItem>
          <SelectGroup>
            <SelectLabel>Catégories de produits</SelectLabel>
            <SelectItem value="bill">Bill Payment</SelectItem>
            <SelectItem value="recharge">Recharge</SelectItem>
            <SelectItem value="vfp">Voucher For Payment</SelectItem>
            <SelectItem value="credit">Credit Transfer</SelectItem>
            <SelectItem value="conv">Voucher Convergent Management</SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Types de produits</SelectLabel>
            <SelectItem value="recharge:voix">Voix</SelectItem>
            <SelectItem value="recharge:data">DATA</SelectItem>
            <SelectItem value="conv:evoucher">Evoucher on Demand</SelectItem>
            <SelectItem value="conv:batch">Voucher Par Batch</SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Lignes bénéficiaires</SelectLabel>
            <SelectItem value="recharge:voix:fixe">Lignes Fixes</SelectItem>
            <SelectItem value="recharge:voix:mobile">Lignes Mobiles</SelectItem>
            <SelectItem value="recharge:data:sabba">Internet Sabba</SelectItem>
            <SelectItem value="recharge:data:evoucher">Evoucher DATA</SelectItem>
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Produits</SelectLabel>
            <SelectItem value="recharge:voix:fixe:ttcash">Fixe · Par TTCASH (etopup)</SelectItem>
            <SelectItem value="recharge:voix:fixe:voucher">Fixe · Par Voucher</SelectItem>
            <SelectItem value="recharge:voix:mobile:ttcash">
              Mobile · Par TTCASH (etopup)
            </SelectItem>
            <SelectItem value="recharge:voix:mobile:voucher">Mobile · Par Voucher</SelectItem>
            <SelectItem value="vfp:gen">VFP · Génération</SelectItem>
            <SelectItem value="vfp:red">VFP · Rédemption</SelectItem>
            <SelectItem value="vfp:remb">VFP · Remboursement</SelectItem>
            <SelectItem value="conv:batch:act">
              Voucher Convergent Management · Activation
            </SelectItem>
            <SelectItem value="conv:batch:ann">
              Voucher Convergent Management · Annulation
            </SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      {/* Operator Filter */}
      <Select
        value={filters.operator || "all"}
        onValueChange={(val) => set("operator", val === "all" ? "" : val)}
      >
        <SelectTrigger
          size="sm"
          className="h-8 min-w-32 bg-background text-xs"
          aria-label="Opérateur"
        >
          <SelectValue placeholder="Tous les opérateurs" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tous les opérateurs</SelectItem>
          {operators.map((op) => (
            <SelectItem key={op} value={op}>
              {op}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Region Filter */}
      <Select
        value={filters.region || "all"}
        onValueChange={(val) => set("region", val === "all" ? "" : val)}
      >
        <SelectTrigger size="sm" className="h-8 min-w-32 bg-background text-xs" aria-label="Région">
          <SelectValue placeholder="Toutes les régions" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toutes les régions</SelectItem>
          {regions.map((r) => (
            <SelectItem key={r} value={r}>
              {r}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Amount Range */}
      <div className="flex items-center gap-1">
        <Input
          type="number"
          aria-label="Montant minimum en TND"
          placeholder="Min TND"
          value={filters.minAmount}
          onChange={(e) => set("minAmount", e.target.value)}
          className="h-8 w-20 px-2 text-xs tabular-nums"
        />
        <span className="text-xs text-muted-foreground">–</span>
        <Input
          type="number"
          aria-label="Montant maximum en TND"
          placeholder="Max TND"
          value={filters.maxAmount}
          onChange={(e) => set("maxAmount", e.target.value)}
          className="h-8 w-20 px-2 text-xs tabular-nums"
        />
      </div>

      {/* Clear Filters Button */}
      {hasAny && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            onChange({
              status: "",
              canal: "",
              region: "",
              operator: "",
              search: "",
              minAmount: "",
              maxAmount: "",
              hourFrom: "",
              hourTo: "",
            })
          }
          className="h-8 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RotateCcw className="size-3" />
          Effacer les filtres
        </Button>
      )}
    </div>
  );
}
