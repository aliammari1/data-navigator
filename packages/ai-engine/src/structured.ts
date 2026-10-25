import { jsonrepair } from "jsonrepair";
import type { ZodType } from "zod";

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

export function parseStructured<T>(input: string, schema: ZodType<T>): T {
  const block = extractJsonBlock(input);
  const target = block ?? input.trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(target);
  } catch {
    const repaired = jsonrepair(target);
    parsed = JSON.parse(repaired);
  }
  return schema.parse(parsed);
}
