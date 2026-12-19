import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkAgentDocs } from "../scripts/check-agent-docs.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const roots = [];

async function createFixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "dn-agent-docs-"));
  roots.push(root);
  const portableDir = path.join(root, ".agents/skills/portable-skill");
  const runtimeDir = path.join(root, "apps/data-navigator/src-tauri/skills/runtime-skill");
  await mkdir(path.join(root, "docs"));
  await mkdir(path.join(root, "apps/data-navigator"), { recursive: true });
  await mkdir(path.join(portableDir, "references"), { recursive: true });
  await mkdir(path.join(runtimeDir, "references"), { recursive: true });
  await writeFile(
    path.join(root, "AGENTS.md"),
    "# Map\n\n- [Architecture](docs/architecture.md)\n\nApp guidance lives in `apps/data-navigator/AGENTS.md`.\n",
  );
  await writeFile(
    path.join(root, "docs/architecture.md"),
    "# Architecture\n\nSee the [app guide](../apps/data-navigator/AGENTS.md).\n",
  );
  await writeFile(
    path.join(root, "apps/data-navigator/AGENTS.md"),
    "# App\n\nSee the [map](../../AGENTS.md).\n",
  );
  await writeFile(
    path.join(portableDir, "SKILL.md"),
    '---\nname: portable-skill\ndescription: "Do the task. Use when testing skills."\n---\n\n## User Input\n\n<user_request>\n$ARGUMENTS\n</user_request>\n\nRead `references/details.md` when needed.\n',
  );
  await writeFile(path.join(portableDir, "references/details.md"), "# Details\n");
  await writeFile(
    path.join(runtimeDir, "SKILL.md"),
    '---\nname: runtime-skill\ndescription: "Runtime workflow."\n---\n\nUse `references/rules.md`.\n',
  );
  await writeFile(path.join(runtimeDir, "references/rules.md"), "# Rules\n");
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

test("accepts the repository agent docs and skills", () => {
  assert.deepEqual(checkAgentDocs(REPO_ROOT), []);
});

test("accepts a valid agent-doc fixture", async () => {
  assert.deepEqual(checkAgentDocs(await createFixture()), []);
});

test("reports oversized root maps and broken agent references", async () => {
  const root = await createFixture();
  await writeFile(
    path.join(root, "AGENTS.md"),
    `${Array.from({ length: 151 }, (_, index) => `line ${index}`).join("\n")}\n[Missing](docs/missing.md) \`apps/missing/AGENTS.md\`\n`,
  );

  assert.deepEqual(checkAgentDocs(root), [
    "AGENTS.md: 152 lines exceeds 150-line map limit",
    "AGENTS.md: referenced apps/missing/AGENTS.md does not exist",
    'AGENTS.md: broken link "docs/missing.md"',
  ]);
});

test("reports invalid portable skill metadata, framing, and references", async () => {
  const root = await createFixture();
  await writeFile(
    path.join(root, ".agents/skills/portable-skill/SKILL.md"),
    "---\nname: wrong-name\ndescription: Does the task without a trigger.\n---\n\n$ARGUMENTS\n\nRead `references/missing.md`.\nUse the `Read` tool to open files.\n",
  );

  assert.deepEqual(checkAgentDocs(root), [
    '.agents/skills/portable-skill/SKILL.md: name "wrong-name" must match folder "portable-skill"',
    '.agents/skills/portable-skill/SKILL.md: description must include a trigger phrase such as "Use when ..."',
    '.agents/skills/portable-skill/SKILL.md: referenced file "references/missing.md" does not exist',
    '.agents/skills/portable-skill/SKILL.md: describe actions instead of harness-specific tool reference "Use the `Read` tool"',
    ".agents/skills/portable-skill/SKILL.md: $ARGUMENTS must appear inside <user_request>...</user_request> or inline code",
  ]);
});
