import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(__dirname, "../..");

const TARGET_PACKAGES = [
  { name: "@dn/core", dirName: "core" },
  { name: "@dn/plugin-sdk", dirName: "plugin-sdk" },
  { name: "@dn/collaboration", dirName: "collaboration" },
  { name: "@dn/desktop", dirName: "desktop" },
  { name: "@dn/ai-engine", dirName: "ai-engine" },
  { name: "@dn/ai-assistant", dirName: "ai-assistant" },
  { name: "@dn/settings", dirName: "settings" },
  { name: "@dn/data-catalog", dirName: "data-catalog" },
  { name: "@dn/data-import", dirName: "data-import" },
  { name: "@dn/analytics", dirName: "analytics" },
  { name: "@dn/documents", dirName: "documents" },
  { name: "@dn/telecom", dirName: "telecom" },
];

describe("Bun Tarball Packing and Validation", () => {
  let tmpDir;
  const tarballMap = new Map();

  before(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), "dn-pack-validation-"));

    for (const pkg of TARGET_PACKAGES) {
      execFileSync("bun", ["run", "--filter", pkg.name, "build"], {
        cwd: monorepoRoot,
        stdio: "pipe",
      });

      execFileSync("bun", ["pm", "pack", "--destination", tmpDir], {
        cwd: path.join(monorepoRoot, "packages", pkg.dirName),
        stdio: "pipe",
      });
    }

    const filesInTmp = await readdir(tmpDir);
    for (const pkg of TARGET_PACKAGES) {
      const shortName = pkg.name.replace(/^@dn\//, "");
      const match = filesInTmp.find((f) => f.startsWith(`dn-${shortName}-`) && f.endsWith(".tgz"));
      assert.ok(
        match,
        `Expected packed tarball for ${pkg.name} matching dn-${shortName}-*.tgz in ${tmpDir}`,
      );
      tarballMap.set(pkg.name, path.join(tmpDir, match));
    }
  });

  after(async () => {
    if (tmpDir && !process.env.KEEP_PACK_TEMP) {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  describe("Archive Existence and Contents", () => {
    for (const pkg of TARGET_PACKAGES) {
      it(`verifies ${pkg.name} tarball exists and contains non-empty archive files`, () => {
        const tarballPath = tarballMap.get(pkg.name);
        assert.ok(tarballPath, `Tarball path for ${pkg.name} must exist`);
        assert.ok(fs.existsSync(tarballPath), `File does not exist: ${tarballPath}`);

        const stat = fs.statSync(tarballPath);
        assert.ok(stat.size > 0, `Tarball ${tarballPath} is empty (size 0)`);

        const archiveListing = execFileSync("tar", ["-ztf", tarballPath], {
          encoding: "utf8",
        })
          .trim()
          .split("\n");

        assert.ok(
          archiveListing.some((entry) => entry.endsWith("package/package.json")),
          `Tarball for ${pkg.name} must contain package/package.json`,
        );
        assert.ok(
          archiveListing.some((entry) => entry.includes("package/dist/")),
          `Tarball for ${pkg.name} must contain built dist artifacts`,
        );
      });
    }
  });

  describe("Workspace and Catalog Specifier Resolution", () => {
    for (const pkg of TARGET_PACKAGES) {
      it(`verifies ${pkg.name} packed package.json has all workspace and catalog versions resolved`, () => {
        const tarballPath = tarballMap.get(pkg.name);
        const manifestRaw = execFileSync("tar", ["-zxOf", tarballPath, "package/package.json"], {
          encoding: "utf8",
        });
        const manifest = JSON.parse(manifestRaw);

        assert.equal(manifest.name, pkg.name);

        const depSections = [
          "dependencies",
          "devDependencies",
          "peerDependencies",
          "optionalDependencies",
        ];

        const unresolvedErrors = [];

        for (const section of depSections) {
          const deps = manifest[section];
          if (!deps || typeof deps !== "object") continue;

          for (const [depName, version] of Object.entries(deps)) {
            if (typeof version !== "string") {
              unresolvedErrors.push(
                `${pkg.name} [${section}] ${depName}: version is not a string (${version})`,
              );
              continue;
            }

            if (version.startsWith("workspace:")) {
              unresolvedErrors.push(
                `${pkg.name} [${section}] ${depName}: unresolved workspace specifier "${version}"`,
              );
            }

            if (version.startsWith("catalog:") || version === "catalog:") {
              unresolvedErrors.push(
                `${pkg.name} [${section}] ${depName}: unresolved catalog specifier "${version}"`,
              );
            }

            if (version === "*") {
              unresolvedErrors.push(
                `${pkg.name} [${section}] ${depName}: unresolved wildcard specifier "*"`,
              );
            }
          }
        }

        assert.deepEqual(
          unresolvedErrors,
          [],
          `Found unresolved monorepo specifiers in ${pkg.name} packed package.json:\n${unresolvedErrors.join("\n")}`,
        );
      });
    }
  });

  describe("Publint and Attw Packaging Quality", () => {
    for (const pkg of TARGET_PACKAGES) {
      it(`verifies ${pkg.name} tarball passes publint --strict without fatal errors`, () => {
        const tarballPath = tarballMap.get(pkg.name);
        try {
          const stdout = execFileSync("bunx", ["publint", tarballPath, "--strict"], {
            cwd: monorepoRoot,
            encoding: "utf8",
          });
          assert.ok(!stdout.includes("Errors:"), `Publint reported errors:\n${stdout}`);
        } catch (err) {
          const output = `${err.stdout || ""}\n${err.stderr || ""}`;
          assert.fail(`publint failed for ${pkg.name}:\n${output}\n${err.message}`);
        }
      });

      it(`verifies ${pkg.name} tarball passes attw --profile node16 without fatal errors`, () => {
        const tarballPath = tarballMap.get(pkg.name);
        try {
          execFileSync("bunx", ["attw", tarballPath, "--profile", "node16"], {
            cwd: monorepoRoot,
            encoding: "utf8",
          });
        } catch (err) {
          const output = `${err.stdout || ""}\n${err.stderr || ""}`;
          assert.fail(`attw failed for ${pkg.name}:\n${output}\n${err.message}`);
        }
      });
    }
  });
});
