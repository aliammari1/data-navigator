import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { createWorkspace } from "../../turbo/generators/config.ts";

const roots = [];

async function temporaryWorkspace() {
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-workspace-generator-"));
  roots.push(root);
  await mkdir(path.join(root, "packages"));
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

test("creates a portable workspace with a package manifest and usable source entry", async () => {
  const root = await temporaryWorkspace();
  await createWorkspace({ root, name: "feature-knowledge", runtime: "portable" });

  const packageDir = path.join(root, "packages", "feature-knowledge");
  const manifest = JSON.parse(await readFile(path.join(packageDir, "package.json"), "utf8"));
  const config = JSON.parse(await readFile(path.join(packageDir, "tsconfig.json"), "utf8"));
  const turbo = JSON.parse(await readFile(path.join(packageDir, "turbo.json"), "utf8"));

  assert.equal(manifest.name, "@dn/feature-knowledge");
  assert.equal(manifest.private, true);
  assert.equal(manifest.exports["."].import.default, "./dist/index.mjs");
  assert.equal(manifest.exports["."].require.default, "./dist/index.cjs");
  assert.equal(config.extends, undefined);
  assert.equal(config.compilerOptions.moduleResolution, "Bundler");
  assert.equal(manifest.devDependencies["@dn/typescript-config"], undefined);
  assert.deepEqual(turbo.tags, ["portable"]);
  assert.deepEqual(await readdir(path.join(packageDir, "src")), ["index.test.ts", "index.ts"]);
  assert.equal(manifest.scripts.test, "vitest run");
});

test("selects browser and native TypeScript configurations", async () => {
  const root = await temporaryWorkspace();
  await createWorkspace({ root, name: "browser-tools", runtime: "browser" });
  await createWorkspace({ root, name: "native-tools", runtime: "native" });

  const browserConfig = JSON.parse(
    await readFile(path.join(root, "packages/browser-tools/tsconfig.json"), "utf8"),
  );
  const nativeConfig = JSON.parse(
    await readFile(path.join(root, "packages/native-tools/tsconfig.json"), "utf8"),
  );
  const browserTags = JSON.parse(
    await readFile(path.join(root, "packages/browser-tools/turbo.json"), "utf8"),
  );
  const nativeTags = JSON.parse(
    await readFile(path.join(root, "packages/native-tools/turbo.json"), "utf8"),
  );

  assert.equal(browserConfig.extends, undefined);
  assert.equal(browserConfig.compilerOptions.jsx, "react-jsx");
  assert.deepEqual(browserConfig.compilerOptions.lib, ["ES2022", "DOM", "DOM.Iterable"]);
  assert.equal(nativeConfig.extends, undefined);
  assert.equal(nativeConfig.compilerOptions.module, "NodeNext");
  assert.deepEqual(nativeConfig.compilerOptions.types, ["node"]);
  assert.deepEqual(browserTags.tags, ["browser"]);
  assert.deepEqual(nativeTags.tags, ["native"]);
});

test("rejects path traversal and invalid runtimes before creating files", async () => {
  const root = await temporaryWorkspace();
  for (const name of ["../outside", "nested/path", "UpperCase", "", "feature--bad"]) {
    await assert.rejects(createWorkspace({ root, name, runtime: "portable" }), /package name/i);
  }
  await assert.rejects(createWorkspace({ root, name: "safe-name", runtime: "server" }), /runtime/i);
  await assert.rejects(
    createWorkspace({ root, name: "safe-name", runtime: "__proto__" }),
    /runtime/i,
  );
  await assert.rejects(
    createWorkspace({ root, name: "safe-name", runtime: "toString" }),
    /runtime/i,
  );
  assert.deepEqual(await readdir(path.join(root, "packages")), []);
});

test("does not replace an existing package", async () => {
  const root = await temporaryWorkspace();
  const existing = path.join(root, "packages", "core");
  await mkdir(existing);
  await writeFile(path.join(existing, "README.md"), "important existing content");

  await assert.rejects(createWorkspace({ root, name: "core", runtime: "portable" }), /exists/i);
  assert.equal(
    await readFile(path.join(existing, "README.md"), "utf8"),
    "important existing content",
  );
});
