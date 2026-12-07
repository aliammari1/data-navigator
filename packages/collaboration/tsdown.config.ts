import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/model/index.ts",
    "src/plugin/index.ts",
    "src/crdt/index.ts",
    "src/client/index.ts",
    "src/host/index.ts",
    "src/ui/index.ts",
  ],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  banner: ({ fileName }) =>
    fileName === "index.js" ||
    fileName === "index.cjs" ||
    fileName.endsWith("/dist/index.js") ||
    fileName.endsWith("/dist/index.cjs")
      ? '"use client";'
      : undefined,
  external: [
    "react",
    "react-dom",
    "zustand",
    "yjs",
    "y-protocols",
    "y-indexeddb",
    "nanoid",
    "@dn/core",
    "@dn/ui",
    "@dn/plugin-sdk",
    "@dn/storage",
    "@dn/visualization",
    "lucide-react",
    "motion",
    "@tanstack/react-virtual",
    "qrcode",
    "sonner",
  ],
});
