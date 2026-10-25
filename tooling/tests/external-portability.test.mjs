import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../..");

const tempDirs = [];

async function createTempDir(prefix = "dn-portability-") {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function getDepDir(depName, searchPaths) {
  const entry = require.resolve(depName, { paths: searchPaths });
  let dir = path.dirname(entry);
  while (dir !== path.dirname(dir)) {
    const pkgJson = path.join(dir, "package.json");
    if (fs.existsSync(pkgJson)) {
      const data = JSON.parse(fs.readFileSync(pkgJson, "utf8"));
      if (data.name === depName) return dir;
    }
    dir = path.dirname(dir);
  }
  throw new Error(`Cannot find package root directory for dependency: ${depName}`);
}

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

function resolveWorkspaceClosure(initialPackageNames, { includeDev = false } = {}) {
  const closure = new Set();
  const queue = [...initialPackageNames];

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
        // Exclude tooling packages like typescript-config from feature source closure
        if (dep === "@dn/typescript-config") continue;
        if (!closure.has(dep)) {
          queue.push(dep);
        }
      }
    }
  }

  return closure;
}

describe("External Consumer Portability Contract", () => {
  const packagesToTest = [
    { name: "@dn/core", dirName: "core" },
    { name: "@dn/collaboration", dirName: "collaboration" },
  ];

  before(() => {
    // Ensure build artifacts are present for tested packages
    for (const { dirName } of packagesToTest) {
      const distDir = path.join(monorepoRoot, "packages", dirName, "dist");
      if (!fs.existsSync(distDir)) {
        execFileSync("pnpm", ["--filter", `@dn/${dirName}`, "build"], {
          cwd: monorepoRoot,
          stdio: "ignore",
        });
      }
    }
  });

  describe("Package Manifests and Dist Export Isolation", () => {
    for (const { name, dirName } of packagesToTest) {
      it(`verifies ${name} manifest exports and path references are isolated and valid`, async () => {
        const pkgDir = path.join(monorepoRoot, "packages", dirName);
        const manifestPath = path.join(pkgDir, "package.json");
        const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

        assert.equal(manifest.name, name);
        assert.ok(manifest.exports, `${name} must declare exports`);

        // Check banned dependencies
        const allDeps = {
          ...(manifest.dependencies || {}),
          ...(manifest.devDependencies || {}),
          ...(manifest.peerDependencies || {}),
        };
        assert.ok(!allDeps["data-navigator"], `${name} must not depend on data-navigator`);
        assert.ok(!allDeps["@dn/data-navigator"], `${name} must not depend on @dn/data-navigator`);
        assert.ok(!allDeps["electron"], `${name} must not depend on electron`);

        // Check all export target paths resolve on disk inside the package
        function checkExportTargets(exportsObj) {
          if (typeof exportsObj === "string") {
            assert.ok(
              exportsObj.startsWith("./"),
              `Export path must be relative starting with ./: ${exportsObj}`,
            );
            assert.ok(
              !exportsObj.includes(".."),
              `Export path must not contain path traversal: ${exportsObj}`,
            );
            assert.ok(
              !exportsObj.includes("apps/"),
              `Export path must not reference apps/: ${exportsObj}`,
            );
            const resolvedPath = path.join(pkgDir, exportsObj);
            assert.ok(
              fs.existsSync(resolvedPath),
              `Export target file does not exist on disk: ${resolvedPath}`,
            );
          } else if (typeof exportsObj === "object" && exportsObj !== null) {
            for (const val of Object.values(exportsObj)) {
              checkExportTargets(val);
            }
          }
        }

        checkExportTargets(manifest.exports);

        if (manifest.main) checkExportTargets(manifest.main);
        if (manifest.module) checkExportTargets(manifest.module);
        if (manifest.types) checkExportTargets(manifest.types);
      });

      it(`verifies ${name} dist outputs contain no monorepo root traversal or banned imports`, async () => {
        const pkgDir = path.join(monorepoRoot, "packages", dirName);
        const distDir = path.join(pkgDir, "dist");
        assert.ok(fs.existsSync(distDir), `Dist directory must exist for ${name}`);

        const distFiles = await collectFiles(distDir, (fileName) =>
          /\.(js|cjs|mjs|d\.ts|d\.cts|d\.mts)$/.test(fileName),
        );
        assert.ok(distFiles.length > 0, `No distribution files found in ${distDir}`);

        for (const file of distFiles) {
          const content = await readFile(file, "utf8");

          // Banned string patterns
          assert.ok(
            !content.includes("@/"),
            `Found root alias @/ in ${path.relative(monorepoRoot, file)}`,
          );
          assert.ok(
            !content.includes("apps/data-navigator"),
            `Found reference to apps/data-navigator in ${path.relative(monorepoRoot, file)}`,
          );
          assert.ok(
            !content.includes("../../apps/"),
            `Found traversal to apps/ in ${path.relative(monorepoRoot, file)}`,
          );

          // Check requires and imports
          const importMatches = content.matchAll(
            /(?:(?:import|from)\s+["\x27]([^"\x27]+)["\x27]|require\(["\x27]([^"\x27]+)["\x27]\))/g,
          );

          for (const match of importMatches) {
            const specifier = match[1] || match[2];
            assert.ok(
              !specifier.includes("data-navigator"),
              `Dist file ${file} imports data-navigator specifier: ${specifier}`,
            );
            assert.ok(
              specifier !== "electron",
              `Dist file ${file} imports electron specifier: ${specifier}`,
            );

            if (specifier.startsWith(".")) {
              const resolved = path.resolve(path.dirname(file), specifier);
              assert.ok(
                resolved.startsWith(distDir),
                `Dist relative import traverses outside dist directory: ${specifier} in ${file}`,
              );
            }
          }
        }
      });
    }
  });

  describe("External Consumer Import and Execution", () => {
    it("imports and executes @dn/core dist build outputs in pure isolation", async () => {
      const coreMjsPath = path.join(monorepoRoot, "packages/core/dist/index.mjs");
      const coreCjsPath = path.join(monorepoRoot, "packages/core/dist/index.cjs");

      assert.ok(fs.existsSync(coreMjsPath), "core index.mjs must exist");
      assert.ok(fs.existsSync(coreCjsPath), "core index.cjs must exist");

      // ESM import
      const coreEsm = await import("file://" + coreMjsPath);
      assert.equal(typeof coreEsm.formatBytes, "function");
      assert.equal(coreEsm.formatBytes(0), "0 B");
      assert.equal(coreEsm.formatBytes(1024), "1.0 KB");
      assert.equal(coreEsm.formatBytes(1024 * 1024), "1.0 MB");
      assert.equal(coreEsm.formatBytes(-5), "—");

      // CJS require
      const coreCjs = require(coreCjsPath);
      assert.equal(typeof coreCjs.formatBytes, "function");
      assert.equal(coreCjs.formatBytes(2048), "2.0 KB");
    });

    it("imports and executes @dn/collaboration build outputs in a simulated external consumer", async () => {
      const consumerDir = await createTempDir("dn-external-consumer-");
      const nmDir = path.join(consumerDir, "node_modules");
      const dnNmDir = path.join(nmDir, "@dn");
      await mkdir(dnNmDir, { recursive: true });

      // Link workspace packages into consumer node_modules/@dn
      await fs.promises.symlink(
        path.join(monorepoRoot, "packages/collaboration"),
        path.join(dnNmDir, "collaboration"),
        "dir",
      );
      await fs.promises.symlink(
        path.join(monorepoRoot, "packages/core"),
        path.join(dnNmDir, "core"),
        "dir",
      );
      await fs.promises.symlink(
        path.join(monorepoRoot, "packages/ui"),
        path.join(dnNmDir, "ui"),
        "dir",
      );

      // Link external peer dependencies from apps/collaboration (react, react-dom)
      const reactDir = path.join(monorepoRoot, "apps/collaboration/node_modules/react");
      const reactDomDir = path.join(monorepoRoot, "apps/collaboration/node_modules/react-dom");
      await fs.promises.symlink(reactDir, path.join(nmDir, "react"), "dir");
      await fs.promises.symlink(reactDomDir, path.join(nmDir, "react-dom"), "dir");

      // Ensure no Electron or Data Navigator exists in consumer
      assert.ok(!fs.existsSync(path.join(nmDir, "electron")));
      assert.ok(!fs.existsSync(path.join(nmDir, "data-navigator")));
      assert.ok(!fs.existsSync(path.join(dnNmDir, "data-navigator")));

      // Create consumer test script
      const consumerScript = path.join(consumerDir, "run-consumer.mjs");
      await writeFile(
        consumerScript,
        `
import { InMemoryCollaborationService, canPerformAction, CollaborationWorkspace } from "@dn/collaboration";
import { formatBytes } from "@dn/core";

// 1. Verify symbol exports
if (typeof InMemoryCollaborationService !== "function") {
  throw new Error("InMemoryCollaborationService is not exported as a constructor");
}
if (typeof CollaborationWorkspace !== "function") {
  throw new Error("CollaborationWorkspace component is not exported");
}
if (typeof canPerformAction !== "function") {
  throw new Error("canPerformAction is not exported");
}

// 2. Verify permission rules
if (!canPerformAction("host", "archive_room")) throw new Error("host must be allowed archive_room");
if (canPerformAction("viewer", "archive_room")) throw new Error("viewer must not be allowed archive_room");
if (!canPerformAction("editor", "edit")) throw new Error("editor must be allowed edit");
if (canPerformAction("commenter", "edit")) throw new Error("commenter must not be allowed edit");

// 3. Verify service lifecycle and operations
const service = new InMemoryCollaborationService({
  currentUser: { id: "ext-host-1", name: "External Host", role: "host", color: "#10B981" }
});

await service.connect("external-room-99");
const participants = service.getParticipants();
if (participants.length !== 1 || participants[0].id !== "ext-host-1") {
  throw new Error("Unexpected participants list in external consumer");
}

await service.addComment(null, "Portable test comment from external consumer");
const threads = service.getCommentThreads();
if (threads.length !== 1 || threads[0].content !== "Portable test comment from external consumer") {
  throw new Error("Unexpected comment thread content in external consumer");
}

await service.resolveComment(threads[0].id);
if (!service.getCommentThreads()[0].resolved) {
  throw new Error("Comment thread should be resolved");
}

await service.disconnect();
if (service.getWorkspaceId() !== null) {
  throw new Error("WorkspaceId should be null after disconnect");
}

// 4. Verify core helper
if (formatBytes(1024 * 50) !== "50.0 KB") {
  throw new Error("Unexpected formatBytes result: " + formatBytes(1024 * 50));
}

console.log("EXTERNAL CONSUMER VERIFICATION SUCCESSFUL");
`,
        "utf8",
      );

      const output = execFileSync("node", ["run-consumer.mjs"], {
        cwd: consumerDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });

      assert.ok(
        output.includes("EXTERNAL CONSUMER VERIFICATION SUCCESSFUL"),
        `Consumer execution did not log success: ${output}`,
      );
    });
  });

  describe("Source-Copy Export Simulation and Closure Verification", () => {
    it("calculates transitive workspace package closure with no undeclared workspace packages", () => {
      const coreClosure = resolveWorkspaceClosure(["@dn/core"]);
      assert.deepEqual(Array.from(coreClosure), ["@dn/core"]);

      const collabRuntimeClosure = resolveWorkspaceClosure(["@dn/collaboration"], {
        includeDev: false,
      });
      assert.deepEqual(
        Array.from(collabRuntimeClosure).sort(),
        ["@dn/collaboration", "@dn/core", "@dn/ui"].sort(),
      );

      const collabSourceClosure = resolveWorkspaceClosure(["@dn/collaboration"], {
        includeDev: true,
      });
      assert.ok(collabSourceClosure.has("@dn/collaboration"));
      assert.ok(collabSourceClosure.has("@dn/core"));
      assert.ok(collabSourceClosure.has("@dn/ui"));
      assert.ok(collabSourceClosure.has("@dn/plugin-sdk"));

      // Verify absence of undeclared or desktop packages in either closure
      const bannedPackages = [
        "@dn/data-navigator",
        "@dn/desktop-shell",
        "@dn/electron-bridge",
        "@dn/ai-assistant",
        "@dn/ai-engine",
        "@dn/analytics",
        "@dn/data-engine",
        "@dn/data-catalog",
        "@dn/data-import",
        "@dn/documents",
        "@dn/settings",
        "@dn/storage",
        "@dn/visualization",
      ];

      for (const banned of bannedPackages) {
        assert.ok(
          !collabSourceClosure.has(banned),
          `Workspace closure must not contain desktop/unrelated package: ${banned}`,
        );
      }
    });

    it("simulates source-copy export: package bundle closure has zero unresolvable imports or monorepo leaks", async () => {
      const exportStagingDir = await createTempDir("dn-source-export-");
      const closure = resolveWorkspaceClosure(["@dn/collaboration", "@dn/core"], {
        includeDev: true,
      });

      // Copy source trees of the closure into staging
      for (const pkgName of closure) {
        const folderName = pkgName.replace(/^@dn\//, "");
        const sourcePkgDir = path.join(monorepoRoot, "packages", folderName);
        const targetPkgDir = path.join(exportStagingDir, "packages", folderName);

        await cp(sourcePkgDir, targetPkgDir, {
          recursive: true,
          filter: (src) =>
            !src.includes("node_modules") && !src.includes(".turbo") && !src.includes("dist"),
        });

        const manifestPath = path.join(targetPkgDir, "package.json");
        const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

        // Check declared dependencies against closure and third-party list
        const declaredDeps = {
          ...(manifest.dependencies || {}),
          ...(manifest.peerDependencies || {}),
          ...(manifest.devDependencies || {}),
        };

        for (const [dep] of Object.entries(declaredDeps)) {
          if (dep.startsWith("@dn/")) {
            if (dep === "@dn/typescript-config") continue;
            assert.ok(
              closure.has(dep),
              `Exported package ${pkgName} declares workspace dependency ${dep} outside closure`,
            );
          } else {
            assert.ok(
              !dep.includes("data-navigator") && dep !== "electron",
              `Exported package ${pkgName} depends on banned dependency: ${dep}`,
            );
          }
        }
      }

      // Traverse all copied TypeScript and JavaScript source files in the exported closure
      const stagedSrcFiles = await collectFiles(
        path.join(exportStagingDir, "packages"),
        (fileName) => /\.(ts|tsx|js|mjs)$/.test(fileName) && !fileName.includes(".test."),
      );

      assert.ok(stagedSrcFiles.length > 0, "No staged source files found in export closure");

      for (const filePath of stagedSrcFiles) {
        const fileContent = await readFile(filePath, "utf8");

        // Disallow root aliases or traversal
        assert.ok(!fileContent.includes("@/"), `Found root alias @/ in staged file: ${filePath}`);
        assert.ok(
          !fileContent.includes("apps/data-navigator"),
          `Found apps/data-navigator in staged file: ${filePath}`,
        );

        // Find all module specifiers
        const matches = fileContent.matchAll(
          /(?:import|export)\s+(?:(?:[\s\w{},*]+)\s+from\s+)?["\x27]([^"\x27]+)["\x27]/g,
        );

        const currentPkgDir = filePath.substring(
          0,
          filePath.indexOf("/src/") > -1
            ? filePath.indexOf("/src/")
            : filePath.lastIndexOf("/packages/") +
                "/packages/".length +
                filePath.split("/packages/")[1].indexOf("/"),
        );

        for (const match of matches) {
          const specifier = match[1];

          if (specifier.startsWith(".")) {
            // Relative import: must resolve inside current package directory
            const resolvedPath = path.resolve(path.dirname(filePath), specifier);
            assert.ok(
              resolvedPath.startsWith(currentPkgDir),
              `Relative import in ${filePath} traverses outside package: ${specifier}`,
            );

            // Must match an existing source file (.ts, .tsx, or exact)
            const exists =
              fs.existsSync(resolvedPath) ||
              fs.existsSync(resolvedPath + ".ts") ||
              fs.existsSync(resolvedPath + ".tsx") ||
              fs.existsSync(resolvedPath.replace(/\.js$/, ".ts")) ||
              fs.existsSync(resolvedPath.replace(/\.js$/, ".tsx"));

            assert.ok(exists, `Relative import in ${filePath} could not be resolved: ${specifier}`);
          } else if (specifier.startsWith("@dn/")) {
            // Workspace package import: must be part of the exported closure
            assert.ok(
              closure.has(specifier),
              `File ${filePath} imports workspace package outside export closure: ${specifier}`,
            );
          } else {
            // External package import: must not be banned
            assert.ok(
              !specifier.includes("data-navigator") && specifier !== "electron",
              `File ${filePath} imports banned specifier: ${specifier}`,
            );
          }
        }
      }
    });
  });
});
