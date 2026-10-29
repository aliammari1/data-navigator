import { defineConfig } from "tsdown";

export default defineConfig(({ watch }) => ({
  entry: ["./electron/main.ts", "./electron/preload.ts", "./electron/workers/duckdb.utility.ts"],

  platform: "node",
  format: ["cjs"],

  fixedExtension: false,
  outExtensions: () => ({
    js: ".js",
  }),

  outDir: "build",
  sourcemap: Boolean(watch),
  clean: true,
  treeshake: true,
  cjsDefault: true,
  dts: false,

  deps: {
    alwaysBundle: ["@dn/data-import/model"],
    neverBundle: ["electron"],
  },
}));
