"use client";

import { cn } from "@dn/ui";
import * as React from "react";
import { useEffect, useId, useState } from "react";
import { type NumericFieldName, parseNullDisplay, parseNumericSetting } from "../schema.js";

export interface SectionProps {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}

export function Section({ title, icon: Icon, children }: SectionProps) {
  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-border bg-muted">
        <Icon className="w-4 h-4 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <div className="p-5 space-y-5">{children}</div>
    </div>
  );
}

export interface SettingRowProps {
  label: string;
  description?: string;
  htmlFor?: string;
  children: React.ReactNode;
}

export function SettingRow({ label, description, htmlFor, children }: SettingRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <label htmlFor={htmlFor} className="text-sm text-foreground block">
          {label}
        </label>
        {description && <div className="text-xs text-muted-foreground mt-0.5">{description}</div>}
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}

export interface NumberSettingProps {
  field: NumericFieldName;
  value: number;
  onCommit: (v: number) => void;
  suffix?: string;
  className?: string;
  ariaLabel?: string;
}

export function NumberSetting({
  field,
  value,
  onCommit,
  suffix,
  className,
  ariaLabel,
}: NumberSettingProps) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = parseNumericSetting(field, draft);
    if (parsed.success) {
      if (parsed.value !== value) onCommit(parsed.value);
      setDraft(String(parsed.value));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="number"
        aria-label={ariaLabel}
        inputMode="numeric"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className={cn(
          "w-24 bg-card border border-border text-sm text-foreground rounded-lg px-3 py-1.5 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 text-right tabular-nums",
          className,
        )}
      />
      {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
    </div>
  );
}

export interface NullDisplayFieldProps {
  value: string;
  onCommit: (v: string) => void;
}

export function NullDisplayField({ value, onCommit }: NullDisplayFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    const parsed = parseNullDisplay(draft);
    if (parsed.success) {
      if (parsed.value !== value) onCommit(parsed.value);
    } else {
      setDraft(value);
    }
  };

  return (
    <input
      id={id}
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      maxLength={8}
      className="w-20 bg-card border border-border text-sm text-foreground rounded-lg px-3 py-1.5 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 text-center font-mono"
    />
  );
}
