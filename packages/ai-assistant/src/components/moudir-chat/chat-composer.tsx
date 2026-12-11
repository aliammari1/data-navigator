"use client";

/**
 * Moudir chat composer — built on the AI Elements PromptInput family.
 *
 * FACTS
 *  - Rendered by MoudirChatScreen under <MoudirMessageList/>.
 *  - PromptInput is a <form>. PromptInputTextarea carries name="message" and
 *    owns Enter-to-submit / Shift+Enter internally, but it calls our onKeyDown
 *    FIRST and bails when defaultPrevented — so the "@" mention popover keeps
 *    Enter/Tab/Arrows/Escape by calling preventDefault().
 *  - The store's ChatStatus (idle | loading-model | streaming | error) is NOT
 *    the AI SDK ChatStatus PromptInputSubmit expects (ready | submitted |
 *    streaming | error); toChatStatus() maps it so the button shows the right
 *    Spinner / Square / X and stops instead of sending mid-turn.
 *  - Model picker uses PromptInputActionMenu (a DropdownMenu) rather than
 *    PromptInputSelect: non-installed GGUFs must stay visible but disabled,
 *    which a Select cannot express.
 *  - Follow-ups use AI Elements Suggestions.
 *  - Attachments (PromptInputActionAddAttachments) are for SMALL reference
 *    files only — PromptInput's submit handler base64-encodes every file
 *    (blob: URL -> data: URL) before onSubmit fires. That's fine for a
 *    screenshot or a short text snippet, but wrong for real dataset import:
 *    a 50MB CSV becomes a ~67MB base64 string in memory and in state. Real
 *    dataset import (CSV/XLSX/Parquet -> DuckDB) should go through the
 *    existing native import dialog (see TODO below), not this pipeline.
 *  - There is no built-in @mention/slash-command system in AI Elements
 *    (see open issue vercel/ai-elements#179) — MentionPopover below is
 *    intentionally custom, not a stopgap.
 *  - No voice dictation: the SpeechInput path was removed with the rest
 *    of the voice features (mic/STT/TTS). The composer is text-only.
 */

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@dn/ui/dropdown-menu";
import { Progress } from "@dn/ui/progress";
import { cn } from "@dn/ui/utils";
import {
  friendlyDatasetName,
  GENERAL_QUERY_PRESETS,
  isTelecomDataset,
  TELECOM_QUERY_PRESETS,
} from "@dn/visualization";
import type { ChatStatus } from "ai";
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  FileText,
  Lightbulb,
  Lock,
  Mic,
  Paperclip,
  Terminal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Attachment,
  type AttachmentData,
  AttachmentHoverCard,
  AttachmentHoverCardContent,
  AttachmentHoverCardTrigger,
  AttachmentInfo,
  AttachmentPreview,
  AttachmentRemove,
  Attachments,
} from "../../ai-elements/attachments";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName,
  ModelSelectorSeparator,
  ModelSelectorTrigger,
} from "../../ai-elements/model-selector";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionAddScreenshot,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputBody,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
} from "../../ai-elements/prompt-input";
import { Suggestion, Suggestions } from "../../ai-elements/suggestion";
import {
  CHAT_CONTEXT_MAX_TOKENS,
  estimateUsedTokens,
  type ChatStatus as MoudirChatStatus,
  useMoudirChatStore,
} from "../../client/moudir-chat-store";
import type { PlaybookDescriptor } from "../../contracts/index.js";
import {
  OPERATIONS_PLAYBOOKS,
  parsePlaybookSlashCommand,
} from "../../services/operations-playbooks.js";
import {
  OnlineModeGate,
  showModelRequiredDialog,
  useActiveDatasetId,
  useActiveModel,
  useDatasets,
  useIsOnline,
  useModelStatus,
} from "../ui-hooks";
import { ChatClarificationDock } from "./chat-clarification-dock";
import {
  applyMention,
  detectMention,
  type MentionItem,
  MentionPopover,
  type MentionQuery,
} from "./mention-popover";
import { MoudirVoiceQueryModal } from "./moudir-voice-query-modal";
import {
  applyPlaybook,
  detectPlaybookQuery,
  PlaybookPopover,
  type PlaybookQuery,
} from "./playbook-popover";
import { ScopeContextBar } from "./scope-context-bar";

const MAX_MENTION_ITEMS = 50;
const FOCUS_EVENT = "moudir-chat:focus-composer";
const PREFILL_EVENT = "moudir-chat:prefill-composer";

const ATTACHMENT_ACCEPT = "image/*,text/*,application/json,.csv,.xlsx,.xls,.parquet,.txt,.pdf";
// Kept small on purpose: attachments are base64-encoded in memory before submit.
// Real large dataset files must go through the native import dialog instead.
const ATTACHMENT_MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ATTACHMENT_MAX_FILES = 5;

/** Maximum longest edge for attached images sent to vision models. */
const MAX_IMAGE_DIM = 1024;
/** Quality factor for compressed WebP/JPEG attachments. */
const IMAGE_QUALITY = 0.82;

