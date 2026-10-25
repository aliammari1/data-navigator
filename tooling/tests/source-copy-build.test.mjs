import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../..");

const isTypesMode = process.argv.includes("--types") || process.env.SOURCE_COPY_TYPES === "1";

const tempDirs = [];

async function createTempDir(prefix = "dn-source-copy-build-") {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(async () => {
  if (!process.env.KEEP_SOURCE_COPY_TEMP) {
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  }
});

async function collectFiles(dir, filter = () => true) {
  const entries = await readdir(dir, { withFileTypes: true });
  let results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(await collectFiles(full, filter));
    } else if (filter(entry.name, full)) {
      results.push(full);
    }
  }
  return results;
}

function resolveTransitiveClosure(startPackages, { includeDev = true } = {}) {
  const closure = new Set();
  const queue = [...startPackages];

  while (queue.length > 0) {
    const pkgName = queue.shift();
    if (closure.has(pkgName)) continue;
    closure.add(pkgName);

    const folderName = pkgName.replace(/^@dn\//, "");
    const pkgJsonPath = path.join(monorepoRoot, "packages", folderName, "package.json");
    if (!fs.existsSync(pkgJsonPath)) {
      continue;
    }

    const manifest = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
    const deps = {
      ...(manifest.dependencies || {}),
      ...(manifest.peerDependencies || {}),
      ...(includeDev ? manifest.devDependencies || {} : {}),
    };

    for (const [dep, version] of Object.entries(deps)) {
      if (
        dep.startsWith("@dn/") &&
        typeof version === "string" &&
        (version.startsWith("workspace:") || version === "*")
      ) {
        if (dep === "@dn/typescript-config") continue;
        if (!closure.has(dep)) {
          queue.push(dep);
        }
      }
    }
  }

  return closure;
}

const BASE_REACT_PACKAGE_TSCONFIG = {
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    lib: ["ES2022", "DOM", "DOM.Iterable"],
    jsx: "react-jsx",
    strict: true,
    skipLibCheck: true,
    esModuleInterop: true,
    forceConsistentCasingInFileNames: true,
    verbatimModuleSyntax: true,
    noEmit: true,
    rootDir: ".",
    types: ["react", "react-dom", "node"],
  },
  include: ["src", "tests"],
};

const SELF_CONTAINED_TSCONFIGS = {
  core: {
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      lib: ["ES2022"],
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      forceConsistentCasingInFileNames: true,
      verbatimModuleSyntax: true,
      noEmit: true,
      rootDir: "src",
      types: [],
    },
    include: ["src/**/*.ts"],
  },
  "plugin-sdk": {
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      lib: ["ES2022"],
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      forceConsistentCasingInFileNames: true,
      verbatimModuleSyntax: true,
      noEmit: true,
      rootDir: ".",
      types: ["node"],
    },
    include: ["src", "tests"],
  },
  ui: {
    compilerOptions: {
      target: "ES2022",
      module: "ESNext",
      moduleResolution: "Bundler",
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      jsx: "react-jsx",
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      forceConsistentCasingInFileNames: true,
      verbatimModuleSyntax: true,
      noEmit: true,
      rootDir: "src",
      types: ["react", "react-dom"],
    },
    include: ["src/**/*.ts", "src/**/*.tsx"],
  },
  collaboration: BASE_REACT_PACKAGE_TSCONFIG,
  settings: BASE_REACT_PACKAGE_TSCONFIG,
  "data-catalog": BASE_REACT_PACKAGE_TSCONFIG,
  "data-import": BASE_REACT_PACKAGE_TSCONFIG,
  analytics: BASE_REACT_PACKAGE_TSCONFIG,
  documents: BASE_REACT_PACKAGE_TSCONFIG,
};

const TARGET_CAPABILITY_PACKAGES = [
  "@dn/collaboration",
  "@dn/settings",
  "@dn/data-catalog",
  "@dn/data-import",
  "@dn/analytics",
  "@dn/documents",
];

