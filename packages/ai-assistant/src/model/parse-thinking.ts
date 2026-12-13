/**
 * Thinking parser — extracts <think>...</think> chain-of-thought blocks from
 * model output (e.g. DeepSeek-R1, QwQ, Gemma 4, reasoning models).
 *
 * Streaming-aware:
 * - If <think> is opened but not yet closed (in-flight thinking token stream),
 *   it marks isThinking: true, thinking: current thinking stream, cleanContent: ""
 * - If <think>...</think> is closed, it extracts the thinking block and returns
 *   isThinking: false, thinking: completed thought, cleanContent: trailing prose
 * - If no thinking tag is present, thinking: "", isThinking: false, cleanContent: full text
 */

export interface ThinkingParseResult {
  /** The extracted chain-of-thought reasoning text (trimmed). */
  thinking: string;
  /** Whether the model is currently in the middle of thinking (unclosed tag). */
  isThinking: boolean;
  /** Content with thinking tags and thinking prose completely stripped. */
  cleanContent: string;
}

const THINK_START_TAGS = ["<think>", "<thought>", "[thinking]"];
const THINK_END_TAGS = ["</think>", "</thought>", "[/thinking]"];

export function parseThinking(content: string): ThinkingParseResult {
  if (!content) {
    return { thinking: "", isThinking: false, cleanContent: "" };
  }

  // Extract ALL <think>...</think> (and <thought>, [thinking]) blocks so
  // multi-step tool turns never leak a 2nd or 3rd thinking block into prose.
  const thoughts: string[] = [];
  const cleanSegments: string[] = [];
  let cursor = 0;
  let isThinking = false;
  const lower = content.toLowerCase();

  while (cursor < content.length) {
    let startIdx = -1;
    let startTagLength = 0;
    let matchingEndTag = "</think>";

    for (let i = 0; i < THINK_START_TAGS.length; i++) {
      const tag = THINK_START_TAGS[i];
      const idx = lower.indexOf(tag, cursor);
      if (idx !== -1 && (startIdx === -1 || idx < startIdx)) {
        startIdx = idx;
        startTagLength = tag.length;
        matchingEndTag = THINK_END_TAGS[i];
      }
    }

    if (startIdx === -1) {
      const tail = content.slice(cursor).trim();
      if (tail) cleanSegments.push(tail);
      break;
    }

    const before = content.slice(cursor, startIdx).trim();
    if (before) cleanSegments.push(before);

    const thinkStart = startIdx + startTagLength;
    const endIdx = lower.indexOf(matchingEndTag, thinkStart);
    if (endIdx === -1) {
      const inFlight = content.slice(thinkStart).trim();
      if (inFlight) thoughts.push(inFlight);
      isThinking = true;
      break;
    }

    const block = content.slice(thinkStart, endIdx).trim();
    if (block) thoughts.push(block);
    cursor = endIdx + matchingEndTag.length;
  }

  return {
    thinking: thoughts.join("\n\n"),
    isThinking,
    cleanContent: cleanSegments.join("\n\n"),
  };
}
