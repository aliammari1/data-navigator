import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/*.{ts,tsx}"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  platform: "browser",
});
