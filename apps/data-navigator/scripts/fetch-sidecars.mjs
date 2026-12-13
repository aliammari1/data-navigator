#!/usr/bin/env node
/**
 * Fetches precompiled `llama-server` (ggml-org/llama.cpp) and `msb` (superradcompany/microsandbox)
 * sidecar binaries for the current host target triple into `apps/data-navigator/src-tauri/binaries/`.
 *
 * Binaries are gitignored and downloaded on-demand via official GitHub Releases so the repo
 * stays lightweight and cross-platform.
 */

import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BINARIES_DIR = path.resolve(__dirname, "../src-tauri/binaries");

function detectTargetTriple() {
  const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
  if (process.platform === "linux") return `${arch}-unknown-linux-gnu`;
  if (process.platform === "darwin") return `${arch}-apple-darwin`;
  if (process.platform === "win32") return `${arch}-pc-windows-msvc`;
  throw new Error(`Unsupported platform: ${process.platform}/${process.arch}`);
}

function findFileRecursive(dir, targetName) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFileRecursive(full, targetName);
      if (hit) return hit;
    } else if (entry.name === targetName) {
      return full;
    }
  }
  return null;
}

const GITHUB_HEADERS = {
  "User-Agent": "data-navigator-sidecars/1.0",
  Accept: "application/vnd.github+json",
};
const githubToken = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
if (githubToken) GITHUB_HEADERS.Authorization = `Bearer ${githubToken}`;

/**
 * Extract a zip archive without assuming a particular tool exists on the host:
 * Windows runners have no `unzip` (the failure this replaces), GNU tar cannot
 * read zip, and bsdtar/PowerShell/Python availability varies by platform.
 * Tries each candidate in order and only fails when every one fails.
 */
export function extractZip(zipPath, destDir) {
  const candidates = [
    ["unzip", ["-qo", zipPath, "-d", destDir]],
    // bsdtar on Windows/macOS reads zip; GNU tar fails fast and we move on.
    ["tar", ["-xf", zipPath, "-C", destDir]],
  ];
  if (process.platform === "win32") {
    const quoted = (p) => `'${p.replaceAll("'", "''")}'`;
    candidates.push(
      // `py` first: the `python3` name on Windows is often a Store stub.
      ["py", ["-m", "zipfile", "-e", zipPath, destDir]],
      [
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `Expand-Archive -LiteralPath ${quoted(zipPath)} -DestinationPath ${quoted(destDir)} -Force`,
        ],
      ],
    );
  } else {
    candidates.push(["python3", ["-m", "zipfile", "-e", zipPath, destDir]]);
  }
  candidates.push(["python", ["-m", "zipfile", "-e", zipPath, destDir]]);

  const failures = [];
  for (const [cmd, args] of candidates) {
    try {
      execFileSync(cmd, args, { stdio: "pipe" });
      return cmd;
    } catch (err) {
      failures.push(`${cmd}: ${err.code ?? err.message}`);
    }
  }
  throw new Error(`Could not extract ${zipPath} with any available tool (${failures.join("; ")})`);
}

async function fetchGithubAsset(repo, assetMatcher, binaryName, destPath, directBinary = false) {
  if (existsSync(destPath)) {
    console.log(`[sidecars] already present: ${destPath}`);
    return;
  }
  const resp = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=5`, {
    headers: GITHUB_HEADERS,
  });
  if (!resp.ok) throw new Error(`GitHub API ${repo} returned HTTP ${resp.status}`);
  const releases = await resp.json();
  let matchedRelease = null;
  let asset = null;
  for (const rel of releases) {
    const found = (rel.assets ?? []).find((a) => assetMatcher(a.name));
    if (found) {
      matchedRelease = rel;
      asset = found;
      break;
    }
  }
  if (!asset || !matchedRelease) {
    console.warn(`[sidecars] no matching asset in ${repo}; skipping ${binaryName}`);
    return;
  }

  console.log(`[sidecars] downloading ${repo}@${matchedRelease.tag_name} -> ${asset.name}`);
  const dl = await fetch(asset.browser_download_url, { headers: GITHUB_HEADERS });
  if (!dl.ok) throw new Error(`Download failed (${dl.status}): ${asset.browser_download_url}`);
  const buf = Buffer.from(await dl.arrayBuffer());

  if (directBinary) {
    writeFileSync(destPath, buf);
    if (process.platform !== "win32") chmodSync(destPath, 0o755);
    console.log(`[sidecars] installed ${destPath} (${(buf.length / 1048576).toFixed(1)} MB)`);
    return;
  }

  const work = mkdtempSync(path.join(tmpdir(), "dn-sidecar-"));
  const archivePath = path.join(work, asset.name);
  try {
    writeFileSync(archivePath, buf);
    if (asset.name.endsWith(".tar.gz") || asset.name.endsWith(".tgz")) {
      execFileSync("tar", ["-xzf", archivePath, "-C", work]);
    } else if (asset.name.endsWith(".zip")) {
      extractZip(archivePath, work);
    }
    const found = findFileRecursive(work, binaryName);
    if (!found) {
      throw new Error(`Binary "${binaryName}" not found inside ${asset.name}`);
    }
    copyFileSync(found, destPath);
    if (process.platform !== "win32") chmodSync(destPath, 0o755);
    // Copy sibling shared libraries (.so*, .dylib, .dll) required by dynamically linked sidecars (e.g. llama.cpp).
    const foundDir = path.dirname(found);
    let copiedLibs = 0;
    for (const entry of readdirSync(foundDir, { withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      if (/\.(so(\.\d+)*|dylib|dll)$/i.test(entry.name)) {
        const srcLib = path.join(foundDir, entry.name);
        const dstLib = path.join(BINARIES_DIR, entry.name);
        copyFileSync(srcLib, dstLib);
        copiedLibs++;
      }
    }
    console.log(
      `[sidecars] installed ${destPath}${copiedLibs > 0 ? ` (+ ${copiedLibs} shared libs)` : ""}`,
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function main() {
  const triple = detectTargetTriple();
  const ext = process.platform === "win32" ? ".exe" : "";
  const archLabel = process.arch === "arm64" ? "aarch64" : "x86_64";
  const osLabel =
    process.platform === "win32" ? "windows" : process.platform === "darwin" ? "darwin" : "linux";
  mkdirSync(BINARIES_DIR, { recursive: true });

  await fetchGithubAsset(
    "ggml-org/llama.cpp",
    (name) => {
      if (process.platform === "linux" && process.arch === "x64") {
        return (
          /ubuntu-x64\.(tar\.gz|zip)$/i.test(name) && !/vulkan|cuda|rocm|sycl|opencl/i.test(name)
        );
      }
      if (process.platform === "win32") {
        return /win-cpu-x64\.zip$/i.test(name);
      }
      if (process.platform === "darwin" && process.arch === "arm64") {
        return /macos-arm64\.(tar\.gz|zip)$/i.test(name);
      }
      return false;
    },
    `llama-server${ext}`,
    path.join(BINARIES_DIR, `llama-server-${triple}${ext}`),
    false,
  );

  await fetchGithubAsset(
    "superradcompany/microsandbox",
    (name) => name === `msb-${osLabel}-${archLabel}${ext}`,
    `msb${ext}`,
    path.join(BINARIES_DIR, `msb-${triple}${ext}`),
    true,
  );
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.basename(process.argv[1]) === "fetch-sidecars.mjs" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  main().catch((err) => {
    console.error("[sidecars] error:", err);
    process.exit(1);
  });
}
