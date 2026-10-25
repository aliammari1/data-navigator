import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const srcFile = path.join(appDir, "src", "index.tsx");
const pkgFile = path.join(appDir, "package.json");

describe("Standalone Collaboration App Isolation Proof", () => {
  it("declares dependencies ONLY on @dn/ packages and standard react", () => {
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    const deps = Object.keys(pkg.dependencies || {});

    // Must depend on @dn/collaboration, @dn/core, @dn/ui
    assert.ok(deps.includes("@dn/collaboration"));
    assert.ok(deps.includes("@dn/core"));
    assert.ok(deps.includes("@dn/ui"));

    // Must NOT depend on Data Navigator desktop or internal features
    assert.ok(!deps.includes("data-navigator"));
    for (const dep of deps) {
      assert.ok(
        dep.startsWith("@dn/") || dep === "react" || dep === "react-dom",
        `Unexpected non-isolated dependency: ${dep}`,
      );
    }
  });

  it("contains zero imports from Data Navigator desktop source or electron", () => {
    const content = fs.readFileSync(srcFile, "utf8");

    // Check for banned relative path traversal or alias imports
    assert.ok(!content.includes("@/"), "Found root alias import @/");
    assert.ok(!content.includes("src/"), "Found desktop internal import src/");
    assert.ok(!content.includes("electron/"), "Found desktop internal import electron/");
    assert.ok(!content.includes("../../src"), "Found path traversal into desktop src");
    assert.ok(!content.includes("../../electron"), "Found path traversal into electron");

    // Ensure valid public @dn package imports
    assert.ok(content.includes('from "@dn/collaboration"'));
    assert.ok(content.includes('from "@dn/core"'));
    assert.ok(content.includes('from "@dn/ui"'));
  });
});