/**
 * Compresses an image data URL (or blob) to a downscaled WebP/JPEG data URL.
 * Preserves text clarity on tables/charts while cutting payload bytes by 70-85%.
 */
async function compressImageDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith("data:image/") || dataUrl.startsWith("data:image/svg+xml")) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
        if (width > height) {
          height = Math.round((height * MAX_IMAGE_DIM) / width);
          width = MAX_IMAGE_DIM;
        } else {
          width = Math.round((width * MAX_IMAGE_DIM) / height);
          height = MAX_IMAGE_DIM;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);

      // Prefer WebP for optimal compression, fallback to JPEG
      const format = canvas.toDataURL("image/webp").startsWith("data:image/webp")
        ? "image/webp"
        : "image/jpeg";
      resolve(canvas.toDataURL(format, IMAGE_QUALITY));
    };

    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/** Store status -> the AI SDK ChatStatus that PromptInputSubmit renders from. */
function toChatStatus(status: MoudirChatStatus): ChatStatus {
  switch (status) {
    case "streaming":
      return "streaming";
    case "loading-model":
      return "submitted";
    case "error":
      return "error";
    default:
      return "ready";
  }
}

// Attachment strip, rendered inside PromptInputHeader (appears above the textarea).
const ChatComposerAttachments = () => {
  const attachments = usePromptInputAttachments();
  if (attachments.files.length === 0) return null;
  return (
    <Attachments variant="inline" className="px-2 pt-2">
      {attachments.files.map((attachment) => (
        <AttachmentHoverCard key={attachment.id}>
          <AttachmentHoverCardTrigger asChild>
            <div className="inline-flex">
              <Attachment data={attachment} onRemove={() => attachments.remove(attachment.id)}>
                <AttachmentPreview />
                <AttachmentInfo showMediaType />
                <AttachmentRemove label="Supprimer" />
              </Attachment>
            </div>
          </AttachmentHoverCardTrigger>
          <AttachmentHoverCardContent>
            <div className="flex max-w-xs flex-col gap-1.5 p-1 text-xs">
              {attachment.mediaType?.startsWith("image/") && attachment.url && (
                <img
                  src={attachment.url}
                  alt={attachment.filename || "Aperçu"}
                  className="max-h-48 max-w-full rounded border object-contain"
                />
              )}
              <span className="font-semibold truncate text-foreground">
                {attachment.filename || "Pièce jointe"}
              </span>
              {attachment.mediaType && (
                <span className="text-[11px] text-muted-foreground">{attachment.mediaType}</span>
              )}
            </div>
          </AttachmentHoverCardContent>
        </AttachmentHoverCard>
      ))}
    </Attachments>
  );
};

// Attachment trigger button rendered inside PromptInputTools.
const AttachmentUploadButton = () => {
  const attachments = usePromptInputAttachments();
  return (
    <PromptInputButton
      aria-label="Joindre un fichier"
      className="text-muted-foreground hover:text-foreground"
      onClick={() => attachments.openFileDialog()}
      tooltip="Joindre un fichier (images, texte, JSON, CSV)"
    >
      <Paperclip className="size-4" />
    </PromptInputButton>
  );
};

