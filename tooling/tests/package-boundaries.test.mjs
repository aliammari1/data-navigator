import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkArchitecture } from "../../apps/data-navigator/scripts/check-architecture.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const turboBinary = path.join(repositoryRoot, "node_modules", ".bin", "turbo");
const rootBoundaries = JSON.parse(
  fs.readFileSync(path.join(repositoryRoot, "turbo.json"), "utf8"),
).boundaries;
const workspaces = [];

function workspaceDir(name) {
  if (name === "@dn/data-navigator") return "apps/data-navigator";
  return `packages/${name.replace(/^@dn\//, "")}`;
}

function packageTags(name) {
  const turboConfigPath = path.join(repositoryRoot, workspaceDir(name), "turbo.json");
  if (!fs.existsSync(turboConfigPath)) return [];
  return JSON.parse(fs.readFileSync(turboConfigPath, "utf8")).tags ?? [];
}

async function fixture(packages) {
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-package-boundaries-"));
  workspaces.push(root);
  await mkdir(root, { recursive: true });
  await writeFile(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "fixture-root",
      private: true,
      packageManager: "bun@1.4.5",
      workspaces: { packages: ["apps/*", "packages/*"] },
    }),
  );
  await writeFile(path.join(root, "turbo.json"), JSON.stringify({ boundaries: rootBoundaries }));

  for (const [name, spec] of Object.entries(packages)) {
    const packageDir = path.join(root, workspaceDir(name));
    await mkdir(packageDir, { recursive: true });
    const dependencies = Object.fromEntries(
      (spec.dependencies ?? []).map((dependency) => [dependency, "workspace:*"]),
    );
    await writeFile(
      path.join(packageDir, "package.json"),
      JSON.stringify({
        name,
        version: "0.0.0",
        private: true,
        ...(spec.dependencies?.length ? { dependencies } : {}),
      }),
    );
    await writeFile(
      path.join(packageDir, "turbo.json"),
      JSON.stringify({ extends: ["//"], tags: packageTags(name) }),
    );
    for (const [relativePath, contents] of Object.entries(spec.files ?? {})) {
      const destination = path.join(packageDir, relativePath);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, contents);
    }
  }
  return root;
}

