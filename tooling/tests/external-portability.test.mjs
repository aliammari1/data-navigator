import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire, isBuiltin } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../..");
const monorepoRealRoot = fs.realpathSync(monorepoRoot);

const tempDirs = [];

async function createTempDir(prefix = "dn-portability-") {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

after(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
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

function importedPackages(source) {
  const packages = new Set();
  const imports = source.matchAll(
    /\b(?:from[ \t]*|import[ \t]*\([ \t]*|import[ \t]*|require[ \t]*\([ \t]*)["']([^"'\r\n\s]+)["']/g,
  );
  for (const [, specifier] of imports) {
    if (specifier.startsWith(".") || specifier.startsWith("/") || isBuiltin(specifier)) {
      continue;
    }
    const packageName = specifier.startsWith("@")
      ? specifier.split("/").slice(0, 2).join("/")
      : specifier.split("/")[0];
    packages.add(packageName);
  }
  return packages;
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
        if (!closure.has(dep)) {
          queue.push(dep);
        }
      }
    }
  }

  return closure;
}

let packDir = null;
const tarballMap = new Map();

async function ensurePackedTarballs() {
  if (packDir && tarballMap.size >= 15) return;

  const packagesToBuildAndPack = [
    { name: "@dn/core", dirName: "core" },
    { name: "@dn/ui", dirName: "ui" },
    { name: "@dn/plugin-sdk", dirName: "plugin-sdk" },
    { name: "@dn/collaboration", dirName: "collaboration" },
    { name: "@dn/settings", dirName: "settings" },
    { name: "@dn/data-catalog", dirName: "data-catalog" },
    { name: "@dn/data-import", dirName: "data-import" },
    { name: "@dn/analytics", dirName: "analytics" },
    { name: "@dn/documents", dirName: "documents" },
    { name: "@dn/desktop", dirName: "desktop" },
    { name: "@dn/ai-engine", dirName: "ai-engine" },
    { name: "@dn/data-engine", dirName: "data-engine" },
    { name: "@dn/storage", dirName: "storage" },
    { name: "@dn/visualization", dirName: "visualization" },
    { name: "@dn/ai-assistant", dirName: "ai-assistant" },
  ];

  for (const { name } of packagesToBuildAndPack) {
    execFileSync("bun", ["run", "--filter", name, "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  }

  packDir = await createTempDir("dn-packed-tarballs-");

  for (const { name, dirName } of packagesToBuildAndPack) {
    execFileSync("bun", ["pm", "pack", "--destination", packDir], {
      cwd: path.join(monorepoRoot, "packages", dirName),
      stdio: "pipe",
    });
  }

  const filesInTmp = await readdir(packDir);
  for (const { name } of packagesToBuildAndPack) {
    const shortName = name.replace(/^@dn\//, "");
    const match = filesInTmp.find((f) => f.startsWith(`dn-${shortName}-`) && f.endsWith(".tgz"));
    assert.ok(
      match,
      `Expected packed tarball for ${name} matching dn-${shortName}-*.tgz in ${packDir}`,
    );
    tarballMap.set(name, path.join(packDir, match));
  }
}

let cachedConsumerDir = null;

async function getOrCreateDetachedConsumer() {
  if (cachedConsumerDir) return cachedConsumerDir;

  await ensurePackedTarballs();

  const consumerDir = await createTempDir("dn-external-consumer-");
  const tarballPaths = [
    tarballMap.get("@dn/core"),
    tarballMap.get("@dn/ui"),
    tarballMap.get("@dn/plugin-sdk"),
    tarballMap.get("@dn/collaboration"),
    tarballMap.get("@dn/settings"),
    tarballMap.get("@dn/data-catalog"),
    tarballMap.get("@dn/data-import"),
    tarballMap.get("@dn/analytics"),
    tarballMap.get("@dn/documents"),
    tarballMap.get("@dn/desktop"),
    tarballMap.get("@dn/ai-engine"),
    tarballMap.get("@dn/data-engine"),
    tarballMap.get("@dn/storage"),
    tarballMap.get("@dn/visualization"),
    tarballMap.get("@dn/ai-assistant"),
  ];
  const tarballDependencies = Object.fromEntries(
    [
      "@dn/core",
      "@dn/ui",
      "@dn/plugin-sdk",
      "@dn/collaboration",
      "@dn/settings",
      "@dn/data-catalog",
      "@dn/data-import",
      "@dn/analytics",
      "@dn/documents",
      "@dn/desktop",
      "@dn/ai-engine",
      "@dn/data-engine",
      "@dn/storage",
      "@dn/visualization",
      "@dn/ai-assistant",
    ].map((name, index) => [name, `file:${tarballPaths[index]}`]),
  );
  await writeFile(
    path.join(consumerDir, "package.json"),
    JSON.stringify(
      {
        name: "external-consumer-app",
        version: "1.0.0",
        type: "module",
        private: true,
        dependencies: tarballDependencies,
        overrides: tarballDependencies,
      },
      null,
      2,
    ),
    "utf8",
  );

  try {
    execFileSync("bun", ["install", "--offline"], {
      cwd: consumerDir,
      stdio: "pipe",
    });
  } catch {
    execFileSync("bun", ["install"], {
      cwd: consumerDir,
      stdio: "pipe",
    });
  }

  // Disallow workspace symlinks into the monorepo root
  const dnNmDir = path.join(consumerDir, "node_modules", "@dn");
  assert.ok(fs.existsSync(dnNmDir), "Consumer node_modules/@dn directory must exist");
  for (const pkgShort of [
    "core",
    "ui",
    "plugin-sdk",
    "collaboration",
    "settings",
    "data-catalog",
    "data-import",
    "analytics",
    "documents",
    "desktop",
    "ai-engine",
    "ai-assistant",
  ]) {
    const installedPath = path.join(dnNmDir, pkgShort);
    assert.ok(fs.existsSync(installedPath), `@dn/${pkgShort} must exist in consumer`);
    const lstat = fs.lstatSync(installedPath);
    assert.ok(
      !lstat.isSymbolicLink(),
      `Installed @dn/${pkgShort} must not be a workspace symlink; expected extracted tarball`,
    );
  }

  // Pure isolation assertion: no symlinks or realpaths anywhere in consumer point back to monorepo
  function assertNoMonorepoLeaks(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const real = fs.realpathSync(full);
      assert.ok(
        !real.startsWith(monorepoRealRoot),
        `Found path pointing back to monorepo root: ${full} -> ${real}`,
      );
      if (entry.isSymbolicLink()) {
        const symlinkTarget = fs.readlinkSync(full);
        assert.ok(
          !real.startsWith(monorepoRealRoot),
          `Found symlink pointing back to monorepo root: ${full} -> ${symlinkTarget} (real: ${real})`,
        );
      }
      if (entry.isDirectory() && !entry.isSymbolicLink()) {
        assertNoMonorepoLeaks(full);
      }
    }
  }

  assertNoMonorepoLeaks(consumerDir);

  // Ensure no electron or Data Navigator exists in consumer
  const nmDir = path.join(consumerDir, "node_modules");
  assert.ok(!fs.existsSync(path.join(nmDir, "electron")), "Consumer must not contain electron");
  assert.ok(
    !fs.existsSync(path.join(nmDir, "data-navigator")),
    "Consumer must not contain data-navigator",
  );
  assert.ok(
    !fs.existsSync(path.join(dnNmDir, "data-navigator")),
    "Consumer must not contain @dn/data-navigator",
  );

  cachedConsumerDir = consumerDir;
  return consumerDir;
}

async function runDirectCollaborationConsumerTest() {
  const consumerDir = await getOrCreateDetachedConsumer();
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
if (formatBytes(1024 * 50) !== "50,0 KB") {
  throw new Error("Unexpected formatBytes result: " + formatBytes(1024 * 50));
}

console.log("EXTERNAL CONSUMER VERIFICATION SUCCESSFUL");
`,
    "utf8",
  );

  const output = execFileSync("bun", ["run-consumer.mjs"], {
    cwd: consumerDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  assert.ok(
    output.includes("EXTERNAL CONSUMER VERIFICATION SUCCESSFUL"),
    `Consumer execution did not log success: ${output}`,
  );
}

async function runPluginCollaborationConsumerTest() {
  const consumerDir = await getOrCreateDetachedConsumer();
  const pluginScript = path.join(consumerDir, "run-plugin.mjs");
  await writeFile(
    pluginScript,
    `
import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";

// 1. Verify descriptor shape
if (!collaborationPluginDescriptor || typeof collaborationPluginDescriptor !== "object") {
  throw new Error("collaborationPluginDescriptor is not exported as an object");
}

if (collaborationPluginDescriptor.id !== "collaboration") {
  throw new Error("Expected plugin id 'collaboration', got " + collaborationPluginDescriptor.id);
}
if (collaborationPluginDescriptor.name !== "Real-time Collaboration") {
  throw new Error("Expected plugin name 'Real-time Collaboration', got " + collaborationPluginDescriptor.name);
}
if (collaborationPluginDescriptor.version !== "1.0.0") {
  throw new Error("Expected plugin version '1.0.0', got " + collaborationPluginDescriptor.version);
}

// 2. Verify requiredServices
if (!Array.isArray(collaborationPluginDescriptor.requiredServices) ||
    !collaborationPluginDescriptor.requiredServices.includes("collaborationService")) {
  throw new Error("collaborationPluginDescriptor must require collaborationService");
}

// 3. Verify contributions
const contributions = collaborationPluginDescriptor.contributions;
if (!contributions || typeof contributions !== "object") {
  throw new Error("Plugin contributions object missing");
}

// 3a. Screens
if (!Array.isArray(contributions.screens) || contributions.screens.length === 0) {
  throw new Error("Plugin screens contributions missing or empty");
}
const screen = contributions.screens.find(s => s.id === "collaboration.workspace");
if (!screen) throw new Error("collaboration.workspace screen not found");
if (typeof screen.component !== "function") {
  throw new Error("Screen component must be a valid React component function");
}
if (screen.route !== "/dashboard/collaborative") {
  throw new Error("Unexpected screen route: " + screen.route);
}

// 3b. Commands
if (!Array.isArray(contributions.commands) || contributions.commands.length === 0) {
  throw new Error("Plugin commands contributions missing or empty");
}
const inviteCmd = contributions.commands.find(c => c.id === "collab.invite");
if (!inviteCmd || typeof inviteCmd.handler !== "function") {
  throw new Error("collab.invite command or handler missing");
}
const inviteResult = inviteCmd.handler();
if (inviteResult?.action !== "open_invite_dialog") {
  throw new Error("Unexpected invite command handler result: " + JSON.stringify(inviteResult));
}

const toggleCmd = contributions.commands.find(c => c.id === "collab.toggle-panel");
if (!toggleCmd || typeof toggleCmd.handler !== "function") {
  throw new Error("collab.toggle-panel command or handler missing");
}
const toggleResult = toggleCmd.handler();
if (toggleResult?.action !== "toggle_panel") {
  throw new Error("Unexpected toggle command handler result: " + JSON.stringify(toggleResult));
}

// 3c. Navigation
if (!Array.isArray(contributions.navigation) || contributions.navigation.length === 0) {
  throw new Error("Plugin navigation contributions missing or empty");
}
const nav = contributions.navigation.find(n => n.id === "nav.collaboration");
if (!nav || nav.path !== "/dashboard/collaborative") {
  throw new Error("nav.collaboration missing or invalid path");
}

console.log("EXTERNAL PLUGIN CONSUMER VERIFICATION SUCCESSFUL");
`,
    "utf8",
  );

  const output = execFileSync("bun", ["run-plugin.mjs"], {
    cwd: consumerDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  assert.ok(
    output.includes("EXTERNAL PLUGIN CONSUMER VERIFICATION SUCCESSFUL"),
    `Plugin consumer execution did not log success: ${output}`,
  );
}

describe("External Consumer Portability Contract", () => {
  const packagesToTest = [
    { name: "@dn/core", dirName: "core" },
    { name: "@dn/ui", dirName: "ui" },
    { name: "@dn/plugin-sdk", dirName: "plugin-sdk" },
    { name: "@dn/collaboration", dirName: "collaboration" },
    { name: "@dn/settings", dirName: "settings" },
    { name: "@dn/data-catalog", dirName: "data-catalog" },
    { name: "@dn/data-import", dirName: "data-import" },
    { name: "@dn/analytics", dirName: "analytics" },
    { name: "@dn/documents", dirName: "documents" },
    { name: "@dn/desktop", dirName: "desktop" },
    { name: "@dn/ai-engine", dirName: "ai-engine" },
    { name: "@dn/ai-assistant", dirName: "ai-assistant" },
  ];

  before(async () => {
    await ensurePackedTarballs();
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
        assert.ok(!allDeps.electron, `${name} must not depend on electron`);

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
            // Wildcard subpath targets (e.g. `./dist/ai-elements/*.js`) resolve to their directory.
            const resolvedPath = path.join(pkgDir, exportsObj.replace(/\/?\*[^/]*$/, ""));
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

      it(`declares every runtime and type import shipped by ${name}`, async () => {
        const consumerDir = await getOrCreateDetachedConsumer();
        const pkgDir = path.join(consumerDir, "node_modules", "@dn", dirName);
        const manifest = JSON.parse(await readFile(path.join(pkgDir, "package.json"), "utf8"));
        const declared = {
          ...manifest.dependencies,
          ...manifest.peerDependencies,
          ...manifest.optionalDependencies,
        };
        const files = await collectFiles(path.join(pkgDir, "dist"), (fileName) =>
          /\.(?:js|cjs|mjs|d\.ts|d\.cts|d\.mts)$/.test(fileName),
        );
        assert.ok(
          files.some((file) => /\.(?:js|cjs|mjs)$/.test(file)),
          `${name} must ship runtime files`,
        );
        assert.ok(
          files.some((file) => /\.d\.(?:ts|cts|mts)$/.test(file)),
          `${name} must ship declarations`,
        );

        for (const file of files) {
          for (const dependency of importedPackages(await readFile(file, "utf8"))) {
            assert.ok(
              Object.hasOwn(declared, dependency),
              `${path.relative(consumerDir, file)} imports ${dependency} without a published dependency`,
            );
          }
        }
      });
    }
  });

  describe("External Consumer Import and Execution", () => {
    it("runs collaboration, desktop, and AI APIs from packed tarballs outside the checkout", async () => {
      const consumerDir = await getOrCreateDetachedConsumer();
      execFileSync(
        "bun",
        [
          "--input-type=module",
          "-e",
          `import assert from "node:assert/strict";
import { InMemoryCollaborationService } from "@dn/collaboration";
import { contributionCounts } from "@dn/collaboration/model";
import { computeSnapZones, layoutDesktopIcons, maximizedRectForCanvas } from "@dn/desktop/model";
import { extractJsonBlock } from "@dn/ai-engine";
import { buildMoudirSystemPrompt } from "@dn/ai-assistant";
import { parseThinking } from "@dn/ai-assistant/model";
import { buildFolderIndex } from "@dn/data-catalog/model";
import { sniffDelimiterFromText } from "@dn/data-import/model";
assert.equal(typeof InMemoryCollaborationService, "function");
assert.equal(contributionCounts([], []).size, 0);
assert.equal(buildFolderIndex([]).byId.size, 0);
assert.equal(sniffDelimiterFromText('a|b\\n1|2'), '|');
assert.deepEqual(maximizedRectForCanvas({ w: 800, h: 572, usableH: 476 }), { x: 8, y: 8, w: 784, h: 460 });
assert.deepEqual(computeSnapZones({ width: 800, height: 600 }).left, { x: 0, y: 0, w: 400, h: 600 });
assert.deepEqual(layoutDesktopIcons(['one'], {}, { width: 800, height: 600 }), { one: { x: 16, y: 16 } });
assert.equal(extractJsonBlock('result: {"ok":true}'), '{"ok":true}');
assert.match(buildMoudirSystemPrompt(), /Moudir/);
assert.equal(parseThinking('<think>working</think>answer').cleanContent, 'answer');`,
        ],
        { cwd: consumerDir, stdio: "pipe" },
      );
    });

    it("imports and executes @dn/core dist build outputs in pure isolation", async () => {
      const coreMjsPath = path.join(monorepoRoot, "packages/core/dist/index.mjs");
      const coreCjsPath = path.join(monorepoRoot, "packages/core/dist/index.cjs");

      assert.ok(fs.existsSync(coreMjsPath), "core index.mjs must exist");
      assert.ok(fs.existsSync(coreCjsPath), "core index.cjs must exist");

      // ESM import
      const coreEsm = await import("file://" + coreMjsPath);
      assert.equal(typeof coreEsm.formatBytes, "function");
      assert.equal(coreEsm.formatBytes(0), "0 B");
      assert.equal(coreEsm.formatBytes(1024), "1,0 KB");
      assert.equal(coreEsm.formatBytes(1024 * 1024), "1,0 MB");
      assert.equal(coreEsm.formatBytes(-5), "—");

      // CJS require
      const coreCjs = require(coreCjsPath);
      assert.equal(typeof coreCjs.formatBytes, "function");
      assert.equal(coreCjs.formatBytes(2048), "2,0 KB");
    });

    it("imports and executes @dn/collaboration build outputs in a simulated external consumer", async () => {
      await runDirectCollaborationConsumerTest();
    });

    it("imports and executes @dn/collaboration/plugin descriptor in a simulated external consumer", async () => {
      await runPluginCollaborationConsumerTest();
    });

    it("typechecks collaboration plugin declarations in a detached consumer", async () => {
      const consumerDir = await getOrCreateDetachedConsumer();
      await writeFile(
        path.join(consumerDir, "plugin-types.ts"),
        'import { collaborationPluginDescriptor, type FeaturePluginDescriptor } from "@dn/collaboration/plugin";\nexport const plugin: FeaturePluginDescriptor = collaborationPluginDescriptor;\n',
      );
      await writeFile(
        path.join(consumerDir, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            target: "ES2022",
            strict: true,
            skipLibCheck: false,
            noEmit: true,
          },
          include: ["plugin-types.ts"],
        }),
      );
      execFileSync(
        "bun",
        [path.join(monorepoRoot, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"],
        {
          cwd: consumerDir,
          stdio: "pipe",
        },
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
        [
          "@dn/analytics",
          "@dn/collaboration",
          "@dn/core",
          "@dn/plugin-sdk",
          "@dn/storage",
          "@dn/ui",
          "@dn/visualization",
        ].sort(),
      );

      const collabSourceClosure = resolveWorkspaceClosure(["@dn/collaboration"], {
        includeDev: true,
      });
      assert.ok(collabSourceClosure.has("@dn/collaboration"));
      assert.ok(collabSourceClosure.has("@dn/core"));
      assert.ok(collabSourceClosure.has("@dn/ui"));
      assert.ok(collabSourceClosure.has("@dn/plugin-sdk"));

      const multiFeatureSourceClosure = resolveWorkspaceClosure(
        ["@dn/collaboration", "@dn/settings", "@dn/data-catalog", "@dn/data-import"],
        { includeDev: true },
      );
      assert.ok(multiFeatureSourceClosure.has("@dn/collaboration"));
      assert.ok(multiFeatureSourceClosure.has("@dn/settings"));
      assert.ok(multiFeatureSourceClosure.has("@dn/data-catalog"));
      assert.ok(multiFeatureSourceClosure.has("@dn/data-import"));
      assert.ok(multiFeatureSourceClosure.has("@dn/core"));
      assert.ok(multiFeatureSourceClosure.has("@dn/ui"));
      assert.ok(multiFeatureSourceClosure.has("@dn/plugin-sdk"));

      // Verify absence of undeclared or desktop packages in either closure
      const bannedPackages = [
        "@dn/data-navigator",
        "@dn/desktop",
        "@dn/desktop-bridge",
        "@dn/ai-assistant",
        "@dn/ai-engine",
        "@dn/data-catalog",
        "@dn/data-import",
        "@dn/documents",
        "@dn/settings",
      ];

      for (const banned of bannedPackages) {
        assert.ok(
          !collabSourceClosure.has(banned),
          `Workspace closure must not contain desktop/unrelated package: ${banned}`,
        );
      }

      for (const banned of [
        "@dn/data-navigator",
        "@dn/desktop",
        "@dn/desktop-bridge",
        "@dn/ai-assistant",
        "@dn/ai-engine",
      ]) {
        assert.ok(
          !multiFeatureSourceClosure.has(banned),
          `Multi-feature closure must not contain desktop/unrelated package: ${banned}`,
        );
      }
    });

    it("simulates source-copy export: package bundle closure has zero unresolvable imports or monorepo leaks", async () => {
      const exportStagingDir = await createTempDir("dn-source-export-");
      const closure = resolveWorkspaceClosure(
        ["@dn/collaboration", "@dn/core", "@dn/settings", "@dn/data-catalog", "@dn/data-import"],
        {
          includeDev: true,
        },
      );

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
              closure.has(specifier.split("/").slice(0, 2).join("/")),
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

describe("@dn/visualization built distribution", () => {
  const visualizationDir = path.join(monorepoRoot, "packages/visualization");
  const distDir = path.join(visualizationDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/visualization", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the pure entrypoint (ESM and CJS) without UI, app, or native imports", async () => {
    const esm = await import(`file://${path.join(distDir, "index.js")}`);
    const cjs = require(path.join(distDir, "index.cjs"));
    for (const entry of [esm, cjs]) {
      assert.equal(typeof entry.echarts?.init, "function");
      assert.equal(typeof entry.translateNaturalLanguageToSql, "function");
      assert.equal(typeof entry.exportQueryResultsToCsv, "function");
      assert.equal(entry.useWidgetRegistry, undefined, "pure entrypoint must not ship UI stores");
    }
  });

  it("marks UI entrypoints with 'use client' and exposes the single widget registry", async () => {
    for (const file of ["ui/index.js", "ui/index.cjs"]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(
      await readFile(path.join(visualizationDir, "package.json"), "utf8"),
    );
    assert.deepEqual(Object.keys(manifest.exports), [".", "./ui"]);
    for (const peer of ["react", "react-dom", "zustand", "echarts"]) {
      assert.ok(manifest.peerDependencies[peer], `${peer} must be a declared peer dependency`);
    }
  });

  it("ships declarations and imports only declared packages, with no app or native specifiers", async () => {
    const manifest = JSON.parse(
      await readFile(path.join(visualizationDir, "package.json"), "utf8"),
    );
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    assert.ok(
      files.some((file) => /\.d\.ts$/.test(file)),
      "declarations must ship",
    );
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          !["electron", "@duckdb/node-api", "better-sqlite3", "node-llama-cpp"].includes(
            dependency,
          ),
          `${file} imports native runtime ${dependency}`,
        );
      }
    }
  });

  it("typechecks both entrypoint declarations from a detached consumer", async () => {
    const consumerDir = await createTempDir("dn-visualization-consumer-");
    await writeFile(
      path.join(consumerDir, "consumer.ts"),
      [
        'import { echarts, type EChartsOption } from "@dn/visualization";',
        'import { useWidgetRegistry, OffscreenChart } from "@dn/visualization/ui";',
        "export const option: EChartsOption = {};",
        "export const registry = useWidgetRegistry;",
        "export const chart = OffscreenChart;",
        "export const init = echarts.init;",
        "",
      ].join("\n"),
    );
    await writeFile(
      path.join(consumerDir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "ESNext",
          moduleResolution: "Bundler",
          target: "ES2022",
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          paths: {
            "@dn/visualization": [path.join(distDir, "index.d.ts")],
            "@dn/visualization/ui": [path.join(distDir, "ui/index.d.ts")],
          },
        },
        include: ["consumer.ts"],
      }),
    );
    execFileSync(
      "bun",
      [path.join(monorepoRoot, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"],
      { cwd: consumerDir, stdio: "pipe" },
    );
  });
});

describe("@dn/ai-assistant built distribution", () => {
  const assistantDir = path.join(monorepoRoot, "packages/ai-assistant");
  const distDir = path.join(assistantDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/ai-assistant", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the pure entrypoints (ESM and CJS) and throws explicit unsupported-host errors", async () => {
    const esm = await import(`file://${path.join(distDir, "index.js")}`);
    const cjs = require(path.join(distDir, "index.cjs"));
    for (const entry of [esm, cjs]) {
      assert.equal(typeof entry.configureMoudirChatHost, "function");
      assert.equal(typeof entry.parsePlaybookSlashCommand, "function");
      assert.equal(entry.useMoudirChatStore, undefined, "pure entrypoint must not ship the store");
      assert.throws(() => entry.requireMoudirChatHostPort("chatSession"), {
        code: "E_HOST_UNAVAILABLE",
      });
    }
    const operations = await import(`file://${path.join(distDir, "operations/index.js")}`);
    await assert.rejects(operations.getChatScope("conversation-1"), {
      code: "E_CAPABILITY_UNAVAILABLE",
    });
  });

  it("marks the client entrypoint with 'use client' and keeps the manifest subpaths", async () => {
    for (const file of [
      "client/index.js",
      "client/index.cjs",
      "components/index.js",
      "components/index.cjs",
      "ai-elements/message.js",
      "ai-elements/message.cjs",
      "ai-elements/use-highlighted-code.js",
    ]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(await readFile(path.join(assistantDir, "package.json"), "utf8"));
    assert.deepEqual(Object.keys(manifest.exports), [
      ".",
      "./model",
      "./contracts",
      "./client",
      "./export",
      "./operations",
      "./ai-elements/*",
      "./components",
    ]);
  });

  it("ships no @dn/telecom, app alias, or native runtime imports", async () => {
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(
          ![
            "@dn/telecom",
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports ${dependency}`,
        );
      }
    }
  });
});

describe("@dn/data-import built distribution", () => {
  const importDir = path.join(monorepoRoot, "packages/data-import");
  const distDir = path.join(importDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/data-import", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the portable entrypoints (ESM and CJS) and injects the refresh ports", async () => {
    for (const entry of [
      await import(`file://${path.join(distDir, "session/index.js")}`),
      require(path.join(distDir, "session/index.cjs")),
    ]) {
      let notifications = 0;
      const coordinator = entry.createRefreshCoordinator({
        notify: async () => {
          notifications += 1;
          return { runIds: ["run"] };
        },
        isAvailable: () => true,
      });
      const input = { datasetId: "dataset", generation: "generation" };
      await coordinator.onImportCommitted(input);
      await coordinator.onImportCommitted(input);
      assert.equal(notifications, 1);
      assert.equal(typeof entry.useImportSession.getState, "function");
    }
    const parsers = require(path.join(distDir, "parsers/index.cjs"));
    assert.equal(typeof parsers.parseCSV, "function");
    assert.equal(typeof require(path.join(distDir, "csv/index.cjs")).compileFilter, "function");
  });

  it("marks stateful entrypoints with 'use client' and imports only declared packages", async () => {
    for (const file of ["session/index.js", "session/index.cjs", "csv/index.js", "csv/index.cjs"]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(await readFile(path.join(importDir, "package.json"), "utf8"));
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          ![
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports native runtime ${dependency}`,
        );
      }
    }
  });
});

describe("@dn/documents built distribution", () => {
  const documentsDir = path.join(monorepoRoot, "packages/documents");
  const distDir = path.join(documentsDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/documents", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the pure entrypoint (ESM and CJS) and fails fast without a host", async () => {
    const esm = await import(`file://${path.join(distDir, "index.js")}`);
    const cjs = require(path.join(distDir, "index.cjs"));
    for (const entry of [esm, cjs]) {
      assert.equal(typeof entry.createBlankOfficeFile, "function");
      assert.equal(typeof entry.generatePresentationJson, "function");
      assert.equal(typeof entry.useDocumentsHost, "function");
      assert.equal(entry.OFFICE_TEMPLATES.docx.length > 0, true);
    }
  });

  it("marks the UI entrypoint with 'use client' and imports only declared packages", async () => {
    for (const file of ["ui.js", "ui.cjs"]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(await readFile(path.join(documentsDir, "package.json"), "utf8"));
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          ![
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports native runtime ${dependency}`,
        );
      }
    }
  });
});

describe("@dn/collaboration built CRDT and client entrypoints", () => {
  const collaborationDir = path.join(monorepoRoot, "packages/collaboration");
  const distDir = path.join(collaborationDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/collaboration", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the CRDT entrypoint (ESM and CJS) and writes one annotation per call", async () => {
    for (const entry of [
      await import(`file://${path.join(distDir, "crdt/index.js")}`),
      require(path.join(distDir, "crdt/index.cjs")),
    ]) {
      const section = `section-${Math.random()}`;
      entry.addAnnotation({ sectionId: section, author: "author", text: "note" });
      assert.equal(entry.readAnnotations(section).length, 1);
      assert.equal(typeof entry.acquireRoomDoc, "function");
    }
  });

  it("routes host-delegating LAN and navigation calls to the injected host (ESM and CJS)", async () => {
    for (const entry of [
      await import(`file://${path.join(distDir, "host/index.js")}`),
      require(path.join(distDir, "host/index.cjs")),
    ]) {
      assert.throws(() => entry.getLANPeers(), /not configured/);
      const peers = [{ id: "peer" }];
      const host = {
        lan: new Proxy(
          {},
          { get: (_target, name) => (name === "getLANPeers" ? () => peers : () => undefined) },
        ),
        usePathname: () => "/synthetic",
      };
      entry.configureCollaborationHost(host);
      assert.equal(entry.getLANPeers(), peers);
      // biome-ignore lint/correctness/useHookAtTopLevel: host-injected accessor named use*, not a React hook
      assert.equal(entry.usePathname(), "/synthetic");
    }
  });

  it("marks stateful entrypoints with 'use client' and ships no app or native imports", async () => {
    for (const file of [
      "crdt/index.js",
      "crdt/index.cjs",
      "client/index.js",
      "client/index.cjs",
      "host/index.js",
      "host/index.cjs",
      "ui/index.js",
      "ui/index.cjs",
    ]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(
        source.trimStart().startsWith('"use client";'),
        `${file} must start with "use client"`,
      );
    }
    const manifest = JSON.parse(
      await readFile(path.join(collaborationDir, "package.json"), "utf8"),
    );
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          ![
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports native runtime ${dependency}`,
        );
      }
    }
  });
});

describe("@dn/desktop built distribution", () => {
  const desktopDir = path.join(monorepoRoot, "packages/desktop");
  const distDir = path.join(desktopDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/desktop", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("builds independent stores from injected storage (ESM and CJS)", async () => {
    for (const entry of [
      await import(`file://${path.join(distDir, "index.js")}`),
      require(path.join(distDir, "index.cjs")),
    ]) {
      const written = new Map();
      const { useDesktopStore } = entry.createDesktopStore({
        storageKey: "external-consumer-desktop",
        storage: {
          getItem: (name) => written.get(name) ?? null,
          setItem: (name, value) => written.set(name, value),
          removeItem: (name) => written.delete(name),
        },
        getApp: (appId) =>
          appId === "notes" ? { title: "Notes", defaultSize: { w: 500, h: 300 } } : undefined,
      });
      assert.equal(useDesktopStore.getState().openApp("missing"), undefined);
      assert.equal(typeof useDesktopStore.getState().openApp("notes"), "string");
      assert.equal(typeof entry.createShellStore, "function");
    }
  });

  it("keeps the nav model server-safe and executes it from both module formats", async () => {
    for (const nav of [
      await import(`file://${path.join(distDir, "nav/nav-model.js")}`),
      require(path.join(distDir, "nav/nav-model.cjs")),
    ]) {
      assert.equal(nav.isNavItemActive("/dashboard/folders/a", "/dashboard/folders"), true);
      assert.equal(nav.isNavItemActive("/dashboard/folders", "/dashboard"), false);
      assert.equal(typeof nav.NAV_BADGE_TONE_CLASSES.live, "string");
    }
    for (const file of ["nav/nav-model.js", "nav/nav-model.cjs"]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(!source.includes("use client"), `${file} must stay importable by server code`);
    }
  });

  it("marks the UI entrypoint with 'use client' and imports only declared packages", async () => {
    for (const file of ["ui.js", "ui.cjs"]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(await readFile(path.join(desktopDir, "package.json"), "utf8"));
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          ![
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports native runtime ${dependency}`,
        );
      }
    }
  });
});

describe("@dn/telecom built distribution", () => {
  const telecomDir = path.join(monorepoRoot, "packages/telecom");
  const distDir = path.join(telecomDir, "dist");

  before(() => {
    execFileSync("bun", ["run", "--filter", "@dn/telecom", "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  });

  it("executes the root entrypoint (ESM and CJS) and fails explicitly without a bound query host", async () => {
    const esm = await import(`file://${path.join(distDir, "index.js")}`);
    const cjs = require(path.join(distDir, "index.cjs"));
    for (const entry of [esm, cjs]) {
      assert.equal(entry.DEFAULT_TELECOM_SPEC.version, "4.4");
      assert.equal(typeof entry.createTelecomStore, "function");
      assert.equal(typeof entry.bindTelecomQueryHost, "function");
      await assert.rejects(entry.runReadOnlyQuery("select 1"), /no query host bound/);
      entry.bindTelecomQueryHost(async () => [{ ok: 1 }]);
      assert.deepEqual(await entry.runReadOnlyQuery("select 1"), [{ ok: 1 }]);
    }
  });

  it("marks UI entrypoints with 'use client' and keeps the manifest subpaths", async () => {
    for (const file of [
      "ui/components/overview-tab.js",
      "ui/components/overview-tab.cjs",
      "ui/hooks/use-telecom-analytics.js",
    ]) {
      const source = await readFile(path.join(distDir, file), "utf8");
      assert.ok(source.startsWith('"use client";'), `${file} must start with "use client"`);
    }
    const manifest = JSON.parse(await readFile(path.join(telecomDir, "package.json"), "utf8"));
    assert.deepEqual(Object.keys(manifest.exports), [".", "./domain/*", "./ui/*"]);
    for (const peer of ["react", "react-dom"]) {
      assert.ok(manifest.peerDependencies[peer], `${peer} must be a declared peer dependency`);
    }
  });

  it("ships declarations and imports only declared packages, with no app, assistant, or native specifiers", async () => {
    const manifest = JSON.parse(await readFile(path.join(telecomDir, "package.json"), "utf8"));
    const declared = new Set([
      ...Object.keys(manifest.dependencies),
      ...Object.keys(manifest.peerDependencies),
    ]);
    const files = await collectFiles(distDir, (name) => /\.(?:js|cjs|d\.ts|d\.cts)$/.test(name));
    assert.ok(
      files.some((file) => /\.d\.ts$/.test(file)),
      "declarations must ship",
    );
    for (const file of files) {
      const source = await readFile(file, "utf8");
      assert.ok(!source.includes("@/"), `${file} contains an app alias`);
      for (const dependency of importedPackages(source)) {
        assert.ok(declared.has(dependency), `${file} imports undeclared ${dependency}`);
        assert.ok(
          ![
            "@dn/ai-assistant",
            "electron",
            "@tauri-apps/api",
            "@duckdb/node-api",
            "better-sqlite3",
            "node-llama-cpp",
          ].includes(dependency),
          `${file} imports ${dependency}`,
        );
      }
    }
  });

  it("typechecks the root and a domain subpath from a detached consumer", async () => {
    const consumerDir = await createTempDir("dn-telecom-consumer-");
    await writeFile(
      path.join(consumerDir, "consumer.ts"),
      [
        'import { DEFAULT_TELECOM_SPEC, createTelecomStore } from "@dn/telecom";',
        'import { fmtN } from "@dn/telecom/domain/format";',
        "export const version: string = DEFAULT_TELECOM_SPEC.version;",
        "export const factory = createTelecomStore;",
        "export const format = fmtN;",
        "",
      ].join("\n"),
    );
    await writeFile(
      path.join(consumerDir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "ESNext",
          moduleResolution: "Bundler",
          target: "ES2022",
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          paths: {
            "@dn/telecom": [path.join(distDir, "index.d.ts")],
            "@dn/telecom/domain/*": [path.join(distDir, "domain/*.d.ts")],
          },
        },
        include: ["consumer.ts"],
      }),
    );
    execFileSync(
      "bun",
      [path.join(monorepoRoot, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"],
      { cwd: consumerDir, stdio: "pipe" },
    );
  });
});
