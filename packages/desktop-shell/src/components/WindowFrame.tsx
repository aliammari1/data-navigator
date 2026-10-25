"use client";

import React, { type ReactNode } from "react";
import type { DesktopWindow } from "../contracts/index.js";

export interface WindowFrameProps {
  window: DesktopWindow;
  isActive?: boolean;
  children: ReactNode;
  onFocus?: () => void;
  onClose?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  className?: string;
}

export function WindowFrame({
  window: win,
  isActive = false,
  children,
  onFocus,
  onClose,
  onMinimize,
  onMaximize,
  className = "",
}: WindowFrameProps) {
  if (win.minimized) return null;

  return (
    <div
      onClick={onFocus}
      style={{
        position: "absolute",
        left: win.x,
        top: win.y,
        width: win.w,
        height: win.h,
        zIndex: win.z,
      }}
      className={`flex flex-col rounded-lg border bg-background shadow-2xl transition-shadow ${
        isActive
          ? "border-primary/50 shadow-primary/10"
          : "border-border shadow-black/10 opacity-95"
      } ${className}`}
      data-testid={`window-frame-${win.id}`}
    >
      {/* Title bar */}
      <div
        className="flex h-8 select-none items-center justify-between border-b border-border bg-muted/60 px-3 rounded-t-lg cursor-move"
        data-testid="window-titlebar"
      >
        {/* macOS style traffic lights */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose?.();
            }}
            className="h-3 w-3 rounded-full bg-red-500/80 hover:bg-red-600 transition-colors"
            title="Close"
            data-testid="window-close-btn"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMinimize?.();
            }}
            className="h-3 w-3 rounded-full bg-amber-500/80 hover:bg-amber-600 transition-colors"
            title="Minimize"
            data-testid="window-minimize-btn"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMaximize?.();
            }}
            className="h-3 w-3 rounded-full bg-emerald-500/80 hover:bg-emerald-600 transition-colors"
            title={win.maximized ? "Restore" : "Maximize"}
            data-testid="window-maximize-btn"
          />
        </div>

        {/* Title */}
        <span className="text-xs font-semibold tracking-tight text-foreground/80 truncate px-2">
          {win.title}
        </span>

        {/* Right placeholder to balance header */}
        <div className="w-10" />
      </div>

      {/* Window Body */}
      <div className="flex-1 overflow-auto rounded-b-lg bg-card text-card-foreground">
        {children}
      </div>
    </div>
  );
}
