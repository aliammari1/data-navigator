import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveAppRootDir,
  resolveDevDataDir,
  resolvePrimaryCheckoutDevDataDir,
} from "@/server/dev-data-dir";

describe("resolveDevDataDir", () => {
  const appRoot = process.cwd();
  const monorepoRoot = path.resolve(appRoot, "..", "..");

  it("resolves to the app folder from the app, the monorepo root, and a subfolder", () => {
    expect([
      resolveDevDataDir(appRoot),
      resolveDevDataDir(monorepoRoot),
      resolveDevDataDir(path.join(appRoot, "src")),
    ]).toEqual([path.join(appRoot, ".data")].flatMap((dir) => [dir, dir, dir]));
  });

  it("returns an absolute path when given a relative cwd", () => {
    expect(resolveAppRootDir(".")).toBe(appRoot);
    expect(resolveAppRootDir("../..")).toBe(appRoot);
    expect(path.isAbsolute(resolveDevDataDir("."))).toBe(true);
  });
});

describe("resolvePrimaryCheckoutDevDataDir", () => {
  it("points a linked worktree at the primary checkout and leaves the primary alone", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "dn-dev-data-dir-"));
    try {
      const primary = path.join(root, "primary");
      const worktree = path.join(root, "worktree");
      const worktreeGitDir = path.join(primary, ".git", "worktrees", "feature");
      for (const checkout of [primary, worktree]) {
        mkdirSync(path.join(checkout, "apps", "data-navigator"), { recursive: true });
        writeFileSync(
          path.join(checkout, "apps", "data-navigator", "package.json"),
          JSON.stringify({ name: "@dn/data-navigator" }),
        );
      }
      mkdirSync(worktreeGitDir, { recursive: true });
      writeFileSync(path.join(worktreeGitDir, "commondir"), "../..\n");
      writeFileSync(path.join(worktree, ".git"), `gitdir: ${worktreeGitDir}\n`);

      expect([
        resolvePrimaryCheckoutDevDataDir(worktree),
        resolvePrimaryCheckoutDevDataDir(primary),
      ]).toEqual([path.join(primary, "apps", "data-navigator", ".data"), null]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
