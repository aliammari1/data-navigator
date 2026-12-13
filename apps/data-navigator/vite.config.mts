import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // The router plugin must run before the React plugin: it generates src/routeTree.gen.ts and
  // splits each route's component into its own chunk.
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), tailwindcss(), react()],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true,
    // Cargo writes thousands of build files under src-tauri/target; watching them reloads the page.
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    outDir: "out",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: false,
  },
});
