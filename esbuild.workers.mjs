import { build, watch } from "rolldown";
import { copyWorkerAssets } from "./scripts/copy-worker-assets.mjs";

const isWatch = process.argv.includes("--watch");
const isProduction = process.env.NODE_ENV === "production";

// Preserve the offline-first asset preparation step.
// No CDN or runtime network dependency should be introduced.
await copyWorkerAssets();

const workers = [
  {
    in: "src/workers/chart.worker.ts",
    out: "public/workers/chart.worker.js",
  },
];

const configs = workers.map(({ in: input, out: file }) => ({
  input,
  platform: "browser",
  tsconfig: "./tsconfig.json",
  treeshake: true,

  transform: {
    target: "es2022",
    define: {
      "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "development"),
    },
  },

  output: {
    file,
    format: "esm",

    // Produce a self-contained worker instead of shared JS chunks.
    codeSplitting: false,

    sourcemap: !isProduction,
    minify: isProduction,
  },
}));

if (isWatch) {
  const watcher = watch(configs);

  watcher.on("event", (event) => {
    switch (event.code) {
      case "BUNDLE_END": {
        console.log(
          `[workers] rebuilt ${event.output.join(", ")} (${Math.round(event.duration)}ms)`,
        );

        // Rolldown requires closing build results to release resources.
        void event.result.close().catch((error) => {
          console.error("[workers] cleanup failed:", error);
        });
        break;
      }

      case "ERROR": {
        console.error("[workers] rebuild failed:", event.error);

        void event.result.close().catch((error) => {
          console.error("[workers] cleanup failed:", error);
        });
        break;
      }
    }
  });

  const shutdown = async () => {
    try {
      await watcher.close();
    } catch (error) {
      console.error("[workers] shutdown failed:", error);
      process.exitCode = 1;
    }
  };

  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());

  console.log(`[workers] watching ${workers.length} worker(s)...`);
} else {
  await Promise.all(configs.map((config) => build(config)));

  console.log("[workers] build completed.");
}
