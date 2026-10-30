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
  if (packDir && tarballMap.size >= 12) return;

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
    { name: "@dn/ai-assistant", dirName: "ai-assistant" },
  ];

  for (const { name } of packagesToBuildAndPack) {
    execFileSync("pnpm", ["--filter", name, "build"], {
      cwd: monorepoRoot,
      stdio: "pipe",
    });
  }

  packDir = await createTempDir("dn-packed-tarballs-");

  for (const { name } of packagesToBuildAndPack) {
    execFileSync("pnpm", ["--filter", name, "pack", "--pack-destination", packDir], {
      cwd: monorepoRoot,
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
  await writeFile(
    path.join(consumerDir, "package.json"),
    JSON.stringify(
      {
        name: "external-consumer-app",
        version: "1.0.0",
        type: "module",
        private: true,
      },
      null,
      2,
    ),
    "utf8",
  );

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
    tarballMap.get("@dn/ai-assistant"),
  ];

  try {
    execFileSync("npm", ["install", "--offline", ...tarballPaths], {
      cwd: consumerDir,
      stdio: "pipe",
    });
  } catch {
    execFileSync("npm", ["install", ...tarballPaths], {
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

  // Ensure no Electron or Data Navigator exists in consumer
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

  const output = execFileSync("node", ["run-plugin.mjs"], {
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
        "node",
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
      assert.equal(coreEsm.formatBytes(1024), "1.0 KB");
      assert.equal(coreEsm.formatBytes(1024 * 1024), "1.0 MB");
      assert.equal(coreEsm.formatBytes(-5), "—");

      // CJS require
      const coreCjs = require(coreCjsPath);
      assert.equal(typeof coreCjs.formatBytes, "function");
      assert.equal(coreCjs.formatBytes(2048), "2.0 KB");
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
        "node",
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
        ["@dn/collaboration", "@dn/core", "@dn/plugin-sdk", "@dn/ui"].sort(),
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

      for (const banned of [
        "@dn/data-navigator",
        "@dn/desktop",
        "@dn/electron-bridge",
        "@dn/ai-assistant",
        "@dn/ai-engine",
        "@dn/data-engine",
        "@dn/storage",
        "@dn/visualization",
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
