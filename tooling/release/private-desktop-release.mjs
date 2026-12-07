import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const rootManifest = join(root, "package.json");
const appManifest = join(root, "apps/data-navigator/package.json");

function readManifest(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function assertVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (
    !match ||
    Number(match[1]) < 1 ||
    (Number(match[1]) === 1 && Number(match[2]) === 0 && Number(match[3]) < 8)
  ) {
    throw new Error(`Unsupported desktop release version: ${version}`);
  }
}

function sync() {
  const version = readManifest(appManifest).version;
  assertVersion(version);
  const source = readFileSync(rootManifest, "utf8");
  const product = JSON.parse(source);
  if (product.name !== "data-navigator-monorepo" || product.private !== true) {
    throw new Error("Unexpected product manifest");
  }
  if (product.version !== version) {
    const updated = source.replace(
      /("version"\s*:\s*")[^"]+("\s*,?)/,
      (_, prefix, suffix) => `${prefix}${version}${suffix}`,
    );
    if (updated === source || JSON.parse(updated).version !== version) {
      throw new Error("Could not synchronize product version");
    }
    writeFileSync(rootManifest, updated);
  }
}

function announce() {
  const product = readManifest(rootManifest);
  const app = readManifest(appManifest);
  assertVersion(app.version);
  if (product.private !== true || app.private !== true || app.name !== "@dn/data-navigator") {
    throw new Error("Private desktop application manifests are required");
  }
  if (app.version !== product.version) {
    throw new Error(
      `Desktop app version ${app.version} differs from product version ${product.version}`,
    );
  }
  const tag = `v${app.version}`;
  const existing = execFileSync("git", ["tag", "--list", tag], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  if (existing === tag) {
    console.log(`Release ${tag} already has a tag; no new release announced.`);
    return;
  }
  const changelog = readFileSync(join(root, "apps/data-navigator/CHANGELOG.md"), "utf8");
  const entry = changelog.split(/^## /m).find((section) => section.startsWith(`${app.version}\n`));
  if (!entry?.slice(app.version.length).trim()) {
    throw new Error(`Missing release notes for ${app.version}`);
  }
  console.log(`New tag: ${app.name}@${app.version}`);
  // changesets/action v2 decides whether anything was published from this file, which the Changesets
  // CLI would normally fill in. The workflow creates the vX.Y.Z tag after the gated action succeeds.
  if (process.env.CHANGESETS_OUTPUT) {
    const event = { type: "git-tag", tag, packageName: app.name };
    appendFileSync(process.env.CHANGESETS_OUTPUT, `${JSON.stringify(event)}\n`);
  }
}

try {
  switch (process.argv[2]) {
    case "sync":
      sync();
      break;
    case "announce":
      announce();
      break;
    default:
      throw new Error("Usage: private-desktop-release.mjs <sync|announce>");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
