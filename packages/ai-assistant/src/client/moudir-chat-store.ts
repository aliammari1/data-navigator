"use client";

// FACTS (GateGuard): the single renderer state surface for Moudir's chat.
//   Orchestrates the two Electron clients:
//     - chat-history-client (A1, SQLite chat.db): durable conversations +
//       messages, list/pin/search/rename/delete.
//     - chat-session-client (A2, live LlamaChatSession): streaming turns, the
//       grammar-enforced tool loop, titles, follow-ups, preload.
//   Consumers — moudir-chat-screen.tsx (status/canvas/shortcuts), message-list
//   (messages/parts/pendingScrollToMessageId), conversation-sidebar
//   (conversations/pin/rename/remove), chat-composer (send/cancel/followUps),
//   chat-search-palette (conversations projection), moudir-canvas
//   (canvasArtifact). The sidebar's open/closed boolean is intentionally NOT
//   here — it is view-local and lives in the screen's usePersistentState.
//
//   Message anatomy (the contract Phase-B UI renders):
//     - `content` is streaming markdown, rendered by streamdown.
//     - `parts` are structured, first-class message pieces:
//         tool          — run_sql / get_schema / profile_column, streamed live
//                         as a collapsible chip (code + result summary).
//         chart         — a make_chart tool event promoted to an inline chart.
//                         Spec only: chat-chart-artifact.tsx renders it with
//                         ECharts (echarts-for-react/lib/core + @/platform/viz,
//                         OffscreenChart when supported) via buildOption().
//                         The main process never touches a charting library.
//         citation      — parsed out of the model's trailing "Sources" block by
//                         parseCitations(); rendered as provenance chips.
//         clarification — a request_clarification tool event, rendered as a
//                         shadcn <Questionnaire/> instead of a wall of prose.
//     Both `content` and `parts` persist to chat.db as the message's `parts`
//     column so a reopened conversation restores the full rich thread.
//
//   Canvas: any part can be promoted to a MoudirArtifact and opened in the
//   side-pane via openCanvas(). Small artifacts stay inline by default — the
//   canvas is opt-in, for the ones the user iterates against across turns.
//
//   Persistence discipline: the UI thread (this store) and the model's KV
//   history are TWO records of the same conversation — chat.db rows rehydrate
//   both (openChatSession replays role+content into the session; getMessages
//   replays the rich parts into this store). Forking a thread (editAndResend /
//   regenerateLast) MUST dispose the session first so the KV cache cannot keep
//   replying from the truncated tail.

/**
 * Moudir chat store.
 *
 * One turn = runTurn(): stage the pair of messages, ensure the model session,
 * stream tokens + tool events, parse provenance, measure local-inference
 * throughput, persist both rows. Every failure path settles the assistant
 * bubble — an unsettled bubble is a permanent shimmer, so nothing that can
 * reject is allowed outside the try.
 */

import type { FileUIPart, SourceDocumentUIPart } from "ai";
import { create } from "zustand";
import {
  type ChatMessageRow,
  ChatModelUnavailableError,
  type ChatSessionRole,
  type ChatToolEvent,
  type ConversationMeta,
} from "../contracts/chat-types.js";
import type { OperationalScope } from "../contracts/operations-scope.js";
import { requireMoudirChatHostPort } from "../services/host.js";
import {
  getChatScope,
  isRevisionConflictError,
  OperationsChatCapabilityError,
  setChatScope,
} from "../services/operations-chat-client.js";
import { type CitationPart, parseCitations } from "./parse-citations.js";

export type { CitationPart };

/** File or source-document attachment staged on a user message. */
export type ChatAttachment =
  | (FileUIPart & { id: string })
  | (SourceDocumentUIPart & { id: string });

/** Humanize-free model file name: strips directories so absolute paths never leak. */
function basenameModel(model: string): string {
  return model.split(/[\\/]/).pop() ?? model;
}

function createId(prefix: string, size: number): string {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  const bytes = new Uint8Array(size);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < size; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let id = "";
  for (const byte of bytes) id += alphabet[byte % alphabet.length];
  return `${prefix}-${id}`;
}

