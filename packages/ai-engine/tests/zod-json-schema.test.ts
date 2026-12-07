import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildJsonInstruction, schemaToGrammarJson, zodToInlineJsonSchema } from "../src/index.js";

describe("ai-engine zodToInlineJsonSchema and grammar helpers", () => {
  it("converts a Zod object schema into a GBNF-safe inline JSON schema", () => {
    const schema = z.object({
      name: z.string().min(1).max(64),
      score: z.number().min(0).max(100),
      tags: z.array(z.string()).max(5),
    });

    const jsonSchema = zodToInlineJsonSchema(schema, { stripAdditionalProperties: true });
    expect(jsonSchema).toEqual({
      type: "object",
      properties: {
        name: { type: "string" },
        score: { type: "number" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["name", "score", "tags"],
    });
  });

  it("strips additionalProperties via schemaToGrammarJson", () => {
    const schema = z.object({ ok: z.boolean() });
    const grammar = schemaToGrammarJson(schema);
    expect(grammar).not.toBeNull();
    expect(grammar).not.toHaveProperty("additionalProperties");
    expect(grammar?.type).toBe("object");
  });

  it("builds a JSON instruction with optional schema hint", () => {
    const base = buildJsonInstruction();
    expect(base).toContain("ONLY a single valid JSON value");
    expect(base).not.toContain("conform to this shape");

    const hinted = buildJsonInstruction('{"ok": boolean}');
    expect(hinted).toContain('{"ok": boolean}');
  });
});
