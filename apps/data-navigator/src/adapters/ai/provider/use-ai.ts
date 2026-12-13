import {
  type AIAbortSignal,
  type AIGenerateRequest,
  type AIResult,
  AIUnavailableError,
} from "@dn/ai-engine";
import { useCallback, useEffect } from "react";
import type { ZodType } from "zod";
import { useModelRequiredDialogStore } from "../models/model-required-dialog-store";
import { useAIRuntimeStore } from "./store";

/**
 * `useAI()` — the single entry point feature code should use for inference.
 */
export function useAI() {
  const {
    providerId,
    model,
    progress,
    availability,
    detecting,
    setProvider,
    setModel,
    setProgress,
    refreshAvailability,
    resolveProvider,
  } = useAIRuntimeStore();

  useEffect(() => {
    if (availability.length === 0 && !detecting) void refreshAvailability();
  }, [availability.length, detecting, refreshAvailability]);

  const ensureReady = useCallback(
    async (overrideModel?: string, signal?: AIAbortSignal) => {
      const provider = await resolveProvider();
      const target = overrideModel ?? model ?? (await provider.listModels())[0]?.id;
      if (!target) throw new Error(`No model available for provider "${provider.id}".`);
      if (!(await provider.isAvailable())) {
        useModelRequiredDialogStore
          .getState()
          .show("Cette génération nécessite un modèle IA local téléchargé.");
        throw new AIUnavailableError(provider.id, "model not downloaded yet");
      }
      await provider.ensureReady(target, setProgress, signal);
      return { provider, model: target };
    },
    [model, resolveProvider, setProgress],
  );

  const generate = useCallback(
    async (req: Omit<AIGenerateRequest, "model"> & { model?: string }): Promise<AIResult> => {
      const { provider, model: target } = await ensureReady(req.model, req.signal);
      setProgress({ status: "inferring", progress: 100 });
      try {
        return await provider.generate({ ...req, model: target });
      } finally {
        setProgress({ status: "ready", progress: 100 });
      }
    },
    [ensureReady, setProgress],
  );

  const generateStructured = useCallback(
    async <T>(
      req: Omit<AIGenerateRequest, "model"> & { model?: string },
      schema: ZodType<T>,
    ): Promise<T> => {
      const { provider, model: target } = await ensureReady(req.model, req.signal);
      setProgress({ status: "inferring", progress: 100 });
      try {
        return await provider.generateStructured({ ...req, model: target }, schema);
      } finally {
        setProgress({ status: "ready", progress: 100 });
      }
    },
    [ensureReady, setProgress],
  );

  return {
    providerId,
    model,
    progress,
    availability,
    detecting,
    setProvider,
    setModel,
    refreshAvailability,
    ensureReady,
    generate,
    generateStructured,
  };
}