function isSameLocalDay(timestampMs: number, referenceMs = Date.now()): boolean {
  const a = new Date(timestampMs);
  const b = new Date(referenceMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Returns true only when the user's message actually asks about data, metrics,
 * telecom reports, charts, or exports — prevents injecting raw analytics JSON
 * into casual greetings ("Hello", "Bonjour", "Merci") where small local models
 * would otherwise parrot internal context tags.
 */
function shouldAttachTelecomContext(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 12) return false;
  if (
    /^(bonjour|bonsoir|salut|coucou|hello|hi|hey|merci|ok|d'accord|super|parfait|ça va|comment vas[- ]tu|qui es[- ]tu|aide|help)[\s!?.]*$/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  return true;
}

const history = () => requireMoudirChatHostPort("chatHistory");
const session = () => requireMoudirChatHostPort("chatSession");
const environment = () => requireMoudirChatHostPort("environment");

const MODEL_REQUIRED_REASON =
  "Moudir a besoin d'un modèle IA hors-ligne. Sélectionnez un modèle ci-dessous puis cliquez sur Télécharger.";

function notifyModelMissing(interactive: boolean): void {
  const host = environment();
  const openDialog = (): void => {
    host.showModelRequiredDialog(MODEL_REQUIRED_REASON);
  };
  if (interactive) {
    openDialog();
    host.notify("warning", "Aucun modèle IA local prêt", {
      id: "moudir-model-missing",
      description: "Téléchargez un modèle hors-ligne pour envoyer un message à Moudir.",
    });
    return;
  }
  host.notify("info", "Aucun modèle IA local prêt", {
    id: "moudir-model-missing",
    description: "Téléchargez un modèle hors-ligne pour activer les réponses de Moudir.",
    action: {
      label: "Configurer",
      onClick: openDialog,
    },
  });
}

/* ── Message model ────────────────────────────────────────────────────────── */

type ChatRole = "user" | "assistant";

/** A tool invocation shown as a collapsible chip in the assistant message. */
export interface ToolPart {
  kind: "tool";
  name: string;
  params: unknown;
  resultSummary: string;
  result?: string;
  durationMs: number;
  /** Set when the tool itself failed — the chip renders a Réessayer action. */
  failed?: boolean;
}

/**
 * Local presentation-only overrides applied to a `ChartPart` without
 * re-running SQL or invoking the language model.
 */
export interface ChartPresentationPatch {
  chartType?: string;
  title?: string;
  sort?: "asc" | "desc";
  limit?: number;
  showValues?: boolean;
  showLegend?: boolean;
  colorScheme?: string;
}

/**
 * Interactive chart selection staged above the composer for the next turn.
 */
export interface PendingChartSelection {
  resultId: string;
  fieldId: string;
  value: string;
  action: "comparer" | "decomposer" | "expliquer" | "voir-calcul";
}

/**
 * A make_chart tool event promoted to an inline chart artifact. Renderer-
 * agnostic spec: chat-chart-artifact.tsx turns this into an EChartsOption via
 * buildOption(). `datasetId` lets the canvas re-query without another model turn.
 */
export interface ChartPart {
  kind: "chart";
  chartType: string;
  x: string;
  y: string;
  aggregate: string;
  title: string;
  datasetId: string | null;
  limit?: number;
  sort?: "asc" | "desc";
  /**
   * Inline rows for synthetic charts (no dataset): each row maps the x field
   * to a label and the y field to a number. Present only when the model
   * supplied its own data.
   */
  rows?: Record<string, unknown>[];
  /** Provenance of the chart's underlying data (backward-compatible). */
  sourceKind?: "verified-result" | "legacy-dataset" | "explicit-synthetic";
  /** Persisted `VerifiedResult` id when backed by a verified result. */
  resultId?: string;
  /** Local presentation overrides applied without re-querying. */
  presentation?: ChartPresentationPatch;
}

/** Synthetic {label, value} pairs → rows keyed on the chart's x/y fields. */
export function chartDataToRows(
  x: string,
  y: string,
  data: unknown,
): Record<string, unknown>[] | undefined {
  if (!Array.isArray(data)) return undefined;
  const rows: Record<string, unknown>[] = [];
  for (const item of data.slice(0, 50)) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    const label = rec.label;
    const value = rec.value;
    if ((typeof label !== "string" && typeof label !== "number") || typeof value !== "number") {
      continue;
    }
    rows.push({ [x || "label"]: label, [y || "value"]: value });
  }
  return rows.length > 0 ? rows : undefined;
}

/**
 * The model asked for a missing input instead of guessing. Rendered as a
 * shadcn <Questionnaire/>; answering it calls answerClarification().
 */
export interface ClarificationPart {
  kind: "clarification";
  question: string;
  options: string[];
  /** Set once answered so a reopened conversation doesn't re-prompt. */
  answer?: string;
  /** Whether multi-selection of options is enabled. */
  multiSelect?: boolean;
}

type MessagePart = ToolPart | ChartPart | CitationPart | ClarificationPart;
type TimelineBlock = { kind: "text" | "reasoning"; text: string } | { kind: "part"; index: number };

/** Local-inference telemetry for one turn. Approximate by design. */
export interface TurnMetrics {
  /** ms from send to the first streamed token. */
  firstTokenMs: number;
  /** ms for the whole turn. */
  durationMs: number;
  /** Rough tokens/second, estimated from characters (~4 chars ≈ 1 token). */
  tokensPerSecond: number;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  parts: MessagePart[];
  timeline?: TimelineBlock[];
  /** Optional attachments (images, files, documents) attached to this message. */
  attachments?: ChatAttachment[];
  /** streaming → tokens arriving; done → settled; error → failed turn. */
  status: "streaming" | "done" | "error";
  error?: string;
  createdAt: number;
  /** Captured from a regenerate so the bubble can show a word-level diff. */
  previousContent?: string;
  /** Which dataset this turn was scoped to — shown in the bubble's footer. */
  datasetId?: string | null;
  /** Present on settled assistant turns. */
  metrics?: TurnMetrics;
  /** Streamed/saved model reasoning kept separate from the final answer prose. */
  reasoning?: string;
  /** Model file or identifier that generated this response. */
  model?: string;
}

export const CHAT_CONTEXT_MAX_TOKENS = 4096;

/**
 * Approximate token usage for a thread of messages (~3.8 characters per token,
 * including structured tool params and summaries).
 */
export function estimateUsedTokens(messages: ChatMessage[], systemPromptLength = 800): number {
  let charCount = systemPromptLength;
  for (const m of messages) {
    charCount += m.content.length;
    if (m.parts && m.parts.length > 0) {
      charCount += JSON.stringify(m.parts).length;
    }
  }
  return Math.ceil(charCount / 3.8);
}

/* ── Canvas artifacts ─────────────────────────────────────────────────────── */

/**
 * A part promoted into the side-pane. Kept structurally separate from
 * MessagePart so the canvas can be rendered in a popout window later without
 * dragging the message model along.
 */
export type MoudirArtifact =
  | {
      kind: "chart";
      title: string;
      chartType: string;
      x: string;
      y: string;
      aggregate: string;
      datasetId: string | null;
      limit?: number;
      sort?: "asc" | "desc";
      confidence?: number;
      rows?: Record<string, unknown>[];
    }
  | { kind: "sql"; title: string; query: string; dataset: string | null }
  | { kind: "table"; title: string; columns: string[]; rows: unknown[][]; truncatedAt?: number }
  | { kind: "metric"; title: string; value: string; delta?: string; basis: string }
  | {
      kind: "clarification";
      title: string;
      question: string;
      options: string[];
      answer?: string;
      multiSelect?: boolean;
    }
  | {
      kind: "document";
      title: string;
      fileId?: string;
      exportId?: string;
      format?: "pdf" | "pptx" | "docx" | "xlsx" | "md" | "html" | "report" | "csv";
    }
  | {
      kind: "workspace";
      title: string;
    };

export interface ActiveFilter {
  field: string;
  value: string | number;
  label?: string;
  datasetId?: string | null;
}

/* ── Persisted shape ──────────────────────────────────────────────────────── */

interface PersistedParts {
  parts: MessagePart[];
  timeline?: TimelineBlock[];
  attachments?: ChatAttachment[];
  metrics?: TurnMetrics;
  datasetId?: string | null;
  model?: string;
}

/* ── Store contract ───────────────────────────────────────────────────────── */

/**
 * "loading-model" covers openChatSession (weights staging + KV rehydrate) —
 * the screen shows "Chargement du modèle…" for it. "error" is a turn-level
 * failure the screen surfaces as "Réponse interrompue · Reprendre"; a user
 * cancel settles to "idle", never "error".
 */
export type ChatStatus = "idle" | "loading-model" | "streaming" | "error";

interface MoudirChatState {
  conversations: ConversationMeta[];
  activeId: string | null;
  messages: ChatMessage[];
  timelineMode: "compact" | "all" | "zen";
  cycleTimelineMode(): void;
  /** Follow-up chips for the latest assistant turn. */
  followUps: string[];
  status: ChatStatus;
  searchTerm: string;
  loadingConversation: boolean;

  /** Open in the canvas side-pane; null = no canvas, no panel group mounted. */
  canvasArtifact: MoudirArtifact | null;
  /** Set by the search palette so message-list can scroll to the hit. */
  pendingScrollToMessageId: string | null;
  /** Pending question passed from another window or button, awaiting pickup by MoudirChatScreen. */
  pendingPrompt: string | null;
  /** Transient user-facing notice (blocked action, tool failure). */
  lastNotice: string | null;

  setPendingPrompt(prompt: string | null): void;
  consumePendingPrompt(): string | null;
  refreshConversations(search?: string): Promise<void>;
  setSearchTerm(term: string): void;
  newConversation(datasetId?: string | null, model?: string | null): Promise<string | null>;
  openConversation(id: string): Promise<void>;
  send(
    text: string,
    ctx?: {
      datasetId?: string | null;
      model?: string | null;
      attachments?: ChatAttachment[];
    },
  ): Promise<void>;
  cancel(): void;
  retryLast(): Promise<void>;
  regenerateLast(): Promise<void>;
  editAndResend(messageId: string, text: string): Promise<void>;
  answerClarification(messageId: string, question: string, answer: string): Promise<void>;
  pin(id: string, pinned: boolean): Promise<void>;
  rename(id: string, title: string): Promise<void>;
  remove(id: string): Promise<void>;
  setModel(id: string, model: string | null): Promise<void>;

  openCanvas(artifact: MoudirArtifact): void;
  closeCanvas(): void;
  consumePendingScroll(): string | null;
  notify(message: string | null): void;
  compactConversation(): Promise<void>;

  activeFilters: ActiveFilter[];
  addFilter(filter: ActiveFilter): void;
  removeFilter(field: string): void;
  clearFilters(): void;

  scopeRevision: number;
  conversationScope: OperationalScope | null;
  scopeStatus: "idle" | "loading" | "saving" | "conflict" | "unavailable";
  pendingSelection: PendingChartSelection | null;
  setPendingSelection(selection: PendingChartSelection | null): void;
  loadConversationScope(conversationId: string): Promise<void>;
  setConversationScope(
    conversationId: string,
    patch: Partial<OperationalScope>,
  ): Promise<{ ok: boolean; conflict?: boolean }>;
  applyChartPresentation(
    messageId: string,
    partIndex: number,
    presentation: ChartPresentationPatch,
  ): void;
}

/* ── Constants ────────────────────────────────────────────────────────────── */

const UNTITLED = "Nouvelle conversation";
const SYSTEM_PROMPT_NS = "moudir";
const SYSTEM_PROMPT_KEY = "systemPrompt";
/** Keystroke-to-IPC debounce for conversation search. */
const SEARCH_DEBOUNCE_MS = 180;

/**
 * Default persona; the renderer overrides this once the settings IPC has
 * delivered the user-customized prompt.
 */
const DEFAULT_SYSTEM_PROMPT =
  "Tu es Moudir, un analyste de données francophone. Réponds avec précision et concision à la demande. " +
  "Charge la compétence pertinente à la demande, puis seulement ses références utiles. Utilise les outils pour calculer, trier et vérifier les données. " +
  "Distingue volume, montant et taux, et conserve la période et les unités des sources. Une définition métier manquante appelle une clarification ciblée. " +
  "Pour afficher un graphique, appelle make_chart ; pour créer un document, appelle export_document. " +
  "Termine les réponses chiffrées par Sources, avec uniquement les sources effectivement consultées : [table], [dataset], [column] ou [query].";

let cachedSystemPrompt: string | null = null;

/**
 * Read the user-customized prompt and cache it — the chat path is hit on every
 * turn, so we don't pay the IPC round-trip on each send.
 */
export async function loadMoudirSystemPrompt(): Promise<string> {
  const setting = await environment().readSetting(SYSTEM_PROMPT_NS, SYSTEM_PROMPT_KEY);
  cachedSystemPrompt =
    typeof setting === "string" && setting.trim().length > 0 ? setting : DEFAULT_SYSTEM_PROMPT;
  return cachedSystemPrompt;
}

function getMoudirSystemPrompt(): string {
  return cachedSystemPrompt ?? DEFAULT_SYSTEM_PROMPT;
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return createId(prefix, 16);
}

/** Rebuild the rich UI message from a persisted chat.db row (content + parts). */
function messageFromRow(row: ChatMessageRow): ChatMessage | null {
  if (row.role === "tool") return null; // tool rows fold into the assistant turn
  const persisted = (row.parts ?? null) as PersistedParts | null;
  return {
    id: `m-${row.id}`,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    parts: Array.isArray(persisted?.parts) ? persisted.parts : [],
    timeline: Array.isArray(persisted?.timeline) ? persisted.timeline : undefined,
    attachments: Array.isArray(persisted?.attachments) ? persisted.attachments : undefined,
    status: "done",
    createdAt: row.createdAt,
    metrics: persisted?.metrics,
    datasetId: persisted?.datasetId ?? null,
    model: persisted?.model,
  };
}

/** A make_chart tool event carries its spec in params — promote it to a ChartPart. */
function chartPartFrom(event: ChatToolEvent, datasetId: string | null): ChartPart | null {
  if (event.name !== "make_chart" || event.failed || event.resultSummary.startsWith("Erreur"))
    return null;
  const p = (event.params ?? {}) as Record<string, unknown>;
  const x = String(p.x ?? "");
  const y = String(p.y ?? "");
  return {
    kind: "chart",
    chartType: String(p.chart_type ?? "bar"),
    x,
    y,
    aggregate: String(p.aggregate ?? "none"),
    title: String(p.title ?? "Graphique"),
    datasetId,
    rows: chartDataToRows(x, y, p.data),
    limit:
      typeof p.limit === "number" && Number.isInteger(p.limit) && p.limit >= 1 && p.limit <= 500
        ? p.limit
        : undefined,
    sort: p.sort === "asc" || p.sort === "desc" ? p.sort : undefined,
  };
}

/** request_clarification → a Questionnaire part instead of a guessed answer. */
function clarificationPartFrom(event: ChatToolEvent): ClarificationPart | null {
  if (
    event.name !== "request_clarification" ||
    event.failed ||
    event.resultSummary.startsWith("Erreur")
  )
    return null;
  const p = (event.params ?? {}) as Record<string, unknown>;
  const options = Array.isArray(p.options) ? p.options.map((o) => String(o)) : [];
  const question = String(p.question ?? "Précise ta demande.");
  const multiSelect = Boolean(p.multiSelect || p.multiple);
  return {
    kind: "clarification",
    question,
    options: options.slice(0, 8),
    multiSelect,
  };
}

/** ~4 chars per token is close enough for a throughput chip; label it approximate in UI. */
function estimateMetrics(chars: number, firstTokenMs: number, durationMs: number): TurnMetrics {
  const seconds = Math.max(durationMs - firstTokenMs, 1) / 1000;
  return {
    firstTokenMs: Math.round(firstTokenMs),
    durationMs: Math.round(durationMs),
    tokensPerSecond: Math.round(chars / 4 / seconds),
  };
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** The abort-safe controller for the in-flight turn. Module scope (not serializable). */
let activeChatController: AbortController | null = null;
let activeTurn: { conversationId: string; promise: Promise<void> } | null = null;
/** Debounce timer for search — one IPC per pause, not one per keystroke. */
let searchTimer: ReturnType<typeof setTimeout> | null = null;

/* ── Store ────────────────────────────────────────────────────────────────── */

export const useMoudirChatStore = create<MoudirChatState>((set, get) => {
  /** Drive one assistant turn: stream tokens/tools, persist both messages. */
  async function runTurn(
    conversationId: string,
    userText: string,
    ctx?: {
      datasetId?: string | null;
      model?: string | null;
      attachments?: ChatAttachment[];
    },
  ): Promise<void> {
    const datasetId = ctx?.datasetId ?? environment().resolveDefaultDatasetId();
    const attachments =
      ctx?.attachments && ctx.attachments.length > 0 ? ctx.attachments : undefined;

    // Automatic context compaction: when conversation exceeds 75% of token budget,
    // condense older turns into an executive summary so long chats never overflow or fail.
    const currentMessages = get().messages;
    if (
      currentMessages.length >= 4 &&
      estimateUsedTokens(currentMessages) / CHAT_CONTEXT_MAX_TOKENS > 0.75
    ) {
      await get()
        .compactConversation()
        .catch(() => {});
    }

    const userMsg: ChatMessage = {
      id: newId("u"),
      role: "user",
      content: userText,
      parts: [],
      attachments,
      status: "done",
      createdAt: Date.now(),
      datasetId,
    };
    const assistantMsg: ChatMessage = {
      id: newId("a"),
      role: "assistant",
      content: "",
      parts: [],
      status: "streaming",
      createdAt: Date.now(),
      datasetId,
    };

    set((s) => ({
      messages: [...s.messages, userMsg, assistantMsg],
      // Model session first — the screen shows "Chargement du modèle…" for this.
      status: "loading-model",
      followUps: [],
      lastNotice: null,
    }));

    const controller = new AbortController();
    activeChatController = controller;

    const patchAssistant = (patch: Partial<ChatMessage>) =>
      set((s) => ({
        messages: s.messages.map((m) => (m.id === assistantMsg.id ? { ...m, ...patch } : m)),
      }));

    let streamed = "";
    let streamedReasoning = "";
    const collectedParts: MessagePart[] = [];
    const timeline: TimelineBlock[] = [];
    const appendTimelineText = (kind: "text" | "reasoning", text: string) => {
      const last = timeline.at(-1);
      if (last && last.kind === kind) last.text += text;
      else timeline.push({ kind, text });
      patchAssistant({ timeline: [...timeline] });
    };
    const pendingCalls = new Map<string, number>();
    const completedCalls = new Set<string>();
    const completedWithoutId = new Map<string, number>();
    let toolEventsFinalized = false;
    const eventKey = (event: ChatToolEvent) =>
      JSON.stringify([
        event.name,
        event.params,
        event.resultSummary,
        event.durationMs,
        event.failed,
      ]);
    const collectTool = (event: ChatToolEvent) => {
      if (toolEventsFinalized) return;
      if (event.started) {
        const existingIdx = event.callId ? pendingCalls.get(event.callId) : undefined;
        const pendingPart: ToolPart = {
          kind: "tool",
          name: event.name,
          params: event.params,
          resultSummary: "",
          durationMs: 0,
          failed: false,
        };
        if (existingIdx !== undefined && existingIdx >= 0) {
          collectedParts[existingIdx] = pendingPart;
        } else {
          const index = collectedParts.push(pendingPart) - 1;
          timeline.push({ kind: "part", index });
          if (event.callId) pendingCalls.set(event.callId, index);
        }
      } else {
        if (event.callId && completedCalls.has(event.callId)) return;
        // Sync active dataset in UI when the model switches dataset via select_dataset.
        if (event.name === "select_dataset" && !event.failed && event.resultSummary) {
          try {
            const parsed = JSON.parse(event.resultSummary) as { datasetId?: string };
            if (parsed.datasetId) {
              environment().setActiveDataset(parsed.datasetId);
            }
          } catch {
            // Non-JSON summary — ignore.
          }
        }
        // Generate & place Office/PDF document on the Desktop shell when Moudir calls export_document.
        if (event.name === "export_document" && !event.failed) {
          const rec =
            event.params && typeof event.params === "object"
              ? (event.params as Record<string, unknown>)
              : null;
          const fmt = rec?.format;
          const title = typeof rec?.title === "string" ? rec.title : undefined;
          const content = typeof rec?.content === "string" ? rec.content : "";
          if (
            (fmt === "pdf" || fmt === "pptx" || fmt === "docx" || fmt === "xlsx") &&
            content.trim().length > 0
          ) {
            void import("../export/moudir-office-exporter.js")
              .then(({ exportMoudirToOffice }) =>
                exportMoudirToOffice({ format: fmt, customTitle: title, text: content }),
              )
              .catch((err) => {
                console.warn("[moudir] export_document failed:", err);
              });
          }
        }
        const artifact = chartPartFrom(event, datasetId) ?? clarificationPartFrom(event);
        const part: ToolPart = {
          kind: "tool",
          name: event.name,
          params: event.params,
          resultSummary: event.resultSummary,
          result: event.result,
          durationMs: event.durationMs,
          failed: event.failed ?? event.resultSummary.startsWith("Erreur"),
        };
        const pendingIdx = event.callId
          ? pendingCalls.get(event.callId)
          : collectedParts.findIndex(
              (p) => p.kind === "tool" && p.name === event.name && p.resultSummary === "",
            );
        if (pendingIdx !== undefined && pendingIdx >= 0) collectedParts[pendingIdx] = part;
        else {
          const index = collectedParts.push(part) - 1;
          timeline.push({ kind: "part", index });
        }
        if (artifact) {
          const index = collectedParts.push(artifact) - 1;
          timeline.push({ kind: "part", index });
        }
        if (event.callId) {
          pendingCalls.delete(event.callId);
          completedCalls.add(event.callId);
        } else {
          const key = eventKey(event);
          completedWithoutId.set(key, (completedWithoutId.get(key) ?? 0) + 1);
        }
      }
      patchAssistant({ parts: [...collectedParts], timeline: [...timeline] });
    };
    const startedAt = now();
    let firstTokenAt: number | null = null;
    let settledAsError = false;

    try {
      // Ensure the model session exists (rehydrates KV on a reopened
      // conversation). MUST stay inside this try: a rejection here (e.g. no
      // GGUF weights staged — see llama-service.ts's ensureModel) previously
      // propagated as an unhandled rejection out of runTurn(), skipping the
      // catch/finally below entirely and leaving assistantMsg permanently
      // stuck at status "streaming" (the "Moudir réfléchit…" shimmer never
      // resolves) instead of settling into a graceful error bubble.
      // Retry / edit / resume paths carry no model in ctx — fall back to the
      // conversation's pinned model so they never hit the default-model
      // fallback (and its download dialog) mid-thread.
      // Load precomputed telecom report analytics only for analytical prompts
      // as turn-scoped evidence, retrieved by section through a runtime tool.
      const telecomContext = shouldAttachTelecomContext(userText)
        ? await requireMoudirChatHostPort("reportContext").loadReportContext(datasetId)
        : null;
      const systemPrompt = getMoudirSystemPrompt();

      const storedModel = get().conversations.find((c) => c.id === conversationId)?.model;
      const modelFile = ctx?.model ?? (storedModel ? basenameModel(storedModel) : undefined);
      const openResult = await session().openSession({
        conversationId,
        modelFile,
        systemPrompt,
        history: get()
          .messages.filter((m) => m.id !== assistantMsg.id && m.id !== userMsg.id)
          .map((m) => ({ role: m.role, content: m.content })),
      });
      const activeModel = openResult?.model;

      set({ status: "streaming" });

      // Awaited, not fire-and-forget: two unawaited appends race and can land
      // the assistant row before the user row on a fast turn.
      await history().appendMessage({
        conversationId,
        role: "user",
        content: userText,
        parts:
          attachments || datasetId
            ? ({ parts: [], attachments, datasetId } as PersistedParts)
            : undefined,
      });

      let promptText = userText;
      if (attachments && attachments.length > 0) {
        const attachmentSummary = attachments
          .map((a) => {
            const name = a.filename || "Fichier";
            const type = a.mediaType || "inconnu";
            return `- [Fichier: ${name} (${type})]`;
          })
          .join("\n");
        promptText = `${userText}\n\n[Pièces jointes fournies par l'utilisateur :\n${attachmentSummary}]`;
      }

      const result = await session().sendPrompt({
        conversationId,
        text: promptText,
        datasetId,
        reportContext: telecomContext,
        signal: controller.signal,
        onToken: (chunk) => {
          if (firstTokenAt === null) firstTokenAt = now();
          streamed += chunk;
          appendTimelineText("text", chunk);
          patchAssistant({ content: streamed, model: activeModel });
        },
        onReasoning: (chunk) => {
          if (firstTokenAt === null) firstTokenAt = now();
          streamedReasoning += chunk;
          appendTimelineText("reasoning", chunk);
          patchAssistant({ reasoning: streamedReasoning, model: activeModel });
        },
        onTool: collectTool,
      });

      // Tauri listeners register asynchronously, so a fast tool can finish
      // before the subscription is ready. Reconcile the authoritative result.
      const remainingStreamedEvents = new Map(completedWithoutId);
      for (const event of result.toolEvents) {
        if (event.callId && completedCalls.has(event.callId)) continue;
        if (!event.callId) {
          const key = eventKey(event);
          const seen = remainingStreamedEvents.get(key) ?? 0;
          if (seen > 0) {
            remainingStreamedEvents.set(key, seen - 1);
            continue;
          }
        }
        collectTool(event);
      }
      toolEventsFinalized = true;

      if (result.text && !streamed.endsWith(result.text)) {
        appendTimelineText("text", result.text);
      }

      const { content: finalContent, citations } = parseCitations(result.text || streamed);
      const finalParts = [...collectedParts, ...citations];
      const metrics = estimateMetrics(
        finalContent.length,
        (firstTokenAt ?? startedAt) - startedAt,
        now() - startedAt,
      );

      patchAssistant({
        content: finalContent,
        reasoning: streamedReasoning.trim() || undefined,
        parts: finalParts,
        timeline: [...timeline],
        status: "done",
        metrics,
        model: activeModel,
      });

      await history().appendMessage({
        conversationId,
        role: "assistant",
        content: finalContent,
        parts: {
          parts: finalParts,
          timeline: [...timeline],
          metrics,
          datasetId,
          model: activeModel,
        } satisfies PersistedParts,
      });

      // A turn sent with a different model re-pins the conversation, so the
      // next open restores it and the thread shows a model separator.
      const turnedModel = activeModel ? basenameModel(activeModel) : null;
      const knownModel = get().conversations.find((c) => c.id === conversationId)?.model;
      const knownNorm = knownModel ? basenameModel(knownModel) : null;
      if (turnedModel && turnedModel !== knownNorm) {
        void get().setModel(conversationId, turnedModel);
      }

      // Title an untitled conversation from its first exchange; suggest next steps.
      const conv = get().conversations.find((c) => c.id === conversationId);
      if (conv && conv.title === UNTITLED) {
        void session()
          .generateTitle(conversationId)
          .then((title) => {
            if (title) void get().rename(conversationId, title);
          })
          .catch((error: unknown) => {
            console.warn("[moudir] title generation failed:", error);
          });
      }
      void session()
        .suggestFollowUps(conversationId)
        .then((followUps) => {
          if (get().activeId === conversationId) set({ followUps });
        })
        .catch((error: unknown) => {
          console.warn("[moudir] follow-up suggestion failed:", error);
        });
    } catch (error) {
      if (error instanceof ChatModelUnavailableError) {
        notifyModelMissing(true);
        patchAssistant({
          status: "error",
          content: streamed,
          error:
            "Modèle requis — téléchargez un modèle hors-ligne pour envoyer un message à Moudir.",
        });
        settledAsError = true;
        return;
      }

      // A user cancel is not a failure: keep whatever streamed and settle idle.
      const aborted = error instanceof Error && error.name === "AbortError";
      settledAsError = !aborted;
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (!aborted) {
        environment().notify("error", "La réponse de Moudir a échoué", {
          id: "moudir-send-error",
          description: errorMessage,
        });
      }
      patchAssistant({
        status: aborted && streamed ? "done" : "error",
        content: streamed,
        error: aborted ? undefined : errorMessage,
      });

      if (streamed) {
        try {
          await history().appendMessage({
            conversationId,
            role: "assistant",
            content: streamed,
            parts: {
              parts: collectedParts,
              timeline: [...timeline],
              datasetId,
            } satisfies PersistedParts,
          });
        } catch (persistError) {
          console.warn("[moudir] failed to save partial response:", persistError);
        }
      }
    } finally {
      if (activeChatController === controller) activeChatController = null;
      set({ status: settledAsError ? "error" : "idle" });
      void get().refreshConversations(get().searchTerm);
    }
  }

  async function trackedRunTurn(
    conversationId: string,
    prompt: string,
    ctx?: Parameters<typeof runTurn>[2],
  ): Promise<void> {
    const entry = { conversationId, promise: runTurn(conversationId, prompt, ctx) };
    activeTurn = entry;
    try {
      await entry.promise;
    } finally {
      if (activeTurn === entry) activeTurn = null;
    }
  }

  /**
   * Fork the thread: truncate the UI messages AND drop the model session, so
   * the KV cache can't keep answering from the tail we just removed.
   */
  async function forkAndRun(
    conversationId: string,
    messages: ChatMessage[],
    prompt: string,
    ctx?: {
      datasetId?: string | null;
      model?: string | null;
      attachments?: ChatAttachment[];
    },
  ): Promise<void> {
    set({ messages, followUps: [], canvasArtifact: null });
    await session()
      .disposeSession(conversationId)
      .catch(() => {
        /* no live session — nothing to drop */
      });
    await trackedRunTurn(conversationId, prompt, ctx);
  }

  return {
    conversations: [],
    timelineMode: "compact",
    cycleTimelineMode: () =>
      set((s) => ({
        timelineMode:
          s.timelineMode === "compact" ? "all" : s.timelineMode === "all" ? "zen" : "compact",
      })),
    activeId: null,
    messages: [],
    followUps: [],
    status: "idle",
    searchTerm: "",
    loadingConversation: false,
    canvasArtifact: null,
    pendingScrollToMessageId: null,
    pendingPrompt: null,
    lastNotice: null,
    activeFilters: [],
    scopeRevision: 0,
    conversationScope: null,
    scopeStatus: "idle",
    pendingSelection: null,

    setPendingPrompt(prompt) {
      set({ pendingPrompt: prompt });
    },

    consumePendingPrompt() {
      const p = get().pendingPrompt;
      if (p) set({ pendingPrompt: null });
      return p;
    },

    async refreshConversations(search) {
      const conversations = await history().listConversations({
        search: (search ?? get().searchTerm) || undefined,
      });
      set({ conversations });
    },

    setSearchTerm(term) {
      set({ searchTerm: term });
      // Debounced: the previous version fired one SQLite IPC per keystroke.
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        searchTimer = null;
        if (get().searchTerm === term) void get().refreshConversations(term);
      }, SEARCH_DEBOUNCE_MS);
    },

    async newConversation(datasetId, model) {
      const state = get();

      // 1. If the currently active conversation exists and has no messages, reuse it.
      if (state.activeId && state.messages.length === 0) {
        return state.activeId;
      }

      // 2. Only reuse an existing empty conversation if it was created today —
      // never jump the user back into an old empty thread from "7 derniers jours".
      const existingEmptyToday = state.conversations.find((c) => {
        const isEmpty =
          c.id === state.activeId ? state.messages.length === 0 : c.messageCount === 0;
        return isEmpty && isSameLocalDay(c.updatedAt ?? c.createdAt);
      });

      if (existingEmptyToday) {
        if (state.activeId !== existingEmptyToday.id) {
          await get().openConversation(existingEmptyToday.id);
        }
        return existingEmptyToday.id;
      }

      const id = newId("conv");
      const meta = await history().createConversation({ id, title: UNTITLED, datasetId, model });
      if (!meta) return null;
      set((s) => ({
        conversations: [meta, ...s.conversations],
        activeId: id,
        messages: [],
        followUps: [],
        canvasArtifact: null,
        pendingScrollToMessageId: null,
        activeFilters: [],
        scopeRevision: 0,
        conversationScope: null,
        scopeStatus: "idle",
        pendingSelection: null,
        status: s.status === "error" ? "idle" : s.status,
      }));
      return id;
    },

    async openConversation(id) {
      // Switching mid-stream would orphan the in-flight turn. Say so instead of
      // failing silently — the search palette's jump depends on this feedback.
      if (activeChatController) {
        set({ lastNotice: "Réponse en cours — arrête-la avant de changer de conversation." });
        return;
      }
      if (get().activeId === id && get().messages.length > 0) return;

      set({
        activeId: id,
        loadingConversation: true,
        messages: [],
        followUps: [],
        canvasArtifact: null,
        activeFilters: [],
        pendingSelection: null,
        status: "idle",
        lastNotice: null,
      });

      const rows = await history().getMessages(id);
      const messages = rows.map(messageFromRow).filter((m): m is ChatMessage => m !== null);
      set({ messages, loadingConversation: false });
      void get().loadConversationScope(id);

      const chatHistory = rows
        .filter(
          (r): r is typeof r & { role: ChatSessionRole } =>
            r.role === "user" || r.role === "assistant" || r.role === "tool",
        )
        .map((r) => ({
          role: r.role,
          content: r.content,
          parts: r.parts,
        }));

      // Restore the conversation's own model (legacy rows may hold an
      // absolute path — normalize to the bare file name main expects).
      const storedModel = get().conversations.find((c) => c.id === id)?.model;
      const pinnedModel = storedModel ? basenameModel(storedModel) : undefined;

      session()
        .openSession({
          conversationId: id,
          modelFile: pinnedModel,
          systemPrompt: getMoudirSystemPrompt(),
          history: chatHistory,
        })
        .then((res) => {
          // Pin the resolved model so the next open restores it directly.
          const resolved = res?.model ? basenameModel(res.model) : undefined;
          if (resolved && resolved !== pinnedModel) void get().setModel(id, resolved);
        })
        .catch((error: unknown) => {
          if (error instanceof ChatModelUnavailableError) {
            notifyModelMissing(false);
            return;
          }
          const message = error instanceof Error ? error.message : String(error);
          environment().notify("error", "Session Moudir indisponible", {
            id: "moudir-session-rehydrate-error",
            description: message,
          });
          if (typeof console !== "undefined") {
            console.warn("[moudir] openChatSession rehydration failed:", message);
          }
        });
    },

    async send(text, ctx) {
      const trimmed = text.trim();
      if (!trimmed || get().status === "streaming" || get().status === "loading-model") return;

      let id = get().activeId;
      if (!id) id = await get().newConversation(ctx?.datasetId, ctx?.model);
      if (!id) {
        throw new Error("Impossible de créer la conversation (application de bureau requise).");
      }
      await trackedRunTurn(id, trimmed, ctx);
    },

    cancel() {
      // Don't null the controller here — runTurn's finally does it, and clearing
      // it early made that ownership check fail.
      activeChatController?.abort();
    },

    /** "Réponse interrompue · Reprendre" — re-run the last user turn verbatim. */
    async retryLast() {
      const { messages, activeId, status } = get();
      if (!activeId || status === "streaming" || status === "loading-model") return;

      const lastUserIdx = messages.map((m) => m.role).lastIndexOf("user");
      if (lastUserIdx === -1) return;
      const lastUser = messages[lastUserIdx];

      await forkAndRun(activeId, messages.slice(0, lastUserIdx), lastUser.content, {
        datasetId: lastUser.datasetId ?? null,
        attachments: lastUser.attachments,
      });
    },

    async regenerateLast() {
      const { messages, activeId, status } = get();
      if (!activeId || status === "streaming" || status === "loading-model") return;

      const lastUserIdx = messages.map((m) => m.role).lastIndexOf("user");
      if (lastUserIdx === -1) return;
      const lastUser = messages[lastUserIdx];

      // The old version looked for the assistant AFTER the user turn but then
      // mapped over the slice BEFORE it, so previousContent was never set and
      // the word-level diff never had anything to compare. Capture the reply
      // being replaced, then carry it onto the retry.
      const replaced = messages.slice(lastUserIdx + 1).find((m) => m.role === "assistant");
      const previousContent =
        replaced && replaced.content.trim().length > 0 ? replaced.content : undefined;

      set({ messages: messages.slice(0, lastUserIdx) });
      await session()
        .disposeSession(activeId)
        .catch(() => {});
      await trackedRunTurn(activeId, lastUser.content, {
        datasetId: lastUser.datasetId ?? null,
        attachments: lastUser.attachments,
      });

      if (previousContent) {
        set((s) => {
          const lastAssistant = [...s.messages].reverse().find((m) => m.role === "assistant");
          if (!lastAssistant) return s;
          return {
            messages: s.messages.map((m) =>
              m.id === lastAssistant.id ? { ...m, previousContent } : m,
            ),
          };
        });
      }
    },

    async editAndResend(messageId, text) {
      const { messages, activeId, status } = get();
      if (!activeId || status === "streaming" || status === "loading-model") return;
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      // Truncate at the edited message and re-run from the new text (implicit fork).
      await forkAndRun(activeId, messages.slice(0, idx), text.trim(), {
        datasetId: messages[idx].datasetId ?? null,
        attachments: messages[idx].attachments,
      });
    },

    /**
     * The user answered a <Questionnaire/>. Record the choice on the part so a
     * reopened conversation doesn't re-prompt, then send it as the next turn.
     */
    async answerClarification(messageId, question, answer) {
      const { activeId } = get();
      if (!activeId) return;

      set((s) => ({
        messages: s.messages.map((m) =>
          m.id !== messageId
            ? m
            : {
                ...m,
                parts: m.parts.map((p) =>
                  p.kind === "clarification" && p.question === question ? { ...p, answer } : p,
                ),
              },
        ),
      }));

      const datasetId = get().messages.find((m) => m.id === messageId)?.datasetId ?? null;
      await trackedRunTurn(activeId, answer, { datasetId });
    },

    async pin(id, pinned) {
      await history().setConversationPinned(id, pinned);
      await get().refreshConversations();
    },

    async rename(id, title) {
      await history().renameConversation(id, title);
      set((s) => ({
        conversations: s.conversations.map((c) => (c.id === id ? { ...c, title } : c)),
      }));
    },

    async setModel(id, model) {
      await history().setConversationModel(id, model);
      set((s) => ({
        conversations: s.conversations.map((c) => (c.id === id ? { ...c, model } : c)),
      }));
    },

    async remove(id) {
      // Deleting the conversation that's mid-stream must stop the stream first,
      // or tokens keep arriving for rows that no longer exist.
      if (activeTurn?.conversationId === id) {
        activeChatController?.abort();
        await activeTurn.promise;
      }

      await history().deleteConversation(id);
      void session().disposeSession(id);

      set((s) => {
        const stillActive = s.activeId === id ? null : s.activeId;
        return {
          conversations: s.conversations.filter((c) => c.id !== id),
          activeId: stillActive,
          messages: stillActive ? s.messages : [],
          followUps: stillActive ? s.followUps : [],
          canvasArtifact: stillActive ? s.canvasArtifact : null,
        };
      });
    },

    openCanvas(artifact) {
      set({ canvasArtifact: artifact });
    },

    closeCanvas() {
      set({ canvasArtifact: null });
    },

    consumePendingScroll() {
      const id = get().pendingScrollToMessageId;
      if (id) set({ pendingScrollToMessageId: null });
      return id;
    },

    notify(message) {
      set({ lastNotice: message });
    },

    async compactConversation() {
      const { activeId, messages, conversations } = get();
      if (!activeId || messages.length < 3) return;

      set({ status: "loading-model" });

      try {
        const olderMessages = messages.slice(0, -2);
        const recentMessages = messages.slice(-2);

        const queries = olderMessages
          .flatMap((m) =>
            m.parts.filter((p): p is ToolPart => p.kind === "tool" && p.name === "run_sql"),
          )
          .map((t) => {
            const q =
              typeof t.params === "object" && t.params && "sql" in t.params
                ? String((t.params as { sql: unknown }).sql)
                : "";
            return q ? `- \`${q.slice(0, 120)}\`` : null;
          })
          .filter(Boolean);

        const summaryPoints: string[] = [];
        summaryPoints.push("### 📌 Contexte archivé et résumé de la session");
        summaryPoints.push(
          "Pour préserver la mémoire du modèle local, les échanges précédents ont été consolidés :\n",
        );
        if (queries.length > 0) {
          summaryPoints.push(
            `**Requêtes exécutées dans l'historique :**\n${queries.slice(-5).join("\n")}`,
          );
        }
        summaryPoints.push(
          `**Synthèse :** ${olderMessages.length} messages archivés. Dernières conclusions conservées pour la suite de l'analyse.`,
        );

        const summaryMessage: ChatMessage = {
          id: newId("msg"),
          role: "assistant",
          content: summaryPoints.join("\n\n"),
          parts: [],
          status: "done",
          createdAt: Date.now(),
        };

        const compactedMessages = [summaryMessage, ...recentMessages];
        set({ messages: compactedMessages, followUps: [] });

        await session()
          .disposeSession(activeId)
          .catch(() => {});

        const chatHistory = compactedMessages.map((m) => ({
          role: m.role as ChatSessionRole,
          content: m.content,
        }));

        const storedModel = conversations.find((c) => c.id === activeId)?.model;
        const pinnedModel = storedModel ? basenameModel(storedModel) : undefined;

        await session().openSession({
          conversationId: activeId,
          modelFile: pinnedModel,
          systemPrompt: getMoudirSystemPrompt(),
          history: chatHistory,
        });

        get().notify(
          "Mémoire du modèle compactée : historique condensé pour préserver le contexte.",
        );
      } catch (error) {
        if (error instanceof ChatModelUnavailableError) {
          notifyModelMissing(false);
        } else {
          environment().notify("error", "Échec du compactage de la mémoire", {
            id: "moudir-compact-error",
            description: error instanceof Error ? error.message : String(error),
          });
          get().notify("Échec du compactage de la mémoire.");
        }
      } finally {
        set({ status: "idle" });
      }
    },

    addFilter(filter) {
      set((s) => {
        const remaining = s.activeFilters.filter((f) => f.field !== filter.field);
        return { activeFilters: [...remaining, filter] };
      });
    },

    removeFilter(field) {
      set((s) => ({
        activeFilters: s.activeFilters.filter((f) => f.field !== field),
      }));
    },

    clearFilters() {
      set({ activeFilters: [] });
    },

    setPendingSelection(selection) {
      set({ pendingSelection: selection });
    },

    async loadConversationScope(conversationId) {
      set({ scopeStatus: "loading" });
      try {
        const res = await getChatScope(conversationId);
        const currentActiveId = get().activeId;
        if (currentActiveId !== null && currentActiveId !== conversationId) {
          return;
        }
        set({
          scopeRevision: res.revision,
          conversationScope: res.scope,
          scopeStatus: res.status === "unavailable" ? "unavailable" : "idle",
        });
      } catch (err) {
        const currentActiveId = get().activeId;
        if (currentActiveId !== null && currentActiveId !== conversationId) {
          return;
        }
        if (err instanceof OperationsChatCapabilityError) {
          set({ scopeStatus: "unavailable" });
          return;
        }
        set({ scopeStatus: "unavailable" });
      }
    },

    async setConversationScope(conversationId, patch) {
      const previousScope = get().conversationScope;
      const expectedRevision = get().scopeRevision;
      const fallbackDatasetId = environment().getActiveDatasetId() ?? "";
      const nextScope: OperationalScope = {
        v: 1,
        datasetId: patch.datasetId ?? previousScope?.datasetId ?? fallbackDatasetId,
        datasetGeneration: patch.datasetGeneration ?? previousScope?.datasetGeneration ?? "",
        period: patch.period ??
          previousScope?.period ?? { start: "", end: "", timezone: "Africa/Tunis" },
        comparison: patch.comparison ?? previousScope?.comparison ?? { rule: "none" },
        population: patch.population ?? previousScope?.population ?? "",
        filters: patch.filters ?? previousScope?.filters ?? [],
        specFingerprint: patch.specFingerprint ?? previousScope?.specFingerprint ?? "",
        metricVariants:
          "metricVariants" in patch ? patch.metricVariants : previousScope?.metricVariants,
      };

      set({ conversationScope: nextScope, scopeStatus: "saving" });

      try {
        const res = await setChatScope({
          conversationId,
          expectedRevision,
          scope: nextScope,
        });
        set({
          scopeRevision: res.revision,
          conversationScope: res.scope ?? nextScope,
          scopeStatus: res.status === "unavailable" ? "unavailable" : "idle",
        });
        return { ok: true };
      } catch (err) {
        if (isRevisionConflictError(err)) {
          set({ scopeStatus: "conflict" });
          try {
            const refreshed = await getChatScope(conversationId);
            set({
              scopeRevision: refreshed.revision,
              conversationScope: refreshed.scope,
              scopeStatus: "conflict",
            });
          } catch {
            set({ scopeStatus: "conflict" });
          }
          return { ok: false, conflict: true };
        }
        if (err instanceof OperationsChatCapabilityError) {
          set({ scopeStatus: "unavailable" });
          return { ok: false };
        }
        set({ conversationScope: previousScope, scopeStatus: "idle" });
        return { ok: false };
      }
    },

    applyChartPresentation(messageId, partIndex, presentation) {
      set((s) => ({
        messages: s.messages.map((m) => {
          if (m.id !== messageId) return m;
          const target = m.parts[partIndex];
          if (target?.kind !== "chart") return m;
          const mergedPresentation: ChartPresentationPatch = {
            ...target.presentation,
            ...presentation,
          };
          const nextPart: ChartPart = {
            ...target,
            chartType: presentation.chartType ?? target.chartType,
            title: presentation.title ?? target.title,
            sort: presentation.sort ?? target.sort,
            limit: presentation.limit ?? target.limit,
            presentation: mergedPresentation,
          };
          const nextParts = [...m.parts];
          nextParts[partIndex] = nextPart;
          return { ...m, parts: nextParts };
        }),
      }));
    },
  };
});

// Global window listener: ensures any "moudir:ask" custom event anywhere in the app
// is captured into the store even if MoudirChatScreen is not yet mounted.
if (typeof window !== "undefined") {
  window.addEventListener("moudir:ask", (e: Event) => {
    const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
    if (prompt) {
      useMoudirChatStore.getState().setPendingPrompt(prompt);
    }
  });
}
