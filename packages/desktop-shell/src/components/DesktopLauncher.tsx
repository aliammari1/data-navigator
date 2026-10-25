import { Button, cn } from "@dn/ui";
import * as React from "react";

export interface LauncherAppItem {
  id: string;
  title: string;
  description?: string;
  icon?: string;
  category?: string;
}

export interface DesktopLauncherProps {
  isOpen: boolean;
  apps: LauncherAppItem[];
  onLaunch: (appId: string) => void;
  onClose: () => void;
  className?: string;
}

export function DesktopLauncher({
  isOpen,
  apps,
  onLaunch,
  onClose,
  className,
}: DesktopLauncherProps) {
  const [filter, setFilter] = React.useState("");

  if (!isOpen) return null;

  const filteredApps = apps.filter(
    (app) =>
      app.title.toLowerCase().includes(filter.toLowerCase()) ||
      app.description?.toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div
      data-testid="desktop-launcher-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-6"
      onClick={onClose}
    >
      <div
        data-testid="desktop-launcher-modal"
        className={cn(
          "w-full max-w-2xl bg-background/95 border border-border rounded-xl shadow-2xl p-6 flex flex-col space-y-4",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Applications</h2>
          <button
            type="button"
            data-testid="launcher-close-btn"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground text-sm"
          >
            Esc
          </button>
        </div>

        <input
          type="text"
          placeholder="Search apps..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          data-testid="launcher-search-input"
          autoFocus
          className="w-full px-4 py-2 text-sm bg-muted/50 border border-border rounded-lg outline-none focus:border-primary"
        />

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[60vh] overflow-auto py-2">
          {filteredApps.map((app) => (
            <button
              key={app.id}
              type="button"
              data-testid={`launch-app-${app.id}`}
              onClick={() => {
                onLaunch(app.id);
                onClose();
              }}
              className="flex flex-col items-center text-center p-4 rounded-lg border border-border/40 hover:border-primary hover:bg-accent transition-all text-foreground group"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-xl font-bold mb-2 group-hover:scale-105 transition-transform">
                {app.icon ?? app.title.charAt(0)}
              </div>
              <span className="font-semibold text-xs truncate max-w-full">{app.title}</span>
              {app.description && (
                <span className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                  {app.description}
                </span>
              )}
            </button>
          ))}
          {filteredApps.length === 0 && (
            <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
              No matching applications found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
