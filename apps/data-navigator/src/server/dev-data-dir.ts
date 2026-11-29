import { existsSync, readFileSync, statSync } from "node:fs";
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
 * directory inside it or at the monorepo root. Falls back to `cwd`.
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

/** Read the `gitdir:` target of a linked worktree's `.git` file, or null for a normal checkout. */
function readWorktreeGitDir(repoRoot: string): string | null {
  const marker = path.join(repoRoot, ".git");
  try {
    if (!statSync(marker).isFile()) {
      return null;
    }
    const match = /^gitdir:\s*(?<gitDir>.+)$/m.exec(readFileSync(marker, "utf8"));
    return match?.groups?.gitDir ? path.resolve(repoRoot, match.groups.gitDir.trim()) : null;
  } catch {
    return null;
  }
}

/**
 * Development data directory of the primary checkout when the app runs from a linked git
 * worktree (for example an agent workspace). Returns null outside a linked worktree. Each
 * worktree keeps its own `.data`, so this lets a fresh worktree reuse the developer account.
 */
export function resolvePrimaryCheckoutDevDataDir(cwd: string = process.cwd()): string | null {
  const appRoot = resolveAppRootDir(cwd);
  let repoRoot = appRoot;
  while (!existsSync(path.join(repoRoot, ".git"))) {
    const parent = path.dirname(repoRoot);
    if (parent === repoRoot) {
      return null;
    }
    repoRoot = parent;
  }
  const worktreeGitDir = readWorktreeGitDir(repoRoot);
  if (!worktreeGitDir) {
    return null;
  }
  try {
    const commonDir = path.resolve(
      worktreeGitDir,
      readFileSync(path.join(worktreeGitDir, "commondir"), "utf8").trim(),
    );
    const primaryAppRoot = path.join(path.dirname(commonDir), path.relative(repoRoot, appRoot));
    return primaryAppRoot === appRoot ? null : path.join(primaryAppRoot, ".data");
  } catch {
    return null;
  }
}
