import { Button, cn } from "@dn/ui";
import * as React from "react";
import type { OfficeTemplateDescriptor } from "../office-templates.js";

export interface OfficeTemplateCardProps {
  template: OfficeTemplateDescriptor;
  onSelect: (template: OfficeTemplateDescriptor) => void;
  className?: string;
}

export function OfficeTemplateCard({ template, onSelect, className }: OfficeTemplateCardProps) {
  const kindBadge = template.kind === "docx" ? "DOCX" : template.kind === "xlsx" ? "XLSX" : "PPTX";
  const badgeColor =
    template.kind === "docx"
      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
      : template.kind === "xlsx"
        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        : "bg-amber-500/10 text-amber-600 dark:text-amber-400";

  return (
    <div
      data-testid={`office-template-card-${template.id}`}
      className={cn(
        "p-4 rounded-lg border border-border bg-card flex flex-col justify-between hover:border-primary/50 transition-colors",
        className,
      )}
    >
      <div>
        <div className="flex items-center justify-between">
          <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", badgeColor)}>
            {kindBadge}
          </span>
          <span className="text-[10px] text-muted-foreground uppercase">{template.kind}</span>
        </div>
        <h4 className="mt-2 text-sm font-semibold truncate">{template.title}</h4>
        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{template.description}</p>
      </div>

      <div className="mt-4 pt-3 border-t border-border flex justify-end">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onSelect(template)}
          data-testid={`select-template-${template.id}`}
        >
          Use Template
        </Button>
      </div>
    </div>
  );
}
