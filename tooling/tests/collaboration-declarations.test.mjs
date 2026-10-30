import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const packageRoot = path.join(repositoryRoot, "packages/collaboration");

test("collaboration declares dependencies referenced by its public plugin types", async () => {
  const manifest = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
  const publicDeclaration = await readFile(
    path.join(packageRoot, "dist/plugin/index.d.ts"),
    "utf8",
  );
  const publicCjsDeclaration = await readFile(
    path.join(packageRoot, "dist/plugin/index.d.cts"),
    "utf8",
  );
  const installedDependencies = { ...manifest.dependencies, ...manifest.peerDependencies };

  for (const declaration of [publicDeclaration, publicCjsDeclaration]) {
    for (const [, dependency] of declaration.matchAll(/from ["'](@dn\/[^/"']+)["']/g)) {
      assert.ok(
        Object.hasOwn(installedDependencies, dependency),
        `Published collaboration types reference ${dependency}, which consumers do not install`,
      );
    }
  }
});
