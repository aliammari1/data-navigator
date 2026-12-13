"use client";

import { Progress } from "@dn/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@dn/ui/select";
import { Slider } from "@dn/ui/slider";
import { Switch } from "@dn/ui/switch";
import { cn } from "@dn/ui/utils";
import { useEffect, useId, useState } from "react";
import { type NumericFieldName, parseNumericSetting } from "../schema.js";

// ─── Toggle (Radix Switch) ──────────────────────────────────────────────────────

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <div className="text-sm text-foreground">{label}</div>
        {description && <div className="text-xs text-muted-foreground mt-0.5">{description}</div>}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-label={label}
        className="flex-none"
      />
    </div>
  );
}

// ─── Select (Radix) ─────────────────────────────────────────────────────────────

export function SettingSelect<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  ariaLabel?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger size="sm" className="min-w-[8rem]" aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ─── Slider (commit on value-commit, draft shown live) ──────────────────────────

export function SliderSetting({
  field,
  value,
  onCommit,
  min,
  max,
  step = 1,
  ariaLabel,
}: {
  field: NumericFieldName;
  value: number;
  onCommit: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="flex items-center gap-3">
      <Slider
        value={[draft]}
        min={min}
        max={max}
        step={step}
        thumbAriaLabel={ariaLabel}
        onValueChange={(v) => setDraft(v[0] ?? draft)}
        onValueCommit={(v) => {
          // Validate/clamp through the schema before committing.
          const next = parseNumericSetting(field, v[0] ?? draft);
          if (next.success && next.value !== value) onCommit(next.value);
        }}
        className="w-28"
      />
      <span className="text-sm text-foreground w-5 text-center tabular-nums">{draft}</span>
    </div>
  );
}

// ─── Quota progress bar ─────────────────────────────────────────────────────────

export function QuotaBar({ pct, ariaLabel }: { pct: number; ariaLabel: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <Progress
      value={clamped}
      aria-label={ariaLabel}
      className={cn(
        clamped > 85 && "[&_[data-slot=progress-indicator]]:bg-red-500",
        clamped > 60 && clamped <= 85 && "[&_[data-slot=progress-indicator]]:bg-amber-500",
      )}
    />
  );
}
