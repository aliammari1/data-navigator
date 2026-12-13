import { describe, expect, it } from "vitest";
import {
  DEFAULT_GGUF_MODEL,
  EMBED_MODEL_ID,
  MODEL_MANIFEST,
  manifestByKey,
  primaryForLane,
} from "../src/index.js";

describe("ai-engine model manifest", () => {
  it("defines unique keys and a single primary model per lane", () => {
    const keys = MODEL_MANIFEST.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);

    const primaryLlm = primaryForLane("llm");
    const primaryEmbed = primaryForLane("embed");

    expect(primaryLlm.ggufFile).toBe(DEFAULT_GGUF_MODEL);
    expect(primaryLlm.optional).toBe(false);
    expect(primaryEmbed.ggufFile).toBe(EMBED_MODEL_ID);
    expect(primaryEmbed.optional).toBe(false);
  });

  it("looks up entries by key and returns undefined for unknown keys", () => {
    const entry = manifestByKey("minicpm-v-4.6-q4_k_m");
    expect(entry?.ggufFile).toBe(DEFAULT_GGUF_MODEL);
    expect(manifestByKey("non-existent-model")).toBeUndefined();
  });

  it("throws when primaryForLane is called with an unknown lane", () => {
    expect(() => primaryForLane("unknown" as "llm")).toThrow(
      'No primary model registered for lane "unknown".',
    );
  });
});
