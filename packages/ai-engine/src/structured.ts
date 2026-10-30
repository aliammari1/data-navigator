import { jsonrepair } from "jsonrepair";
import type { ZodType } from "zod";
import { zodToInlineJsonSchema } from "./zod-json-schema.js";

function stripFence(input: string): string {
  const match = input.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  return match?.[1]?.trim() ?? input;
}

export function extractJsonBlock(input: string): string | null {
  const text = stripFence(input).trim();
  const firstObj = text.indexOf("{");
  const firstArr = text.indexOf("[");
  if (firstObj === -1 && firstArr === -1) return null;

  const startIdx =
    firstObj !== -1 && firstArr !== -1
      ? Math.min(firstObj, firstArr)
      : firstObj !== -1
        ? firstObj
        : firstArr;

  const openChar = text[startIdx]!;
  const closeChar = openChar === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < text.length; i++) {
    const ch = text[i]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return text.slice(startIdx, i + 1);
    }
  }

  return null;
}

export function schemaToGrammarJson<T>(schema: ZodType<T>): Record<string, unknown> | null {
  return zodToInlineJsonSchema(schema as ZodType, { stripAdditionalProperties: true });
}

export function repairJson(input: string): string {
  const block = extractJsonBlock(input) ?? stripFence(input).trim();
  try {
    return jsonrepair(block);
  } catch {
    // Unrepairable input (pure prose, hopeless truncation): hand the untouched
    // block back so parseStructured reports its own descriptive failure.
    return block;
  }
}

export interface ParseStructuredOptions {
  /** Label used in thrown error messages for debuggability. */
  label?: string;
}

/**
 * Parse + validate model output against a Zod schema.
 * Tries direct JSON, then a repaired/extracted block. Throws a descriptive
 * error (including a truncated snippet) if neither yields schema-valid data.
 */
export function parseStructured<T>(
  raw: string,
  schema: ZodType<T>,
  options: ParseStructuredOptions = {},
): T {
  const label = options.label ?? "structured-output";
  const candidates = [raw.trim(), repairJson(raw)];

  let lastError: unknown;
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      return schema.parse(parsed);
    } catch (err) {
      lastError = err;
    }
  }

  const snippet = raw.trim().slice(0, 600);
  throw new Error(
    `Failed to parse ${label} as schema-valid JSON.\n` +
      `Last error: ${lastError instanceof Error ? lastError.message : String(lastError)}\n` +
      `Output snippet:\n${snippet}`,
  );
}

/**
 * Build a strict instruction suffix that nudges a non-structured model to emit
 * ONLY JSON. Used by the prompt-based structured fallback.
 */
export function buildJsonInstruction(schemaHint?: string): string {
  return (
    "Respond with ONLY a single valid JSON value and nothing else — " +
    "no markdown, no code fences, no commentary." +
    (schemaHint ? `\nIt must conform to this shape:\n${schemaHint}` : "")
  );
}
