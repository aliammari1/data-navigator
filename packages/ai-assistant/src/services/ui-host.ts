import { MoudirChatHostUnavailableError } from "../contracts/chat-types.js";
import type { MoudirChatUiPorts } from "../contracts/ui-host.js";

let installed: Partial<MoudirChatUiPorts> = {};

/** Injects the host UI surface (stores, desktop shell, sandbox) the chat components render against. */
export function configureMoudirChatUi(ports: Partial<MoudirChatUiPorts>): void {
  installed = { ...installed, ...ports };
}

/** Clears injected UI ports (tests). */
export function resetMoudirChatUi(): void {
  installed = {};
}

/** Returns an injected UI port or throws `MoudirChatHostUnavailableError`. */
export function chatUi<K extends keyof MoudirChatUiPorts>(key: K): MoudirChatUiPorts[K] {
  const port = installed[key];
  if (!port) throw new MoudirChatHostUnavailableError(`ui.${key}`);
  return port;
}
