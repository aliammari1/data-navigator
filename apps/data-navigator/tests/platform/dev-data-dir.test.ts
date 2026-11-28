import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveAppRootDir, resolveDevDataDir } from "@/server/dev-data-dir";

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
