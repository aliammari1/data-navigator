import { build } from "esbuild";
import { copyWorkerAssets } from "./scripts/copy-worker-assets.mjs";

const isWatch = process.argv.includes("--watch");
const isProduction = process.env.NODE_ENV === "production";

// Self-host any worker runtime assets BEFORE bundling so the offline
// zero-network invariant holds — never fetched from a CDN at runtime.
// (Currently a no-op: chart rasterization uses native OffscreenCanvas /
// createImageBitmap — see src/workers/svg-raster.ts — no wasm asset needed.)
copyWorkerAssets();

const workers = [
  // Shared Comlink worker for OffscreenCanvas chart rendering.
  {
    in: "src/workers/chart.worker.ts",
    out: "public/workers/chart.worker.js",
  },
];

const sharedOptions = {
  bundle: true,
  platform: "browser",
  format: "esm",
  target: ["es2022"],
  sourcemap: !isProduction,
  minify: isProduction,
  logLevel: "info",
  define: {
    "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "development"),
  },
};

if (isWatch) {
  const contexts = await Promise.all(
    workers.map(({ in: entryPoint, out: outfile }) =>
      build({
        ...sharedOptions,
        entryPoints: [entryPoint],
        outfile,
        watch: {
          onRebuild(error) {
            if (error) {
              console.error(`[workers] rebuild failed: ${outfile}`, error);
            } else {
              console.log(`[workers] rebuilt: ${outfile}`);
            }
          },
        },
      }),
    ),
  );

  console.log(`[workers] watching ${contexts.length} workers...`);
} else {
  await Promise.all(
    workers.map(({ in: entryPoint, out: outfile }) =>
      build({
        ...sharedOptions,
        entryPoints: [entryPoint],
        outfile,
      }),
    ),
  );

  console.log("[workers] build completed.");
}
