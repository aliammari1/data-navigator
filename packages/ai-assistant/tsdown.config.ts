import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "model/index": "src/model/index.ts",
    "contracts/index": "src/contracts/index.ts",
    "client/index": "src/client/index.ts",
    "export/index": "src/export/index.ts",
    "components/index": "src/components/chat-ui.ts",
    "ai-elements/*": "src/ai-elements/*.tsx",
    "operations/index": "src/services/operations-chat-client.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: ["@dn/core", "@dn/ui", "ai", "react", "react-dom", "zustand"],
});
