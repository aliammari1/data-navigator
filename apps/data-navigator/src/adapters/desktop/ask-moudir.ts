import { type AskMoudirOptions, askMoudir } from "@/composition/desktop/core/moudir-bridge";
import { useDesktopStore } from "@/core/stores/desktop-store";

/** Sends a question to Moudir, opening it through the desktop store's window manager. */
export function askMoudirInDesktop(prompt: string, options?: Omit<AskMoudirOptions, "openApp">) {
  askMoudir(prompt, { ...options, openApp: useDesktopStore.getState().openApp });
}
