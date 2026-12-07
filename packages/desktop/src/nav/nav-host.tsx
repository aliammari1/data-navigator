"use client";

import { type ComponentType, createContext, type ReactNode, useContext } from "react";

/** Anchor the host uses for client-side navigation (router link). */
export type NavLinkComponent = ComponentType<{
  href: string;
  className?: string;
  "aria-current"?: "page";
  "aria-label"?: string;
  children?: ReactNode;
}>;

/** Per-item collaboration affordance supplied by the host (hidden when absent). */
export type NavCollabTriggerComponent = ComponentType<{
  href: string;
  title: string;
  active: boolean;
}>;

/** Host services for sidebar navigation chrome; nothing is read from app paths. */
export interface ShellNavHost {
  Link: NavLinkComponent;
  CollabTrigger: NavCollabTriggerComponent;
  /** Hook: whether the collaboration feature is currently composed and enabled. */
  useCollabAvailable(): boolean;
}

const NavHostContext = createContext<ShellNavHost | null>(null);

/** Binds router and collaboration services to portable nav chrome. */
export function ShellNavProvider({ host, children }: { host: ShellNavHost; children: ReactNode }) {
  return <NavHostContext.Provider value={host}>{children}</NavHostContext.Provider>;
}

/** Reads the explicit nav host binding. */
export function useShellNavHost(): ShellNavHost {
  const host = useContext(NavHostContext);
  if (!host) {
    throw new Error("Shell navigation requires ShellNavProvider");
  }
  return host;
}
