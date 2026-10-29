import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dependencyCruiser = path.join(
  repositoryRoot,
  "apps/data-navigator/node_modules/dependency-cruiser/src/main/index.mjs",
);
const configuration = path.join(repositoryRoot, ".dependency-cruiser.js");
const { cruise } = await import(pathToFileURL(dependencyCruiser).href);
const rules = createRequire(import.meta.url)(configuration);
const workspaces = [];

async function fixture(files) {
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-package-boundaries-"));
  workspaces.push(root);
  for (const [relativePath, contents] of Object.entries(files)) {
    const destination = path.join(root, relativePath);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  }
  return root;
}

async function scan(root) {
  const previousDirectory = process.cwd();
  try {
    process.chdir(root);
    const result = await cruise(["packages"], {
      ...rules.options,
      validate: true,
      ruleSet: { forbidden: rules.forbidden },
    });
    return result.output.summary;
  } finally {
    process.chdir(previousDirectory);
  }
}

afterEach(async () => {
  await Promise.all(workspaces.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

test("package scan accepts an isolated package", async () => {
  const root = await fixture({ "packages/settings/src/index.ts": "export const ok = true;\n" });
  const result = await scan(root);
  assert.equal(result.error, 0);
  assert.equal(result.totalCruised, 1);
});

test("package scan rejects a package importing application source", async () => {
  const root = await fixture({
    "apps/data-navigator/src/private.ts": "export const secret = true;\n",
    "packages/core/src/index.ts":
      'import { secret } from "../../../apps/data-navigator/src/private";\nexport { secret };\n',
  });
  const result = await scan(root);
  assert.equal(result.error, 1);
  assert.ok(
    result.violations.some((violation) => violation.rule.name === "packages-do-not-import-host"),
  );
});

test("package scan rejects Node builtins from browser capability packages", async () => {
  const root = await fixture({
    "packages/settings/src/index.ts": 'import fs from "node:fs";\nexport { fs };\n',
  });
  const result = await scan(root);
  assert.equal(result.error, 1);
  assert.ok(
    result.violations.some(
      (violation) => violation.rule.name === "portable-packages-no-privileged-runtime",
    ),
  );
});
