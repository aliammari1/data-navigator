import { type AskMoudirOptions, askMoudir } from "@/composition/desktop/core/moudir-bridge";
import { useDesktopStore } from "@/core/stores/desktop-store";

/** Sends a question to Moudir, opening it through the desktop store's window manager. */
export function askMoudirInDesktop(prompt: string, options?: Omit<AskMoudirOptions, "openApp">) {
  // Only route through the window manager when the desktop canvas is actually
  // mounted. Passing openApp unconditionally creates a persisted moudir-chat
  // window even on classic routes (leaving an invisible window behind);
  // without it, askMoudir falls through to the classic-route navigation.
  const canvasActive =
    typeof document !== "undefined" && document.querySelector(".dn-desktop-canvas") !== null;
  askMoudir(prompt, {
    ...options,
    ...(canvasActive ? { openApp: useDesktopStore.getState().openApp } : {}),
  });
}
