import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = new URL("../release/private-desktop-release.mjs", import.meta.url);

function fixture(run) {
  const directory = mkdtempSync(join(tmpdir(), "private-desktop-release-"));
  try {
    execFileSync("git", ["init", "-q", directory]);
    const root = {
      name: "data-navigator-monorepo",
      version: "1.3.0",
      private: true,
      packageManager: "bun@1.4.5",
      workspaces: { packages: ["apps/*"] },
    };
    const app = { name: "@dn/data-navigator", version: "1.3.0", private: true };
    writeFileSync(join(directory, "package.json"), `${JSON.stringify(root, null, 2)}\n`);
    writeFileSync(join(directory, "bun.lock"), "");
    mkdirSync(join(directory, "apps/data-navigator"), { recursive: true });
    writeFileSync(
      join(directory, "apps/data-navigator/package.json"),
      `${JSON.stringify(app, null, 2)}\n`,
    );
    writeFileSync(
      join(directory, "apps/data-navigator/CHANGELOG.md"),
      "# @dn/data-navigator\n\n## 1.3.0\n\n- Release notes.\n",
    );
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("private release announcement identifies the app without publishing or tagging", () => {
  fixture((directory) => {
    const before = readFileSync(join(directory, "package.json"), "utf8");
    const output = execFileSync(process.execPath, [script.pathname, "announce"], {
      cwd: directory,
      encoding: "utf8",
    });
    assert.match(output, /^New tag: @dn\/data-navigator@1\.3\.0\s*$/);
    assert.equal(readFileSync(join(directory, "package.json"), "utf8"), before);
    assert.equal(execFileSync("git", ["tag", "--list"], { cwd: directory, encoding: "utf8" }), "");
  });
});

test("release announcement reports the new tag to changesets/action through CHANGESETS_OUTPUT", () => {
  fixture((directory) => {
    const outputPath = join(directory, "changesets-output.ndjson");
    const announce = () =>
      execFileSync(process.execPath, [script.pathname, "announce"], {
        cwd: directory,
        encoding: "utf8",
        env: { ...process.env, CHANGESETS_OUTPUT: outputPath },
      });

    announce();
    const announced = readFileSync(outputPath, "utf8");

    execFileSync(
      "git",
      [
        "-c",
        "user.name=test",
        "-c",
        "user.email=test@example.test",
        "commit",
        "-q",
        "--allow-empty",
        "-m",
        "init",
      ],
      { cwd: directory },
    );
    execFileSync("git", ["tag", "v1.3.0"], { cwd: directory });
    announce();

    assert.deepEqual(
      { announced, afterTagging: readFileSync(outputPath, "utf8") },
      {
        announced: `${JSON.stringify({ type: "git-tag", tag: "v1.3.0", packageName: "@dn/data-navigator" })}\n`,
        afterTagging: announced,
      },
    );
  });
});

test("release announcement rejects version drift and missing release notes", () => {
  fixture((directory) => {
    const appPath = join(directory, "apps/data-navigator/package.json");
    writeFileSync(
      appPath,
      JSON.stringify({ name: "@dn/data-navigator", version: "1.2.0", private: true }),
    );
    assert.match(runFailure(directory, "announce"), /differs from product version/);
    writeFileSync(
      appPath,
      JSON.stringify({ name: "@dn/data-navigator", version: "1.3.0", private: true }),
    );
    writeFileSync(join(directory, "apps/data-navigator/CHANGELOG.md"), "# @dn/data-navigator\n");
    assert.match(runFailure(directory, "announce"), /Missing release notes/);
  });
});

test("version synchronization updates only the root installer version", () => {
  fixture((directory) => {
    const productPath = join(directory, "package.json");
    const source = readFileSync(productPath, "utf8").replace(
      '"version": "1.3.0"',
      '"version": "1.2.0"',
    );
    writeFileSync(productPath, source);
    execFileSync(process.execPath, [script.pathname, "sync"], { cwd: directory });
    assert.equal(
      readFileSync(productPath, "utf8"),
      source.replace('"version": "1.2.0"', '"version": "1.3.0"'),
    );
  });
});

test("Changesets versions the workspace app and writes release notes at the workflow path", () => {
  fixture((directory) => {
    mkdirSync(join(directory, ".changeset"));
    writeFileSync(
      join(directory, ".changeset/config.json"),
      readFileSync(new URL("../../.changeset/config.json", import.meta.url)),
    );
    writeFileSync(
      join(directory, ".changeset/release.md"),
      '---\n"@dn/data-navigator": patch\n---\n\nA private desktop release.\n',
    );
    const cli = new URL("../../node_modules/@changesets/cli/bin.js", import.meta.url);
    execFileSync(process.execPath, [cli.pathname, "version"], { cwd: directory });
    assert.equal(
      JSON.parse(readFileSync(join(directory, "apps/data-navigator/package.json"))).version,
      "1.3.1",
    );
    assert.equal(JSON.parse(readFileSync(join(directory, "package.json"))).version, "1.3.0");
    const notes = readFileSync(join(directory, "apps/data-navigator/CHANGELOG.md"), "utf8");
    assert.match(notes, /## 1\.3\.1[\s\S]*A private desktop release/);
    execFileSync(process.execPath, [script.pathname, "sync"], { cwd: directory });
    assert.equal(JSON.parse(readFileSync(join(directory, "package.json"))).version, "1.3.1");
    const announcement = execFileSync(process.execPath, [script.pathname, "announce"], {
      cwd: directory,
      encoding: "utf8",
    });
    assert.match(announcement, /^New tag: @dn\/data-navigator@1\.3\.1\s*$/);
    assert.equal(execFileSync("git", ["tag", "--list"], { cwd: directory, encoding: "utf8" }), "");
  });
});

function runFailure(directory, command) {
  try {
    execFileSync(process.execPath, [script.pathname, command], { cwd: directory, stdio: "pipe" });
  } catch (error) {
    return error.stderr.toString();
  }
  assert.fail(`${command} should have failed`);
}

test("release workflow commands and private action contract are declared", () => {
  const packageJson = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  const workflow = readFileSync(
    new URL("../../.github/workflows/release.yml", import.meta.url),
    "utf8",
  );
  assert.match(packageJson.scripts["release:version"], /changeset version/);
  assert.match(packageJson.scripts["release:publish"], /private-desktop-release\.mjs announce/);
  assert.equal(packageJson.devDependencies["@changesets/cli"], "3.0.2");
  assert.match(workflow, /create-github-releases: false/);
  assert.match(workflow, /publish-script: bun run release:publish/);
  assert.match(workflow, /apps\/data-navigator\/CHANGELOG\.md > release-notes\.md/);
  assert.doesNotMatch(
    packageJson.scripts["release:publish"],
    /changeset publish|npm publish|pnpm publish|bun publish/,
  );
});
