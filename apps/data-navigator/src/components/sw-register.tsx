import { useEffect } from "react";

/**
 * Registers the PWA Service Worker after hydration in the web shell only.
 *
 * The Tauri desktop shell has no Service Worker and must not cache the
 * renderer; any registrations left over from a web visit are removed.
 */
export function SWRegister() {
  useEffect(() => {
    const isDesktop = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

    if (isDesktop) {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const reg of registrations) {
            reg.unregister();
          }
        });
      }
      return;
    }

    const shouldRegister = "serviceWorker" in navigator && import.meta.env.PROD;

    if (!shouldRegister) return;

    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      console.warn("[PWA] Service Worker registration failed:", error);
    });
  }, []);

  return null;
}
