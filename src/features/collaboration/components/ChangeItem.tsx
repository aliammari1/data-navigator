"use client";

import { BarChart3, CheckCircle2, Edit3, Filter, GitBranch, Plus, Trash2, X } from "lucide-react";
import type { ElementType } from "react";
import type { RoomChange } from "../lib/room";
import { formatAge } from "./CommentCard";

export const CHANGE_ICONS: Record<RoomChange["type"], ElementType> = {
  edit: Edit3,
  add_row: Plus,
  delete_row: Trash2,
  schema: GitBranch,
  filter: Filter,
  sort: BarChart3,
};

export const CHANGE_COLORS: Record<RoomChange["type"], string> = {
  edit: "text-blue-400 bg-blue-400/10",
  add_row: "text-green-400 bg-green-400/10",
  delete_row: "text-red-400 bg-red-400/10",
  schema: "text-orange-400 bg-orange-400/10",
  filter: "text-purple-400 bg-purple-400/10",
  sort: "text-cyan-400 bg-cyan-400/10",
};

export interface ChangeItemProps {
  change: RoomChange;
}

export function ChangeItem({ change }: ChangeItemProps) {
  const Icon = CHANGE_ICONS[change.type] ?? Edit3;
  const color = CHANGE_COLORS[change.type] ?? CHANGE_COLORS.edit;
  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-card border border-border mb-2">
      <div className={`p-1.5 rounded-lg shrink-0 ${color}`}>
        <Icon className="w-3.5 h-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-foreground">{change.authorName}</span>
          <span className="text-xs text-muted-foreground">{formatAge(change.timestamp)}</span>
          {change.approved === true && <CheckCircle2 className="w-3 h-3 text-green-400" />}
          {change.approved === false && <X className="w-3 h-3 text-red-400" />}
        </div>
        <p className="text-xs text-foreground mt-1">{change.description}</p>
        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
          {change.rowsAffected !== undefined && (
            <span>{change.rowsAffected.toLocaleString()} rows</span>
          )}
          {change.oldValue && change.newValue && (
            <span className="font-mono">
              <span className="text-red-300">{change.oldValue}</span>
              {" → "}
              <span className="text-green-300">{change.newValue}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