export function ChatComposer() {
  const status = useMoudirChatStore((s) => s.status);
  const followUps = useMoudirChatStore((s) => s.followUps);
  const send = useMoudirChatStore((s) => s.send);
  const cancel = useMoudirChatStore((s) => s.cancel);
  const messages = useMoudirChatStore((s) => s.messages);
  const compactConversation = useMoudirChatStore((s) => s.compactConversation);
  const { model: activeModel, setModel } = useActiveModel();
  const streaming = status === "streaming";

  const usedTokens = useMemo(() => estimateUsedTokens(messages), [messages]);
  const isHighContext = usedTokens / CHAT_CONTEXT_MAX_TOKENS > 0.75;
  const canCompact = messages.length >= 3 && status === "idle";
  // "loading-model" must block input too: the weights are still staging, so a
  // second send would silently queue a turn the user cannot see. Only "idle"
  // accepts a new prompt; "streaming" still allows the Stop action.
  const busy = status !== "idle";
  const { records, downloads, download, cancel: cancelDownload } = useModelStatus();
  const isOnline = useIsOnline();
  const showDialog = showModelRequiredDialog;
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const datasets = useDatasets();
  const activeDatasetId = useActiveDatasetId();
  const activeDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === activeDatasetId),
    [datasets, activeDatasetId],
  );

  const isTelecom = useMemo(() => isTelecomDataset(activeDataset), [activeDataset]);
  const presets = useMemo(
    () => (isTelecom ? TELECOM_QUERY_PRESETS : GENERAL_QUERY_PRESETS),
    [isTelecom],
  );

  const [value, setValue] = useState("");
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [attachedContextFiles, setAttachedContextFiles] = useState<
    Array<{
      id: string;
      name: string;
      url?: string;
      format?: string;
      metadata?: Record<string, unknown>;
    }>
  >([]);
  const [mention, setMention] = useState<MentionQuery | null>(null);

  const [activeMentionId, setActiveMentionId] = useState<string | null>(null);
  const [playbookQuery, setPlaybookQuery] = useState<PlaybookQuery | null>(null);
  const [activePlaybookId, setActivePlaybookId] = useState<string | null>(null);
  const [dismissedPlaybookToken, setDismissedPlaybookToken] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeRecord = useMemo(
    () => records.find((r) => r.lane === "llm" && `${r.key}.gguf` === activeModel),
    [records, activeModel],
  );

  const chatRecords = useMemo(() => records.filter((r) => r.lane === "llm"), [records]);
  const installedChatRecords = useMemo(
    () => chatRecords.filter((r) => r.state === "present"),
    [chatRecords],
  );
  const downloadableChatRecords = useMemo(
    () => chatRecords.filter((r) => r.state !== "present"),
    [chatRecords],
  );

  // ─── Mention data ───────────────────────────────────────────────

  const mentionItems = useMemo<MentionItem[]>(() => {
    const datasetItems: MentionItem[] = datasets.map((dataset) => ({
      id: `ds:${dataset.id}`,
      label: dataset.name,
      insertText: dataset.name,
      kind: "dataset",
      detail: `${dataset.rowCount.toLocaleString("fr-FR")} lignes`,
    }));
    const columnItems: MentionItem[] = (activeDataset?.columns ?? []).map((column) => ({
      id: `col:${column.name}`,
      label: column.name,
      insertText: column.name,
      kind: "column",
      detail: column.type,
    }));
    return [...datasetItems, ...columnItems];
  }, [datasets, activeDataset]);

  const filtered = useMemo<MentionItem[]>(() => {
    if (!mention) return [];
    const query = mention.query.toLowerCase();
    const matches = query
      ? mentionItems.filter((item) => item.label.toLowerCase().includes(query))
      : mentionItems;
    return matches.slice(0, MAX_MENTION_ITEMS);
  }, [mention, mentionItems]);

  const mentionOpen = mention !== null;

  // Keep the highlight on a still-visible row as the filter narrows.
  useEffect(() => {
    if (filtered.length === 0) {
      setActiveMentionId(null);
      return;
    }
    setActiveMentionId((current) =>
      current && filtered.some((item) => item.id === current) ? current : filtered[0].id,
    );
  }, [filtered]);

  const closeMention = useCallback(() => setMention(null), []);

  const insertMention = useCallback(
    (item: MentionItem) => {
      const el = textareaRef.current;
      if (!el || !mention) return;
      const caret = el.selectionStart ?? value.length;
      const next = applyMention(value, mention.start, caret, item.insertText);
      setValue(next.value);
      setMention(null);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(next.caret, next.caret);
      });
    },
    [mention, value],
  );

  const moveHighlight = useCallback(
    (delta: number) => {
      if (filtered.length === 0) return;
      const index = Math.max(
        0,
        filtered.findIndex((item) => item.id === activeMentionId),
      );
      const next = (index + delta + filtered.length) % filtered.length;
      setActiveMentionId(filtered[next].id);
    },
    [filtered, activeMentionId],
  );

  // ─── Playbook slash commands ────────────────────────────────────

  const parsedPlaybook = useMemo(() => parsePlaybookSlashCommand(value), [value]);
  const activePlaybook = parsedPlaybook
    ? OPERATIONS_PLAYBOOKS.find((playbook) => playbook.id === parsedPlaybook.playbook)
    : undefined;

  const filteredPlaybooks = useMemo(() => {
    if (!playbookQuery) return [];
    const query = playbookQuery.query.toLowerCase();
    if (!query) return [...OPERATIONS_PLAYBOOKS];
    return OPERATIONS_PLAYBOOKS.filter(
      (playbook) =>
        playbook.id.includes(query) ||
        playbook.titleFr.toLowerCase().includes(query) ||
        playbook.descriptionFr.toLowerCase().includes(query),
    );
  }, [playbookQuery]);

  const playbookOpen = playbookQuery !== null;

  useEffect(() => {
    if (filteredPlaybooks.length === 0) {
      setActivePlaybookId(null);
      return;
    }
    setActivePlaybookId((current) =>
      current && filteredPlaybooks.some((playbook) => playbook.id === current)
        ? current
        : filteredPlaybooks[0].id,
    );
  }, [filteredPlaybooks]);

  const closePlaybook = useCallback(() => {
    setDismissedPlaybookToken(playbookQuery?.query ?? "");
    setPlaybookQuery(null);
  }, [playbookQuery]);

  const insertPlaybook = useCallback(
    (item: PlaybookDescriptor) => {
      const el = textareaRef.current;
      if (!el || !playbookQuery) return;
      const caret = el.selectionStart ?? value.length;
      const next = applyPlaybook(value, playbookQuery.start, caret, item.slashCommand);
      setValue(next.value);
      setPlaybookQuery(null);
      setDismissedPlaybookToken(null);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(next.caret, next.caret);
      });
    },
    [playbookQuery, value],
  );

  const movePlaybookHighlight = useCallback(
    (delta: number) => {
      if (filteredPlaybooks.length === 0) return;
      const index = Math.max(
        0,
        filteredPlaybooks.findIndex((playbook) => playbook.id === activePlaybookId),
      );
      const next = (index + delta + filteredPlaybooks.length) % filteredPlaybooks.length;
      setActivePlaybookId(filteredPlaybooks[next].id);
    },
    [filteredPlaybooks, activePlaybookId],
  );

  const clearPlaybook = useCallback(() => {
    if (!parsedPlaybook) return;
    setValue(parsedPlaybook.prompt);
    setPlaybookQuery(null);
    setDismissedPlaybookToken(null);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [parsedPlaybook]);

  const insertPlaybookCommand = useCallback(
    (item: PlaybookDescriptor) => {
      const rest = parsedPlaybook ? parsedPlaybook.prompt : value.trim();
      setValue(rest ? `${item.slashCommand} ${rest}` : `${item.slashCommand} `);
      setPresetsOpen(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [parsedPlaybook, value],
  );

  // ─── Sending ───────────────────────────────────────────────────

  const resolveModelForChat = useCallback((): string | undefined => {
    if (activeModel) {
      const installed = records.some(
        (r) => r.lane === "llm" && `${r.key}.gguf` === activeModel && r.state === "present",
      );
      if (installed) return activeModel;
    }
    const firstInstalled = records.find((r) => r.lane === "llm" && r.state === "present");
    if (firstInstalled) {
      const ggufFile = `${firstInstalled.key}.gguf`;
      setModel(ggufFile);
      return ggufFile;
    }
    return undefined;
  }, [activeModel, records, setModel]);

  // PromptInput hands us the parsed message; `text` comes from the form field,
  // which mirrors our controlled `value`. Falling back to `value` keeps sends
  // working even if the form resets before FormData is read.
  const handleSubmit = useCallback(
    async (message: PromptInputMessage) => {
      const rawText = (message.text || value).trim();
      const rawFiles = message.files || [];

      if (busy) return;
      if (!rawText && rawFiles.length === 0) return;

      setValue("");
      setMention(null);

      // Downscale and compress image attachments to reduce VRAM & context usage
      const attachments: AttachmentData[] = await Promise.all(
        rawFiles.map(async (file, i) => {
          let url = file.url;
          if (url && (file.mediaType?.startsWith("image/") || url.startsWith("data:image/"))) {
            url = await compressImageDataUrl(url);
          }
          return {
            ...file,
            url,
            id: `att-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          };
        }),
      );

      const allAttachments = [...attachments];
      for (const ctxFile of attachedContextFiles) {
        allAttachments.push({
          id: `att-${ctxFile.id}`,
          type: "file",
          filename: ctxFile.name,
          mediaType: ctxFile.name.endsWith(".pdf")
            ? "application/pdf"
            : ctxFile.name.endsWith(".csv")
              ? "text/csv"
              : ctxFile.name.endsWith(".json")
                ? "application/json"
                : "text/plain",
          url: ctxFile.url ?? "attachment://context",
        });
      }
      setAttachedContextFiles([]);

      const promptToSend =
        rawText || (allAttachments.length > 0 ? "Voici les pièces jointes." : "");
      void send(promptToSend, {
        datasetId: activeDatasetId,
        model: resolveModelForChat(),
        attachments: allAttachments.length > 0 ? allAttachments : undefined,
      });
    },
    [busy, value, send, activeDatasetId, resolveModelForChat, attachedContextFiles],
  );

  const sendChip = useCallback(
    (text: string) => {
      if (busy) return;
      void send(text, { datasetId: activeDatasetId, model: resolveModelForChat() });
    },
    [busy, send, activeDatasetId, resolveModelForChat],
  );

  const handleVoiceInsert = useCallback((text: string) => {
    setValue((prev) => (prev ? `${prev} ${text}` : text));
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, []);

  const handleVoiceSend = useCallback(
    (text: string) => {
      sendChip(text);
    },
    [sendChip],
  );

  // ─── Textarea events ────────────────────────────────────────────

  const syncMention = useCallback(
    (el: HTMLTextAreaElement) => {
      const caret = el.selectionStart ?? el.value.length;
      setMention(detectMention(el.value, caret));
      const detectedPlaybook = detectPlaybookQuery(el.value, caret);
      setPlaybookQuery(
        detectedPlaybook && detectedPlaybook.query !== dismissedPlaybookToken
          ? detectedPlaybook
          : null,
      );
    },
    [dismissedPlaybookToken],
  );

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setValue(event.target.value);
      syncMention(event.target);
    },
    [syncMention],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Every branch below calls preventDefault(), which is exactly how we take
      // Enter/Tab/Arrows away from PromptInputTextarea's built-in submit: it
      // returns early when the event is already defaultPrevented.
      if (playbookOpen) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          movePlaybookHighlight(1);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          movePlaybookHighlight(-1);
          return;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          const item =
            filteredPlaybooks.find((candidate) => candidate.id === activePlaybookId) ??
            filteredPlaybooks[0];
          if (item) insertPlaybook(item);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          closePlaybook();
          return;
        }
      }

      if (mentionOpen) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          moveHighlight(1);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          moveHighlight(-1);
          return;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          event.preventDefault();
          const item =
            filtered.find((candidate) => candidate.id === activeMentionId) ?? filtered[0];
          if (item) insertMention(item);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          closeMention();
          return;
        }
      }

      if (event.key === "Escape" && streaming) {
        // The screen also binds Escape (close canvas / drawer). Without this the
        // same keypress would stop the turn AND collapse the canvas.
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    },
    [
      mentionOpen,
      filtered,
      activeMentionId,
      moveHighlight,
      insertMention,
      closeMention,
      playbookOpen,
      filteredPlaybooks,
      activePlaybookId,
      movePlaybookHighlight,
      insertPlaybook,
      closePlaybook,
      streaming,
      cancel,
    ],
  );

  // ─── Focus bridge ───────────────────────────────────────────────

  useEffect(() => {
    const focus = () => textareaRef.current?.focus();
    const handlePrefill = (e: Event) => {
      const custom = e as CustomEvent<{
        text?: string;
        autoSend?: boolean;
        file?: {
          id: string;
          name: string;
          url?: string;
          format?: string;
          metadata?: Record<string, unknown>;
        };
        files?: Array<{
          id: string;
          name: string;
          url?: string;
          format?: string;
          metadata?: Record<string, unknown>;
        }>;
      }>;
      if (!custom.detail) return;
      const { text, autoSend, file, files } = custom.detail;
      const incoming: Array<{
        id: string;
        name: string;
        url?: string;
        format?: string;
        metadata?: Record<string, unknown>;
      }> = [];
      if (file) incoming.push(file);
      if (files?.length) incoming.push(...files);

      if (incoming.length > 0) {
        setAttachedContextFiles((prev) => {
          const existingIds = new Set(prev.map((f) => f.id));
          const toAdd = incoming.filter((f) => !existingIds.has(f.id));
          return [...prev, ...toAdd];
        });
      }

      if (text) {
        // Write the text into the composer so it is directly visible to the user
        setValue((prev) =>
          prev.trim() && prev.trim() !== text.trim() ? `${prev.trim()}\n\n${text}` : text,
        );
        requestAnimationFrame(() => {
          textareaRef.current?.focus();
        });

        if (autoSend && !busy) {
          const fileAttachments: AttachmentData[] = incoming.map((f) => ({
            id: `att-${f.id}`,
            type: "file",
            filename: f.name,
            mediaType: f.name.endsWith(".pdf")
              ? "application/pdf"
              : f.name.endsWith(".csv")
                ? "text/csv"
                : "text/plain",
            url: f.url ?? "attachment://context",
          }));

          void send(text, {
            datasetId: activeDatasetId,
            model: resolveModelForChat(),
            attachments: fileAttachments.length > 0 ? fileAttachments : undefined,
          });
          setAttachedContextFiles([]);
          setValue("");
        }
      }
    };

    window.addEventListener(FOCUS_EVENT, focus);
    window.addEventListener(PREFILL_EVENT, handlePrefill as EventListener);
    return () => {
      window.removeEventListener(FOCUS_EVENT, focus);
      window.removeEventListener(PREFILL_EVENT, handlePrefill as EventListener);
    };
  }, [busy, send, activeDatasetId, resolveModelForChat]);

  const activeSuggestions = useMemo(() => {
    return followUps.length > 0 ? followUps.slice(0, 3) : [];
  }, [followUps]);

  const canSend = value.trim().length > 0;
  const stoppable = streaming || status === "loading-model";
  const assistantReady = activeRecord?.state === "present";
  const placeholder = isTelecom
    ? "Par exemple\u202F: «\u202FComment s'est passée la journée d'hier\u202F?\u202F»"
    : "Par exemple\u202F: «\u202FQuels sont les points marquants de ces données\u202F?\u202F»";

  return (
    <div className="flex flex-col gap-2">
      <ScopeContextBar />
      {activeSuggestions.length > 0 ? (
        <div
          data-testid="moudir-suggestions-strip"
          className="flex flex-wrap items-center gap-2 px-1"
        >
          <span className="text-xs text-muted-foreground">Pour aller plus loin</span>
          {activeSuggestions.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={busy}
              onClick={() => sendChip(chip)}
              className="cursor-pointer rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-foreground/80 transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      ) : null}
      <ChatClarificationDock />
      <PlaybookPopover
        activeId={activePlaybookId}
        items={filteredPlaybooks}
        onActiveIdChange={setActivePlaybookId}
        onOpenChange={(open) => {
          if (!open) closePlaybook();
        }}
        onSelect={insertPlaybook}
        open={playbookOpen}
      >
        <MentionPopover
          activeId={activeMentionId}
          items={filtered}
          onActiveIdChange={setActiveMentionId}
          onOpenChange={(open) => {
            if (!open) closeMention();
          }}
          onSelect={insertMention}
          open={mentionOpen}
        >
          <PromptInput
            className="[&>*]:h-auto [&>*]:flex-col [&>*]:items-stretch [&>*]:rounded-3xl [&>*]:border-border/70 [&>*]:bg-card [&>*]:shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.25)] [&>*]:transition-[box-shadow,border-color] [&>*]:duration-300 [&>*]:has-[textarea:focus-visible]:border-primary/40 [&>*]:has-[textarea:focus-visible]:ring-4 [&>*]:has-[textarea:focus-visible]:ring-primary/10"
            onSubmit={handleSubmit}
            globalDrop
            multiple
            accept={ATTACHMENT_ACCEPT}
            maxFiles={ATTACHMENT_MAX_FILES}
            maxFileSize={ATTACHMENT_MAX_FILE_SIZE}
            onError={(err) => {
              // TODO: route to the app's real toast/notification system.
              console.error("[ChatComposer] Attachment error:", err.code, err.message);
            }}
          >
            <PromptInputHeader>
              <p
                className="flex min-w-0 items-center gap-1.5 px-5 pt-4 text-xs text-muted-foreground"
                data-testid="moudir-composer-source"
              >
                <BookOpen aria-hidden className="size-3.5 shrink-0" />
                {activeDataset ? (
                  <>
                    <span className="shrink-0">Moudir s'appuie sur</span>
                    <span
                      className="truncate font-medium text-foreground"
                      title={activeDataset.name}
                    >
                      {friendlyDatasetName(activeDataset)}
                    </span>
                  </>
                ) : (
                  <span>Aucune donnée ouverte : Moudir répondra de façon générale</span>
                )}
                {activePlaybook && parsedPlaybook ? (
                  <span
                    data-testid="moudir-active-playbook-chip"
                    className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-ai/40 bg-ai/10 px-2 py-0.5 text-[11px] font-medium text-foreground"
                  >
                    <Terminal className="size-3 text-ai" />
                    <span className="font-mono">{activePlaybook.slashCommand}</span>
                    <span className="hidden md:inline">{activePlaybook.titleFr}</span>
                    <button
                      type="button"
                      aria-label={`Retirer le playbook ${activePlaybook.titleFr}`}
                      onClick={clearPlaybook}
                      className="rounded-full p-0.5 text-muted-foreground transition hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ) : null}
              </p>
              <ChatComposerAttachments />
              {attachedContextFiles.length > 0 && (
                <div className="mx-2 mt-2 flex flex-wrap items-center gap-1.5">
                  {attachedContextFiles.map((f) => {
                    const ext = f.name.split(".").pop()?.toUpperCase() || "DOC";
                    return (
                      <div
                        key={f.id}
                        className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary shadow-2xs"
                      >
                        <FileText className="size-3.5 shrink-0 text-primary" />
                        <span className="max-w-[180px] truncate font-medium text-xs text-foreground">
                          {f.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="h-4 border-primary/30 px-1 font-mono text-[9px] text-primary"
                        >
                          {ext}
                        </Badge>
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedContextFiles((prev) =>
                              prev.filter((item) => item.id !== f.id),
                            )
                          }
                          className="rounded p-0.5 text-muted-foreground transition hover:bg-primary/20 hover:text-foreground"
                          aria-label={`Détacher ${f.name}`}
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    );
                  })}
                  {attachedContextFiles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAttachedContextFiles([])}
                      className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
                    >
                      Tout retirer
                    </button>
                  )}
                </div>
              )}
            </PromptInputHeader>
            <PromptInputBody>
              <PromptInputTextarea
                aria-label="Message pour Moudir"
                onChange={handleChange}
                onClick={(event) => syncMention(event.currentTarget)}
                onKeyDown={handleKeyDown}
                onKeyUp={(event) => syncMention(event.currentTarget)}
                className="min-h-12 px-5 pt-2 pb-1 text-base leading-relaxed placeholder:text-muted-foreground/70"
                placeholder={placeholder}
                ref={textareaRef}
                value={value}
              />

              <PromptInputFooter>
                <PromptInputTools>
                  <PromptInputActionMenu modal={false}>
                    <PromptInputActionMenuTrigger
                      aria-label="Joindre un fichier ou une capture"
                      title="Joindre un fichier ou une capture d'écran"
                    >
                      <Paperclip className="size-4" />
                    </PromptInputActionMenuTrigger>
                    <PromptInputActionMenuContent className="min-w-[16rem]">
                      <PromptInputActionAddAttachments label="Joindre un fichier de référence" />
                      <PromptInputActionAddScreenshot label="Capturer l'écran" />
                    </PromptInputActionMenuContent>
                  </PromptInputActionMenu>

                  <DropdownMenu modal={false} open={presetsOpen} onOpenChange={setPresetsOpen}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Suggestions d'analyses"
                        data-testid="query-presets-menu-trigger"
                        onClick={() => setPresetsOpen((v) => !v)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Lightbulb className="size-4" />
                        <span>Idées</span>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      className="min-w-[18rem]"
                      data-testid="query-presets-menu-content"
                    >
                      <DropdownMenuLabel className="flex items-center gap-1.5 text-xs">
                        <Lightbulb className="size-3.5 text-primary" />
                        <span>{isTelecom ? "Analyses Télécom rapides" : "Analyses rapides"}</span>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {presets.map((preset) => (
                        <DropdownMenuItem
                          key={preset.id}
                          data-testid={`preset-item-${preset.id}`}
                          className="flex flex-col items-start gap-0.5 py-1.5 cursor-pointer"
                          onSelect={() => {
                            setValue(preset.prompt);
                            setPresetsOpen(false);
                            requestAnimationFrame(() => {
                              textareaRef.current?.focus();
                            });
                          }}
                        >
                          <span className="font-medium text-xs text-foreground">
                            {preset.label}
                          </span>
                          <span className="text-[10px] text-muted-foreground line-clamp-1">
                            {preset.prompt}
                          </span>
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="flex items-center gap-1.5 text-xs">
                        <Terminal className="size-3.5 text-primary" />
                        <span>Playbooks opérationnels</span>
                      </DropdownMenuLabel>
                      {OPERATIONS_PLAYBOOKS.map((playbook) => (
                        <DropdownMenuItem
                          key={playbook.id}
                          data-testid={`playbook-menu-item-${playbook.id}`}
                          className="flex flex-col items-start gap-0.5 py-1.5 cursor-pointer"
                          onSelect={() => insertPlaybookCommand(playbook)}
                        >
                          <span className="font-medium text-xs text-foreground">
                            <span className="font-mono">{playbook.slashCommand}</span> ·{" "}
                            {playbook.titleFr}
                          </span>
                          <span className="text-[10px] text-muted-foreground line-clamp-1">
                            {playbook.descriptionFr}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <PromptInputButton
                    type="button"
                    aria-label="Dicter votre question"
                    data-testid="moudir-voice-input-btn"
                    className="rounded-full px-3 text-sm font-normal text-muted-foreground hover:text-foreground"
                    onClick={() => setVoiceModalOpen(true)}
                  >
                    <Mic className="size-4" />
                    <span className="hidden sm:inline">Dicter</span>
                  </PromptInputButton>

                  <ModelSelector open={modelPickerOpen} onOpenChange={setModelPickerOpen}>
                    <ModelSelectorTrigger asChild>
                      <button
                        type="button"
                        aria-label={`${assistantReady ? "Assistant prêt" : "Assistant à installer"}. Changer le modèle actif`}
                        title={activeRecord?.label ?? "Aucun modèle installé"}
                        className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            assistantReady ? "bg-emerald-500" : "bg-amber-500",
                          )}
                        />
                        <span className="hidden whitespace-nowrap sm:inline">
                          {assistantReady ? "Assistant prêt" : "Assistant à installer"}
                        </span>
                        <ChevronDown className="size-3.5 shrink-0 opacity-60" />
                      </button>
                    </ModelSelectorTrigger>
                    <ModelSelectorContent align="start" side="top">
                      {(isOnline || installedChatRecords.length > 0) && (
                        <ModelSelectorInput placeholder="Rechercher un modèle GGUF…" />
                      )}
                      <ModelSelectorList>
                        <ModelSelectorEmpty>Aucun modèle correspondant.</ModelSelectorEmpty>

                        {installedChatRecords.length > 0 && (
                          <ModelSelectorGroup heading="Modèles installés">
                            {installedChatRecords.map((record) => {
                              const ggufFile = `${record.key}.gguf`;
                              const isSelected = activeModel === ggufFile;
                              return (
                                <ModelSelectorItem
                                  key={record.key}
                                  value={`${record.label} ${record.family} ${record.key}`}
                                  onSelect={() => {
                                    setModel(ggufFile);
                                    setModelPickerOpen(false);
                                  }}
                                  className="cursor-pointer"
                                >
                                  <div className="min-w-0 flex-1">
                                    <ModelSelectorName className="block">
                                      {record.label}
                                    </ModelSelectorName>
                                    <span className="text-[10px] text-muted-foreground">
                                      {record.sizeLabel}
                                      {!record.capabilities.tools ? " · sans outils" : ""}
                                    </span>
                                    {record.capabilityNote && (
                                      <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                                        {record.capabilityNote}
                                      </span>
                                    )}
                                  </div>
                                  {isSelected && (
                                    <Check className="size-3.5 shrink-0 text-primary" />
                                  )}
                                </ModelSelectorItem>
                              );
                            })}
                          </ModelSelectorGroup>
                        )}

                        {installedChatRecords.length > 0 && downloadableChatRecords.length > 0 && (
                          <ModelSelectorSeparator />
                        )}

                        {downloadableChatRecords.length > 0 && (
                          <OnlineModeGate
                            compact
                            className="m-2.5"
                            title="Téléchargement indisponible en mode Hors-ligne"
                            description="Passez en mode En ligne pour télécharger un modèle GGUF pour Moudir."
                          >
                            <ModelSelectorGroup heading="Modèles disponibles">
                              {downloadableChatRecords.map((record) => {
                                const dl = downloads[record.key];
                                const isDownloading = dl?.active ?? false;
                                const pct = dl ? Math.max(0, Math.min(100, dl.percent)) : 0;
                                return (
                                  <ModelSelectorItem
                                    key={record.key}
                                    value={`${record.label} ${record.family} ${record.key}`}
                                    onSelect={() => {
                                      if (!isDownloading) void download(record.key);
                                    }}
                                    className="items-start py-2"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <ModelSelectorName className="block">
                                        {record.label}
                                      </ModelSelectorName>
                                      <span className="block text-[10px] text-muted-foreground tabular-nums">
                                        ~{Math.round(record.downloadMb)} Mo · {record.sizeLabel}
                                      </span>
                                      {isDownloading && (
                                        <div className="pt-1 space-y-1">
                                          <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                                            <span>Téléchargement…</span>
                                            <span>{pct}%</span>
                                          </div>
                                          <Progress value={pct} className="h-1.5" />
                                        </div>
                                      )}
                                      {!isDownloading && dl?.error && (
                                        <p className="text-[10px] text-destructive">{dl.error}</p>
                                      )}
                                    </div>
                                    <div className="flex-none pt-0.5">
                                      {isDownloading ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void cancelDownload(record.key);
                                          }}
                                        >
                                          Annuler
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          size="sm"
                                          className="h-7 gap-1 px-2 text-xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void download(record.key);
                                          }}
                                        >
                                          <Download className="size-3" />
                                          Installer
                                        </Button>
                                      )}
                                    </div>
                                  </ModelSelectorItem>
                                );
                              })}
                            </ModelSelectorGroup>
                          </OnlineModeGate>
                        )}
                      </ModelSelectorList>

                      <div className="border-t border-border p-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-full justify-start gap-2 h-8 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setModelPickerOpen(false);
                            showDialog("Choisissez un modèle local pour Moudir.");
                          }}
                        >
                          <Download className="size-3.5" />
                          Gérer les modèles…
                        </Button>
                      </div>
                    </ModelSelectorContent>
                  </ModelSelector>
                </PromptInputTools>

                <PromptInputSubmit
                  aria-label={
                    streaming
                      ? "Arrêter la génération"
                      : status === "loading-model"
                        ? "Chargement du modèle… (Échap pour annuler)"
                        : "Envoyer"
                  }
                  disabled={stoppable ? false : busy || !canSend}
                  className={cn(
                    "size-9 rounded-full transition-transform duration-200",
                    canSend && !busy && "motion-safe:hover:scale-105",
                  )}
                  onStop={cancel}
                  status={toChatStatus(status)}
                >
                  {status === "idle" ? (
                    <ArrowUp className="size-[18px]" strokeWidth={2.25} />
                  ) : undefined}
                </PromptInputSubmit>
              </PromptInputFooter>
            </PromptInputBody>
          </PromptInput>
        </MentionPopover>
      </PlaybookPopover>

      <div
        aria-live="polite"
        className="flex min-h-5 flex-wrap items-center justify-center gap-x-2 gap-y-1 px-1 text-center text-xs text-muted-foreground"
        data-testid="moudir-composer-reassurance"
        role="status"
      >
        {status === "loading-model" ? (
          <span>Moudir se prépare. La première question peut prendre quelques secondes.</span>
        ) : streaming ? (
          <span>Moudir prépare votre réponse. Vous pouvez l'arrêter à tout moment.</span>
        ) : activeRecord?.state === "present" && !activeRecord.capabilities.tools ? (
          <span>
            Cet assistant peut discuter, mais pas encore lire vos chiffres. Choisissez un autre
            assistant pour analyser vos données.
          </span>
        ) : isHighContext && canCompact ? (
          <>
            <span>Cette conversation devient longue.</span>
            <button
              type="button"
              className="cursor-pointer font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => void compactConversation()}
            >
              La résumer pour continuer
            </button>
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Lock aria-hidden className="size-3" />
            Vos données restent sur cet ordinateur. Moudir peut se tromper : vérifiez les chiffres
            importants.
          </span>
        )}
      </div>

      <MoudirVoiceQueryModal
        open={voiceModalOpen}
        onOpenChange={setVoiceModalOpen}
        onInsertQuery={handleVoiceInsert}
        onSendQuery={handleVoiceSend}
        isTelecom={isTelecom}
      />
    </div>
  );
}
