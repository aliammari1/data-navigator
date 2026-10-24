"use client";

import { useEffect, useState } from "react";
import {
  type AgentContext,
  type AgentInsight,
  type AgentIntent,
  askAgent,
  computeRuleInsights,
  generateNarrative,
  loadAgentContext,
} from "@/features/telecom/lib/ai-agent";
import type { ColumnMapping } from "@/features/telecom/types";
import { useAI } from "@/platform/ai/provider";

export function useAiAgentPanel(
  table: string,
  mapping: ColumnMapping,
  dateFrom: string,
  dateTo: string,
  onIntent?: (intent: AgentIntent) => void,
) {
  const ai = useAI();
  const [ctx, setCtx] = useState<AgentContext | null>(null);
  const [insights, setInsights] = useState<AgentInsight[]>([]);
  const [narrative, setNarrative] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<{ text: string; intent: AgentIntent | null } | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const model = {
    loading: ai.progress.status === "loading",
    progress: ai.progress.status === "loading" ? (ai.progress.progress ?? 0) / 100 : 1,
    text: ai.progress.message ?? "",
    ready: ai.progress.status === "ready" || ai.progress.status === "inferring",
  };

  const buildContext = async (): Promise<AgentContext | null> => {
    setBusy(true);
    setError(null);
    try {
      const next = await loadAgentContext(table, mapping, dateFrom, dateTo);
      if (next) {
        setCtx(next);
        setInsights(computeRuleInsights(next));
      }
      return next;
    } catch {
      setError("Impossible de charger les données de cette période. Réessayez.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when report window changes
  useEffect(() => {
    setCtx(null);
    setInsights([]);
    setNarrative("");
    setAnswer(null);
    setError(null);
  }, [table, dateFrom, dateTo]);

  const loadModel = async () => {
    try {
      await ai.ensureReady();
    } catch (e) {
      console.error("[TelecomAgent] model warm failed", e);
      setError("Le modèle local n'a pas pu démarrer.");
    }
  };

  const runNarrative = async () => {
    const final = ctx ?? (await buildContext());
    if (!final) return;
    setBusy(true);
    try {
      const txt = await generateNarrative(final, model.ready ? ai.generate : undefined);
      setNarrative(txt);
    } catch {
      setError("Le résumé n'a pas pu être généré. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const submitQuestion = async (e: React.SubmitEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    const c = ctx ?? (await buildContext());
    if (!c) return;
    setChatBusy(true);
    setError(null);
    try {
      const ans = await askAgent(q.trim(), c, model.ready ? ai.generateStructured : undefined);
      setAnswer(ans);
      if (ans.intent) onIntent?.(ans.intent);
    } catch {
      setError("La réponse n'a pas pu être générée. Réessayez.");
    } finally {
      setChatBusy(false);
    }
  };

  return {
    ctx,
    insights,
    narrative,
    busy,
    model,
    q,
    setQ,
    answer,
    chatBusy,
    error,
    buildContext,
    loadModel,
    runNarrative,
    submitQuestion,
    dateFrom,
    dateTo,
  };
}
