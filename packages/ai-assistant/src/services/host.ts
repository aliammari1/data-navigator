import { MoudirChatHostUnavailableError } from "../contracts/chat-types.js";
import type { MoudirChatHostPorts } from "../contracts/host-ports.js";

let installed: Partial<MoudirChatHostPorts> = {};

/**
 * Injects host ports (merged over any already installed). The host calls this
 * once at composition time; module state lives in the package so every import
 * path shares one registry.
 */
export function configureMoudirChatHost(ports: Partial<MoudirChatHostPorts>): void {
  installed = { ...installed, ...ports };
}

/** Clears injected ports (tests). */
export function resetMoudirChatHost(): void {
  installed = {};
}

/** Returns an injected port or `undefined` when the host did not provide it. */
export function getMoudirChatHostPort<K extends keyof MoudirChatHostPorts>(
  key: K,
): MoudirChatHostPorts[K] | undefined {
  return installed[key];
}

/** Returns an injected port or throws a `MoudirChatHostUnavailableError`. */
export function requireMoudirChatHostPort<K extends keyof MoudirChatHostPorts>(
  key: K,
): MoudirChatHostPorts[K] {
  const port = installed[key];
  if (!port) throw new MoudirChatHostUnavailableError(key);
  return port;
}
