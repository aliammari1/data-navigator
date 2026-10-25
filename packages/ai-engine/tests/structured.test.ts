import { describe, expect, it } from "vitest";
import { z } from "zod";
import { extractJsonBlock, parseStructured } from "../src/index.js";

describe("ai-engine structured extraction and parsing", () => {
  it("extracts json blocks surrounded by conversational chatter and fences", () => {
    const raw =
      'Here is your result:\n```json\n{"summary": "Revenue up 15%", "count": 42}\n```\nHope that helps!';
    const block = extractJsonBlock(raw);
    expect(block).toBe('{"summary": "Revenue up 15%", "count": 42}');
  });

  it("handles strings with escaped quotes and braces inside values", () => {
    const raw = '{"text": "Look at {this} and \\"that\\"", "valid": true}';
    expect(extractJsonBlock(raw)).toBe(raw);
  });

  it("repairs and parses malformed json matching schema", () => {
    const schema = z.object({
      name: z.string(),
      items: z.array(z.number()),
    });
    const malformed = "{name: 'Alice', items: [1, 2, 3,]}";
    const parsed = parseStructured(malformed, schema);
    expect(parsed.name).toBe("Alice");
    expect(parsed.items).toEqual([1, 2, 3]);
  });
});
