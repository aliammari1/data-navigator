import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const APP_PACKAGE_NAME = "@dn/data-navigator";

function isAppRoot(dir: string): boolean {
  try {
    const manifest = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as {
      name?: string;
    };
    return manifest.name === APP_PACKAGE_NAME;
  } catch {
    return false;
  }
}

/**
 * Directory that holds the app package (`apps/data-navigator`), found from any working
 * directory inside it, above it, or at the monorepo root. Falls back to `cwd`.
 */
export function resolveAppRootDir(cwd: string = process.cwd()): string {
  const startDir = path.resolve(cwd);
  const monorepoApp = path.join(startDir, "apps", "data-navigator");
  if (existsSync(monorepoApp) && isAppRoot(monorepoApp)) {
    return monorepoApp;
  }
  let current = startDir;
  for (;;) {
    if (isAppRoot(current)) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return startDir;
    }
    current = parent;
  }
}

/**
 * Development data directory. Always `<app root>/.data`, so launching from the repository
 * root, the app folder, or a script never opens a different account database.
 */
export function resolveDevDataDir(cwd: string = process.cwd()): string {
  return path.join(resolveAppRootDir(cwd), ".data");
}
