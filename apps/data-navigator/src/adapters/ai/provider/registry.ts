import type { AIProvider, ProviderId } from "@dn/ai-engine";
import { llamacppProvider } from "./adapters/llamacpp";

/**
 * Provider registry + offline-first auto-selection.
 */
export const PROVIDERS: readonly AIProvider[] = [llamacppProvider] as const;

const BY_ID = new Map<ProviderId, AIProvider>(PROVIDERS.map((p) => [p.id, p]));

export function getProvider(id: ProviderId): AIProvider {
  const provider = BY_ID.get(id);
  if (!provider) throw new Error(`Unknown AI provider: ${id}`);
  return provider;
}

export function listProviders(): readonly AIProvider[] {
  return PROVIDERS;
}

export interface ProviderAvailability {
  id: ProviderId;
  label: string;
  available: boolean;
}

/** Probe every provider concurrently. Used to populate the model selector. */
export async function detectAvailability(): Promise<ProviderAvailability[]> {
  return Promise.all(
    PROVIDERS.map(async (p) => ({
      id: p.id,
      label: p.label,
      available: await p.isAvailable().catch(() => false),
    })),
  );
}

/**
 * Pick the best available provider, honouring an optional preference.
 */
export async function pickDefaultProvider(prefer?: ProviderId): Promise<AIProvider> {
  if (prefer) {
    const preferred = BY_ID.get(prefer);
    if (preferred && (await preferred.isAvailable().catch(() => false))) return preferred;
  }

  for (const provider of PROVIDERS) {
    if (await provider.isAvailable().catch(() => false)) return provider;
  }

  return PROVIDERS[0];
}
