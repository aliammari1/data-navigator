import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Resolves the target directory and server script for Next.js standalone output.
 * Supports both monorepo-traced layout (.next/standalone/apps/data-navigator)
 * and standard standalone layout (.next/standalone).
 *
 * @param {string} standaloneBase - Path to .next/standalone
 * @returns {{ layout: "monorepo" | "standard", targetDir: string, serverPath: string }}
 */
export function resolveStandaloneLayout(standaloneBase) {
  const monorepoAppDir = path.join(standaloneBase, "apps", "data-navigator");
  const monorepoServer = path.join(monorepoAppDir, "server.js");
  const standardServer = path.join(standaloneBase, "server.js");

  // If monorepo server.js exists, it is definitely monorepo layout
  if (fs.existsSync(monorepoServer)) {
    return {
      layout: "monorepo",
      targetDir: monorepoAppDir,
      serverPath: monorepoServer,
    };
  }

  // If standard root server.js exists, it is standard layout
  if (fs.existsSync(standardServer)) {
    return {
      layout: "standard",
      targetDir: standaloneBase,
      serverPath: standardServer,
    };
  }

  // If monorepo app folder exists (even if server.js not yet written), prefer monorepo
  if (fs.existsSync(monorepoAppDir)) {
    return {
      layout: "monorepo",
      targetDir: monorepoAppDir,
      serverPath: monorepoServer,
    };
  }

  // Fallback to standard layout
  return {
    layout: "standard",
    targetDir: standaloneBase,
    serverPath: standardServer,
  };
}

/**
 * Resolves the target directory where Next standalone assets should be placed.
 * @param {string} standaloneBase
 * @returns {string}
 */
export function resolveStandaloneDir(standaloneBase) {
  return resolveStandaloneLayout(standaloneBase).targetDir;
}

/**
 * Prepares Next.js standalone output for Electron packaging by resolving the
 * layout pattern and copying public and .next/static assets into the target directory.
 *
 * @param {object} [options]
 * @param {string} [options.root] - App root directory
 * @param {string} [options.standaloneDir] - Standalone base directory
 * @param {string} [options.publicDir] - Public directory
 * @param {string} [options.staticDir] - Static directory
 * @returns {{ layout: string, targetDir: string, serverPath: string }}
 */
export function prepareStandalone(options = {}) {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const fallbackAppRoot = path.resolve(scriptDir, "..");
  const root =
    options.root ??
    (fs.existsSync(path.join(process.cwd(), ".next")) ? process.cwd() : fallbackAppRoot);

  const standaloneBase = options.standaloneDir ?? path.join(root, ".next", "standalone");
  const publicDir = options.publicDir ?? path.join(root, "public");
  const staticDir = options.staticDir ?? path.join(root, ".next", "static");

  if (!fs.existsSync(standaloneBase)) {
    throw new Error(
      `Missing .next/standalone at ${standaloneBase}. Make sure next.config.js has output: 'standalone'.`,
    );
  }

  const { layout, targetDir, serverPath } = resolveStandaloneLayout(standaloneBase);

  // Ensure resolved target directory exists
  fs.mkdirSync(targetDir, { recursive: true });

  // Copy public assets into resolved directory
  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, path.join(targetDir, "public"), {
      recursive: true,
      force: true,
    });
  }

  // Copy .next/static into resolved directory
  if (fs.existsSync(staticDir)) {
    const standaloneNextDir = path.join(targetDir, ".next");
    fs.mkdirSync(standaloneNextDir, { recursive: true });

    fs.cpSync(staticDir, path.join(standaloneNextDir, "static"), {
      recursive: true,
      force: true,
    });
  }

  // When monorepo layout is resolved, also copy to standalone base root
  // so static assets resolve regardless of whether the server is started
  // from repo root or app root.
  if (targetDir !== standaloneBase) {
    if (fs.existsSync(publicDir)) {
      fs.cpSync(publicDir, path.join(standaloneBase, "public"), {
        recursive: true,
        force: true,
      });
    }
    if (fs.existsSync(staticDir)) {
      const rootNextDir = path.join(standaloneBase, ".next");
      fs.mkdirSync(rootNextDir, { recursive: true });
      fs.cpSync(staticDir, path.join(rootNextDir, "static"), {
        recursive: true,
        force: true,
      });
    }
  }

  return { layout, targetDir, serverPath };
}

const isDirectExecution = () => {
  if (!process.argv[1]) return false;
  try {
    const executedPath = fs.realpathSync(path.resolve(process.argv[1]));
    const thisPath = fs.realpathSync(fileURLToPath(import.meta.url));
    return executedPath === thisPath;
  } catch {
    return false;
  }
};

if (isDirectExecution()) {
  const result = prepareStandalone();
  console.log(`Prepared Next standalone assets (${result.layout} layout) for Electron packaging.`);
}