describe("Detached Source-Copy Build & Typecheck Validation", () => {
  let detachedDir;
  let closure;
  const packagesInClosure = [];

  before(async () => {
    // 1. Calculate transitive closure for all capability packages
    closure = resolveTransitiveClosure(TARGET_CAPABILITY_PACKAGES, { includeDev: true });
    for (const pkgName of closure) {
      packagesInClosure.push({
        name: pkgName,
        folderName: pkgName.replace(/^@dn\//, ""),
      });
    }

    // 2. Create detached directory outside monorepo
    detachedDir = await createTempDir("dn-detached-source-copy-");

    // 3. Extract catalog from monorepoRoot pnpm-workspace.yaml
    const rootWorkspaceYaml = await readFile(
      path.join(monorepoRoot, "pnpm-workspace.yaml"),
      "utf8",
    );
    const catalogMatch = rootWorkspaceYaml.match(/catalog:[\s\S]*?(?=\n\w+:|$)/);
    const catalogSection = catalogMatch ? catalogMatch[0] : "";

    // 4. Create root package.json and pnpm-workspace.yaml
    await writeFile(
      path.join(detachedDir, "pnpm-workspace.yaml"),
      `packages:\n  - "packages/*"\n\n${catalogSection}\n`,
      "utf8",
    );
    await writeFile(
      path.join(detachedDir, "package.json"),
      JSON.stringify({ name: "dn-detached-source-copy-root", private: true }, null, 2),
      "utf8",
    );

    // 5. Copy packages into detachedDir/packages
    for (const { folderName } of packagesInClosure) {
      const srcDir = path.join(monorepoRoot, "packages", folderName);
      const destDir = path.join(detachedDir, "packages", folderName);

      await cp(srcDir, destDir, {
        recursive: true,
        filter: (src) =>
          !src.includes("node_modules") && !src.includes(".turbo") && !src.includes("dist"),
      });

      // Sanitize package.json: remove @dn/typescript-config
      const pkgJsonPath = path.join(destDir, "package.json");
      const pkgJson = JSON.parse(await readFile(pkgJsonPath, "utf8"));
      if (pkgJson.devDependencies) {
        delete pkgJson.devDependencies["@dn/typescript-config"];
      }
      await writeFile(pkgJsonPath, JSON.stringify(pkgJson, null, 2), "utf8");

      // Supply self-contained tsconfig.json
      const selfContained = SELF_CONTAINED_TSCONFIGS[folderName];
      assert.ok(selfContained, `Self-contained tsconfig missing for ${folderName}`);
      await writeFile(
        path.join(destDir, "tsconfig.json"),
        JSON.stringify(selfContained, null, 2),
        "utf8",
      );
    }

    // 6. Install dependencies in detached workspace
    let storeArgs = [];
    try {
      const storePath = execSync("pnpm store path", { encoding: "utf8" }).trim();
      if (storePath && fs.existsSync(storePath)) {
        storeArgs = ["--package-import-method", "copy", "--store-dir", storePath];
      }
    } catch {
      // fallback
    }

    try {
      execFileSync("pnpm", ["install", "--prefer-offline", ...storeArgs], {
        cwd: detachedDir,
        stdio: "pipe",
      });
    } catch {
      execFileSync("pnpm", ["install"], {
        cwd: detachedDir,
        stdio: "pipe",
      });
    }

    // 7. Run build across detached workspace
    execFileSync("pnpm", ["-r", "build"], {
      cwd: detachedDir,
      stdio: "pipe",
    });

    // 8. Run typecheck across detached workspace
    execFileSync("pnpm", ["-r", "typecheck"], {
      cwd: detachedDir,
      stdio: "pipe",
    });

    // 9. Run targeted builds for specific capability packages
    for (const pkg of ["@dn/settings", "@dn/data-catalog", "@dn/data-import"]) {
      execFileSync("pnpm", ["--filter", pkg, "build"], {
        cwd: detachedDir,
        stdio: "pipe",
      });
    }
  });

  describe("Transitive Package Closure Calculation", () => {
    it("calculates exact transitive closure for @dn/collaboration (@dn/collaboration, @dn/core, @dn/ui, @dn/plugin-sdk)", () => {
      const calculated = resolveTransitiveClosure(["@dn/collaboration"], { includeDev: true });
      const expected = new Set(["@dn/collaboration", "@dn/core", "@dn/ui", "@dn/plugin-sdk"]);
      assert.deepEqual(
        Array.from(calculated).sort(),
        Array.from(expected).sort(),
        "Transitive closure must match expected package set",
      );
    });

    it("calculates closure for @dn/settings (@dn/settings, @dn/core, @dn/ui, @dn/plugin-sdk)", () => {
      const calculated = resolveTransitiveClosure(["@dn/settings"], { includeDev: true });
      const expected = new Set(["@dn/settings", "@dn/core", "@dn/ui", "@dn/plugin-sdk"]);
      assert.deepEqual(
        Array.from(calculated).sort(),
        Array.from(expected).sort(),
        "Transitive closure for @dn/settings must match core, ui, plugin-sdk",
      );
    });

    it("calculates closure for @dn/data-catalog (@dn/data-catalog, @dn/core, @dn/ui, @dn/plugin-sdk)", () => {
      const calculated = resolveTransitiveClosure(["@dn/data-catalog"], { includeDev: true });
      const expected = new Set(["@dn/data-catalog", "@dn/core", "@dn/ui", "@dn/plugin-sdk"]);
      assert.deepEqual(
        Array.from(calculated).sort(),
        Array.from(expected).sort(),
        "Transitive closure for @dn/data-catalog must match core, ui, plugin-sdk",
      );
    });

    it("calculates closure for @dn/data-import (@dn/data-import, @dn/core, @dn/ui, @dn/plugin-sdk)", () => {
      const calculated = resolveTransitiveClosure(["@dn/data-import"], { includeDev: true });
      const expected = new Set(["@dn/data-import", "@dn/core", "@dn/ui", "@dn/plugin-sdk"]);
      assert.deepEqual(
        Array.from(calculated).sort(),
        Array.from(expected).sort(),
        "Transitive closure for @dn/data-import must match core, ui, plugin-sdk",
      );
    });

    it("calculates exact transitive closure for all capability packages including settings, data-catalog, and data-import closures", () => {
      const calculated = resolveTransitiveClosure(TARGET_CAPABILITY_PACKAGES, { includeDev: true });
      const expected = new Set([
        "@dn/core",
        "@dn/ui",
        "@dn/plugin-sdk",
        "@dn/collaboration",
        "@dn/settings",
        "@dn/data-catalog",
        "@dn/data-import",
        "@dn/analytics",
        "@dn/documents",
      ]);
      assert.deepEqual(
        Array.from(calculated).sort(),
        Array.from(expected).sort(),
        "Transitive closure must match expected 9-package capability closure",
      );

      // Verify no unrelated monorepo packages are included
      const bannedPackages = [
        "@dn/data-navigator",
        "@dn/desktop-shell",
        "@dn/electron-bridge",
        "@dn/ai-assistant",
        "@dn/ai-engine",
        "@dn/data-engine",
        "@dn/storage",
        "@dn/visualization",
        "electron",
      ];
      for (const banned of bannedPackages) {
        assert.ok(!calculated.has(banned), `Closure must not contain banned package ${banned}`);
      }
    });
  });

  describe("Self-Contained TypeScript Configurations", () => {
    it("verifies all copied packages have self-contained tsconfigs with zero references to tooling/typescript", async () => {
      for (const { folderName, name } of packagesInClosure) {
        const tsconfigPath = path.join(detachedDir, "packages", folderName, "tsconfig.json");
        assert.ok(fs.existsSync(tsconfigPath), `tsconfig.json must exist for ${name}`);

        const content = await readFile(tsconfigPath, "utf8");
        const parsed = JSON.parse(content);

        assert.ok(
          !content.includes("../../tooling/typescript"),
          `${name} tsconfig.json must not reference ../../tooling/typescript`,
        );
        assert.ok(
          !content.includes("tooling/typescript"),
          `${name} tsconfig.json must not reference tooling/typescript`,
        );
        assert.ok(
          !parsed.extends || !parsed.extends.includes("tooling/typescript"),
          `${name} tsconfig extends must not point to tooling/typescript`,
        );
      }
    });

    it("verifies standalone tsconfigs exist explicitly for packages/settings, packages/data-catalog, and packages/data-import", async () => {
      const targetPackagePaths = [
        "packages/settings",
        "packages/data-catalog",
        "packages/data-import",
        "packages/analytics",
        "packages/documents",
      ];
      for (const relPath of targetPackagePaths) {
        const tsconfigPath = path.join(detachedDir, relPath, "tsconfig.json");
        assert.ok(
          fs.existsSync(tsconfigPath),
          `Standalone tsconfig must exist at ${relPath}/tsconfig.json`,
        );
        const content = await readFile(tsconfigPath, "utf8");
        assert.ok(
          !content.includes("tooling/typescript"),
          `${relPath} tsconfig must not reference tooling/typescript`,
        );
      }
    });
  });

  describe("Detached Build and Typecheck Integrity", () => {
    it("verifies all copied packages have generated dist outputs in detached copy", async () => {
      for (const { folderName, name } of packagesInClosure) {
        const distDir = path.join(detachedDir, "packages", folderName, "dist");
        assert.ok(fs.existsSync(distDir), `dist directory must exist for ${name}`);
        const files = await readdir(distDir);
        assert.ok(files.length > 0, `dist directory must not be empty for ${name}`);
      }
    });

    it("verifies dist directories exist explicitly for packages/settings, packages/data-catalog, and packages/data-import", async () => {
      const targetPackagePaths = [
        "packages/settings",
        "packages/data-catalog",
        "packages/data-import",
        "packages/analytics",
        "packages/documents",
      ];
      for (const relPath of targetPackagePaths) {
        const distDir = path.join(detachedDir, relPath, "dist");
        assert.ok(fs.existsSync(distDir), `dist directory must exist at ${relPath}/dist`);
        const files = await readdir(distDir);
        assert.ok(files.length > 0, `dist directory at ${relPath}/dist must not be empty`);
      }
    });

    it("runs build and typecheck cleanly for @dn/settings, @dn/data-catalog, and @dn/data-import in detached workspace", () => {
      for (const pkg of ["@dn/settings", "@dn/data-catalog", "@dn/data-import"]) {
        const buildOut = execFileSync("pnpm", ["--filter", pkg, "build"], {
          cwd: detachedDir,
          encoding: "utf8",
          stdio: "pipe",
        });
        assert.ok(!buildOut.includes("ERR_PNPM"), `Build failed for ${pkg}`);

        const typecheckOut = execFileSync("pnpm", ["--filter", pkg, "typecheck"], {
          cwd: detachedDir,
          encoding: "utf8",
          stdio: "pipe",
        });
        assert.ok(!typecheckOut.includes("error TS"), `Typecheck failed for ${pkg}`);
      }
    });

    it("verifies zero parent traversal or monorepo leaks in copied source and dist files", async () => {
      const allFiles = await collectFiles(path.join(detachedDir, "packages"), (fileName) =>
        /\.(ts|tsx|js|cjs|mjs|d\.ts|d\.cts|d\.mts|json)$/.test(fileName),
      );

      assert.ok(allFiles.length > 0, "Detached packages must contain source and build files");

      for (const file of allFiles) {
        if (file.includes("node_modules")) continue;
        const content = await readFile(file, "utf8");

        assert.ok(
          !content.includes(monorepoRoot),
          `File ${path.relative(detachedDir, file)} contains leak of monorepo root path`,
        );
        assert.ok(
          !content.includes("@/"),
          `File ${path.relative(detachedDir, file)} contains root alias @/`,
        );
        assert.ok(
          !content.includes("apps/data-navigator"),
          `File ${path.relative(detachedDir, file)} references apps/data-navigator`,
        );
        assert.ok(
          !content.includes("../../apps/"),
          `File ${path.relative(detachedDir, file)} contains traversal ../../apps/`,
        );
        assert.ok(
          !content.includes("../../tooling/typescript"),
          `File ${path.relative(detachedDir, file)} references ../../tooling/typescript`,
        );

        // Check relative imports don't traverse outside their package
        if (/\.(js|cjs|mjs|d\.ts|d\.cts|d\.mts)$/.test(file)) {
          const importMatches = content.matchAll(
            /(?:(?:import|from)\s+["\x27]([^"\x27]+)["\x27]|require\(["\x27]([^"\x27]+)["\x27]\))/g,
          );
          for (const match of importMatches) {
            const specifier = match[1] || match[2];
            assert.ok(
              !specifier.includes("data-navigator"),
              `Forbidden import ${specifier} in ${file}`,
            );
            assert.ok(specifier !== "electron", `Forbidden import ${specifier} in ${file}`);

            if (specifier.startsWith(".")) {
              const resolved = path.resolve(path.dirname(file), specifier);
              const pkgRoot = file.substring(0, file.indexOf("/dist"));
              assert.ok(
                resolved.startsWith(pkgRoot),
                `Relative import in ${file} traverses outside package root: ${specifier}`,
              );
            }
          }
        }
      }
    });
  });

  describe("Exported TypeScript Declarations and Internal Resolution", () => {
    for (const { folderName, name } of [
      { name: "@dn/core", folderName: "core" },
      { name: "@dn/plugin-sdk", folderName: "plugin-sdk" },
      { name: "@dn/ui", folderName: "ui" },
      { name: "@dn/collaboration", folderName: "collaboration" },
      { name: "@dn/settings", folderName: "settings" },
      { name: "@dn/data-catalog", folderName: "data-catalog" },
      { name: "@dn/data-import", folderName: "data-import" },
      { name: "@dn/analytics", folderName: "analytics" },
      { name: "@dn/documents", folderName: "documents" },
    ]) {
      it(`verifies ${name} dist outputs contain expected declaration files`, async () => {
        const distDir = path.join(detachedDir, "packages", folderName, "dist");
        const files = await collectFiles(
          distDir,
          (fn) => fn.endsWith(".d.ts") || fn.endsWith(".d.cts") || fn.endsWith(".d.mts"),
        );
        assert.ok(
          files.length > 0,
          `${name} must emit TypeScript declaration files (.d.ts/.d.cts/.d.mts)`,
        );
      });
    }

    for (const { folderName, name } of [
      { name: "@dn/collaboration", folderName: "collaboration" },
      { name: "@dn/settings", folderName: "settings" },
      { name: "@dn/data-catalog", folderName: "data-catalog" },
      { name: "@dn/data-import", folderName: "data-import" },
      { name: "@dn/analytics", folderName: "analytics" },
      { name: "@dn/documents", folderName: "documents" },
    ]) {
      it(`verifies ${name} plugin export contains declaration file`, async () => {
        const pluginDts = path.join(
          detachedDir,
          "packages",
          folderName,
          "dist",
          "plugin",
          "index.d.ts",
        );
        assert.ok(fs.existsSync(pluginDts), `${name} must emit dist/plugin/index.d.ts`);
      });
    }

    if (!isTypesMode) {
      it.skip("verifies exported .d.ts declarations resolve and typecheck cleanly in consumer (run with --types to execute)", () => {});
      return;
    }

    it("verifies exported declarations resolve and typecheck cleanly in a consumer workspace package", async () => {
      // Create a consumer package in the detached workspace
      const consumerDir = path.join(detachedDir, "packages", "types-consumer");
      await mkdir(path.join(consumerDir, "src"), { recursive: true });

      await writeFile(
        path.join(consumerDir, "package.json"),
        JSON.stringify(
          {
            name: "types-consumer",
            version: "1.0.0",
            private: true,
            dependencies: {
              "@dn/collaboration": "workspace:*",
              "@dn/core": "workspace:*",
              "@dn/ui": "workspace:*",
              "@dn/plugin-sdk": "workspace:*",
              "@dn/settings": "workspace:*",
              "@dn/data-catalog": "workspace:*",
              "@dn/data-import": "workspace:*",
              "@dn/analytics": "workspace:*",
              "@dn/documents": "workspace:*",
            },
            devDependencies: {
              typescript: "catalog:",
              react: "catalog:",
              "react-dom": "catalog:",
              "@types/react": "catalog:",
              "@types/react-dom": "catalog:",
              "@types/node": "catalog:",
            },
          },
          null,
          2,
        ),
        "utf8",
      );

      await writeFile(
        path.join(consumerDir, "tsconfig.json"),
        JSON.stringify(
          {
            compilerOptions: {
              target: "ES2022",
              module: "ESNext",
              moduleResolution: "Bundler",
              lib: ["ES2022", "DOM", "DOM.Iterable"],
              jsx: "react-jsx",
              strict: true,
              skipLibCheck: false,
              noEmit: true,
              types: ["react", "react-dom", "node"],
            },
            include: ["src"],
          },
          null,
          2,
        ),
        "utf8",
      );

      await writeFile(
        path.join(consumerDir, "src", "index.ts"),
        `
import {
  InMemoryCollaborationService,
  canPerformAction,
  CollaborationWorkspace,
} from "@dn/collaboration";
import type { Participant, ParticipantRole, PresenceState } from "@dn/collaboration";
import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
import { settingsPluginDescriptor, SettingsView } from "@dn/settings/plugin";
import { catalogPluginDescriptor, CatalogExplorerView } from "@dn/data-catalog/plugin";
import { importPluginDescriptor, DataImportWizard } from "@dn/data-import/plugin";
import { analyticsPluginDescriptor, AnalyticsSummaryGrid } from "@dn/analytics/plugin";
import { documentsPluginDescriptor, OfficeTemplateCard } from "@dn/documents/plugin";
import type { FeaturePluginDescriptor } from "@dn/plugin-sdk";
import { formatBytes } from "@dn/core";
import type { ParsedData } from "@dn/core";
import { Button, cn } from "@dn/ui";
import { PluginRegistry, createPluginRegistry } from "@dn/plugin-sdk";
import type { ScreenContribution, CommandContribution } from "@dn/plugin-sdk";

// 1. Core types and functions
const data: ParsedData = {
  id: "data-1",
  fileId: "file-1",
  columns: ["col1", "col2"],
  rows: [{ col1: 1, col2: "val" }],
};
const formatted: string = formatBytes(1024);

// 2. Collaboration service and domain models
const user: Participant = {
  id: "u1",
  name: "Alice",
  role: "editor",
  color: "#ff0000",
  presence: "active",
  lastSeen: Date.now(),
};

const service = new InMemoryCollaborationService({ currentUser: user });
const actionAllowed: boolean = canPerformAction("editor", "edit");

// 3. Plugin SDK and descriptor registration across all capability packages
const registry: PluginRegistry = createPluginRegistry();
registry.register(collaborationPluginDescriptor);
registry.register(settingsPluginDescriptor);
registry.register(catalogPluginDescriptor);
registry.register(importPluginDescriptor);
registry.register(analyticsPluginDescriptor);
registry.register(documentsPluginDescriptor);

// 4. UI components and utilities
const className: string = cn("flex", "items-center");

export {
  service,
  actionAllowed,
  formatted,
  registry,
  className,
  data,
  SettingsView,
  CatalogExplorerView,
  DataImportWizard,
  AnalyticsSummaryGrid,
  OfficeTemplateCard,
};
`,
        "utf8",
      );

      // Re-install in detached workspace to link the consumer package
      let storeArgs = [];
      try {
        const storePath = execSync("pnpm store path", { encoding: "utf8" }).trim();
        if (storePath && fs.existsSync(storePath)) {
          storeArgs = ["--package-import-method", "copy", "--store-dir", storePath];
        }
      } catch {
        // fallback
      }

      try {
        execFileSync("pnpm", ["install", "--prefer-offline", ...storeArgs], {
          cwd: detachedDir,
          stdio: "pipe",
        });
      } catch {
        execFileSync("pnpm", ["install"], {
          cwd: detachedDir,
          stdio: "pipe",
        });
      }

      // Run tsc --noEmit in consumer package with skipLibCheck: false
      const tscOutput = execFileSync(
        "pnpm",
        ["--filter", "types-consumer", "exec", "tsc", "--noEmit"],
        {
          cwd: detachedDir,
          encoding: "utf8",
          stdio: "pipe",
        },
      );

      assert.ok(
        !tscOutput.includes("error TS"),
        `TypeScript compilation produced errors:\n${tscOutput}`,
      );
    });
  });
});