function scan(root) {
  const result = spawnSync(
    turboBinary,
    ["boundaries", "--cwd", root, "--no-color", "--no-update-notifier"],
    { encoding: "utf8" },
  );
  return {
    status: result.status,
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`,
  };
}

function importSource(specifier, symbol = "value") {
  return `import { ${symbol} } from "${specifier}";\nexport const result = ${symbol};\n`;
}

afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

test("repository boundary rules accept a valid package graph", async () => {
  const root = await fixture({
    "@dn/core": {
      dependencies: ["@dn/storage"],
      files: { "src/index.ts": importSource("@dn/storage", "storage") },
    },
    "@dn/storage": { files: { "src/index.ts": "export const storage = 1;\n" } },
  });
  const result = scan(root);
  assert.equal(result.status, 0, result.output);
});

test("repository boundary rules reject browser UI dependencies from portable packages", async () => {
  const root = await fixture({
    "@dn/core": {
      dependencies: ["@dn/ui"],
      files: { "src/index.ts": importSource("@dn/ui", "Button") },
    },
    "@dn/ui": { files: { "src/index.ts": "export const Button = 1;\n" } },
  });
  const result = scan(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /@dn\/ui/);
  assert.match(result.output, /denylist|deny/i);
});

test("repository boundary rules reject undeclared and escaping imports", async () => {
  const undeclaredRoot = await fixture({
    "@dn/core": { files: { "src/index.ts": importSource("@dn/storage", "storage") } },
    "@dn/storage": { files: { "src/index.ts": "export const storage = 1;\n" } },
  });
  const undeclared = scan(undeclaredRoot);
  assert.equal(undeclared.status, 1, undeclared.output);
  assert.match(undeclared.output, /cannot import package `@dn\/storage`/);

  const escapeRoot = await fixture({
    "@dn/core": { files: { "src/index.ts": importSource("../../storage/src/index") } },
    "@dn/storage": { files: { "src/index.ts": "export const storage = 1;\n" } },
  });
  const escapeResult = scan(escapeRoot);
  assert.equal(escapeResult.status, 1, escapeResult.output);
  assert.match(escapeResult.output, /leaves the package/);
});

test("repository boundary rules keep analytics independent of assistant and telecom", async () => {
  const root = await fixture({
    "@dn/analytics": {
      dependencies: ["@dn/ai-assistant", "@dn/telecom"],
      files: {
        "src/assistant.ts": importSource("@dn/ai-assistant", "assistant"),
        "src/telecom.ts": importSource("@dn/telecom", "telecom"),
      },
    },
    "@dn/ai-assistant": { files: { "src/index.ts": "export const assistant = 1;\n" } },
    "@dn/telecom": { files: { "src/index.ts": "export const telecom = 1;\n" } },
  });
  const result = scan(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /@dn\/ai-assistant/);
  assert.match(result.output, /@dn\/telecom/);
});

test("repository boundary rules keep assistant and telecom mutually independent", async () => {
  const assistantRoot = await fixture({
    "@dn/ai-assistant": {
      dependencies: ["@dn/telecom"],
      files: { "src/index.ts": importSource("@dn/telecom", "telecom") },
    },
    "@dn/telecom": { files: { "src/index.ts": "export const telecom = 1;\n" } },
  });
  const assistant = scan(assistantRoot);
  assert.equal(assistant.status, 1, assistant.output);
  assert.match(assistant.output, /@dn\/telecom/);
  assert.match(assistant.output, /denylist|deny/i);

  const telecomRoot = await fixture({
    "@dn/telecom": {
      dependencies: ["@dn/ai-assistant"],
      files: { "src/index.ts": importSource("@dn/ai-assistant", "assistant") },
    },
    "@dn/ai-assistant": { files: { "src/index.ts": "export const assistant = 1;\n" } },
  });
  const telecom = scan(telecomRoot);
  assert.equal(telecom.status, 1, telecom.output);
  assert.match(telecom.output, /@dn\/ai-assistant/);
  assert.match(telecom.output, /denylist|deny/i);
});

test("repository boundary rules keep visualization independent of desktop", async () => {
  const root = await fixture({
    "@dn/visualization": {
      dependencies: ["@dn/desktop"],
      files: { "src/index.ts": importSource("@dn/desktop", "desktop") },
    },
    "@dn/desktop": { files: { "src/index.ts": "export const desktop = 1;\n" } },
  });
  const result = scan(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /@dn\/desktop/);
  assert.match(result.output, /denylist|deny/i);
});

test("repository boundary rules keep packages independent of the app", async () => {
  const root = await fixture({
    "@dn/core": {
      dependencies: ["@dn/data-navigator"],
      files: { "src/index.ts": importSource("@dn/data-navigator", "app") },
    },
    "@dn/data-navigator": { files: { "src/index.ts": "export const app = 1;\n" } },
  });
  const result = scan(root);
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /@dn\/data-navigator/);
  assert.match(result.output, /denylist|deny/i);
});

test("architecture guard rejects host, Node, native, and browser UI imports from packages", async () => {
  const root = await fixture({
    "@dn/core": {
      files: {
        "src/index.ts": [
          'import fs from "node:fs";',
          'import { Button } from "@dn/ui";',
          'import { invoke } from "@tauri-apps/api/core";',
          'import { app } from "@dn/data-navigator";',
          'import { secret } from "../../../apps/data-navigator/src/private";',
          "export const ok = [fs, Button, invoke, app, secret];",
        ].join("\n"),
      },
    },
    "@dn/data-navigator": { files: { "src/private.ts": "export const secret = 1;\n" } },
  });
  const { errors } = checkArchitecture(root);
  const joined = errors.join("\n");
  assert.match(joined, /must not import Node runtime module node:fs/);
  assert.match(joined, /portable package @dn\/core must not import browser UI dependency @dn\/ui/);
  assert.match(joined, /must not import native or Tauri runtime module @tauri-apps\/api\/core/);
  assert.match(joined, /package must not import host module @dn\/data-navigator/);
  assert.match(joined, /package must not import host path/);
});

test("architecture guard keeps renderer privileges and cloud SDKs out of features", async () => {
  const root = await fixture({
    "@dn/data-navigator": {
      files: {
        "src/composition/demo.ts": importSource("@tauri-apps/api/core", "invoke"),
        "src/adapters/tauri-host.ts": importSource("@tauri-apps/api/core", "invoke"),
        "src/features/demo.ts": importSource("ai", "generateText"),
      },
    },
  });
  const { errors } = checkArchitecture(root);
  const joined = errors.join("\n");
  assert.match(joined, /must keep @tauri-apps imports inside src\/adapters\//);
  assert.match(joined, /imports cloud AI or telemetry package ai/);
  assert.doesNotMatch(joined, /adapters\/tauri-host\.ts/);
});

test("architecture guard rejects private cross-package source imports", async () => {
  const root = await fixture({
    "@dn/core": { files: { "src/internal.ts": "export const internal = 1;\n" } },
    "@dn/visualization": {
      files: {
        "src/index.ts": importSource("@dn/core/src/internal", "internal"),
      },
    },
  });
  const { errors } = checkArchitecture(root);
  assert.match(errors.join("\n"), /must not import private src path from @dn\/core/);
});

test("architecture guard rejects cycles inside packages", async () => {
  const root = await fixture({
    "@dn/analytics": {
      files: {
        "src/a.ts": 'import { b } from "./b";\nexport const a = b;\n',
        "src/b.ts": 'import { a } from "./a";\nexport const b = a;\n',
      },
    },
  });
  const { errors } = checkArchitecture(root);
  assert.match(errors.join("\n"), /Circular dependency in packages:/);
});

test("architecture guard keeps scanning after JSX text and regex quotes", async () => {
  const root = await fixture({
    "@dn/core": {
      files: {
        "src/index.tsx": [
          "export const label = <span>Don't panic</span>;",
          "export const pattern = /['\"]/;",
          'import fs from "node:fs";',
          "export const value = fs;",
        ].join("\n"),
      },
    },
  });
  const { errors } = checkArchitecture(root);
  assert.match(errors.join("\n"), /must not import Node runtime module node:fs/);
});

test("architecture guard runs when invoked through a symlink", async (t) => {
  if (process.platform === "win32") {
    t.skip("symlink creation requires privileges on Windows");
    return;
  }
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-architecture-link-"));
  workspaces.push(root);
  const link = path.join(root, "check-architecture.mjs");
  await symlink(
    path.join(repositoryRoot, "apps/data-navigator/scripts/check-architecture.mjs"),
    link,
  );
  const result = spawnSync(process.execPath, [link], { encoding: "utf8" });
  assert.equal(result.status, 0, `${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  assert.match(result.stdout ?? "", /Architecture guard passed/);
});
