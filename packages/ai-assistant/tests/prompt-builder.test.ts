import { describe, expect, it } from "vitest";
import { buildMoudirSystemPrompt } from "../src/domain/prompt-builder.js";

describe("Moudir Prompt Builder", () => {
  it("generates an expert system prompt including schemas and guidelines", () => {
    const prompt = buildMoudirSystemPrompt({
      personaName: "Moudir",
      tables: [
        {
          name: "telecom_metrics",
          rowCount: 45000,
          columns: [
            { name: "canal", type: "VARCHAR" },
            { name: "revenue", type: "DOUBLE" },
          ],
        },
      ],
      extraInstructions: ["Do not hallucinate columns"],
    });

    expect(prompt).toContain("You are Moudir, an expert local AI analytics co-pilot.");
    expect(prompt).toContain(
      'Table "telecom_metrics": [canal (VARCHAR), revenue (DOUBLE)] (~45000 rows)',
    );
    expect(prompt).toContain("Do not hallucinate columns");
  });
});
