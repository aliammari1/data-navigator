#!/usr/bin/env node
/**
 * Validates agent context and skill files without external parsers:
 * root AGENTS.md size, internal Markdown links, referenced AGENTS.md paths,
 * skill frontmatter, trigger descriptions, reference links, and $ARGUMENTS framing.
 *
 * Usage:
 *   bun tooling/scripts/check-agent-docs.mjs
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MAX_AGENTS_LINES = 150;
const MAX_ROOT_AGENTS_BYTES = 4096;
const MAX_NAME_LENGTH = 64;
const MAX_DESCRIPTION_LENGTH = 1024;
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TRIGGER_PATTERN =
  /\b(?:use (?:this skill |proactively )?(?:when|after)|trigger when|auto-loads when)\b/i;
const MARKDOWN_LINK_PATTERN = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const AGENTS_PATH_PATTERN = /(?:^|[\s`("'])((?:[A-Za-z0-9._-]+\/)+AGENTS\.md)\b/g;
const REFERENCE_PATTERN = /(?:^|[\s`("'])(references\/[A-Za-z0-9._/-]+\.md)\b/g;
const HARNESS_TOOLS = [
  "Read",
  "Write",
  "Edit",
  "MultiEdit",
  "NotebookEdit",
  "Bash",
  "Grep",
  "Glob",
  "Agent",
  "Task",
  "TodoWrite",
  "WebFetch",
  "WebSearch",
  "LS",
  "LSP",
].join("|");
const HARNESS_TOOL_PATTERN = new RegExp(
  [
    `\\b(?:[Uu]se|[Uu]sing|[Cc]all|[Cc]alling|[Ii]nvoke|[Ii]nvoking|[Vv]ia)\\s+(?:[Tt]he\\s+)?` +
      `\`(${HARNESS_TOOLS})\`(?:\\s+[Tt]ool\\b)?`,
    `\`(${HARNESS_TOOLS})\`\\s+[Tt]ool\\b`,
    `\\b[Tt]he\\s+(?:\`)?(${HARNESS_TOOLS})(?:\`)?(?:\\s+[Tt]ool\\b)?`,
  ].join("|"),
  "g",
);

function toPosix(filePath) {
  return filePath.split(path.sep).join("/");
}

function relativePath(root, filePath) {
  return toPosix(path.relative(root, filePath));
}

function maskText(value) {
  return value.replace(/[^\n]/g, " ");
}

function stripMarkdownCode(value) {
  return value.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

function stripFencedCode(value) {
  return value.replace(/```[\s\S]*?```/g, "");
}

function parseFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return null;
  const closing = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (closing === -1) return null;

  const fields = {};
  for (const line of lines.slice(1, closing)) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    fields[match[1]] = value;
  }
  return { fields, body: lines.slice(closing + 1).join("\n") };
}

function collectSkillDirs(root, relativeDir) {
  const directory = path.join(root, relativeDir);
  if (!existsSync(directory) || !statSync(directory).isDirectory()) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(directory, entry.name))
    .sort();
}

function checkSkill(root, skillDir, requireTrigger, seenNames, errors) {
  const skillFile = path.join(skillDir, "SKILL.md");
  const relative = relativePath(root, skillFile);
  if (!existsSync(skillFile)) {
    errors.push(`${relative}: missing SKILL.md`);
    return;
  }

  const text = readFileSync(skillFile, "utf8");
  const parsed = parseFrontmatter(text);
  if (!parsed) {
    errors.push(`${relative}: invalid or missing frontmatter`);
    return;
  }

  const { fields, body } = parsed;
  const expectedName = path.basename(skillDir);
  const name = fields.name;
  if (!name) {
    errors.push(`${relative}: missing name`);
  } else {
    if (name !== expectedName) {
      errors.push(`${relative}: name "${name}" must match folder "${expectedName}"`);
    }
    if (!NAME_PATTERN.test(name) || name.length > MAX_NAME_LENGTH) {
      errors.push(
        `${relative}: name must be at most ${MAX_NAME_LENGTH} lowercase letters, digits, and hyphens`,
      );
    }
    if (seenNames.has(name)) {
      errors.push(`${relative}: duplicate skill name "${name}" (also ${seenNames.get(name)})`);
    } else {
      seenNames.set(name, relative);
    }
  }

  const description = fields.description;
  if (!description) {
    errors.push(`${relative}: missing description`);
  } else {
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      errors.push(`${relative}: description exceeds ${MAX_DESCRIPTION_LENGTH} characters`);
    }
    if (requireTrigger && !TRIGGER_PATTERN.test(description)) {
      errors.push(`${relative}: description must include a trigger phrase such as "Use when ..."`);
    }
  }

  for (const match of body.matchAll(REFERENCE_PATTERN)) {
    const reference = match[1];
    const referencePath = path.join(skillDir, reference);
    if (!existsSync(referencePath) || !statSync(referencePath).isFile()) {
      errors.push(`${relative}: referenced file "${reference}" does not exist`);
    }
  }

  if (requireTrigger) {
    for (const match of stripFencedCode(body).matchAll(HARNESS_TOOL_PATTERN)) {
      const reference = match[0].replace(/\s+/g, " ");
      errors.push(
        `${relative}: describe actions instead of harness-specific tool reference "${reference}"`,
      );
    }
  }

  let remaining = body.replace(/<user_request>[\s\S]*?<\/user_request>/g, maskText);
  remaining = stripMarkdownCode(remaining);
  if (remaining.includes("$ARGUMENTS")) {
    errors.push(
      `${relative}: $ARGUMENTS must appear inside <user_request>...</user_request> or inline code`,
    );
  }
}

function checkMarkdownFile(root, markdownFile, errors) {
  const relative = relativePath(root, markdownFile);
  if (!existsSync(markdownFile)) {
    errors.push(`${relative}: file does not exist`);
    return;
  }

  const content = readFileSync(markdownFile, "utf8");
  for (const match of content.matchAll(AGENTS_PATH_PATTERN)) {
    const referenced = match[1];
    if (referenced.startsWith(".")) continue;
    if (!existsSync(path.join(root, referenced))) {
      errors.push(`${relative}: referenced ${referenced} does not exist`);
    }
  }

  const text = stripMarkdownCode(content);
  for (const match of text.matchAll(MARKDOWN_LINK_PATTERN)) {
    const rawTarget = match[1].replace(/^<|>$/g, "");
    if (/^(?:https?:\/\/|mailto:|#)/i.test(rawTarget)) continue;
    const [target] = rawTarget.split(/[?#]/);
    if (!target) continue;
    const resolved = path.resolve(path.dirname(markdownFile), decodeURIComponent(target));
    if (!existsSync(resolved)) {
      errors.push(`${relative}: broken link "${rawTarget}"`);
    }
  }
}

function checkAgentsSize(root, relativeFile, maxBytes, errors) {
  const file = path.join(root, relativeFile);
  if (!existsSync(file)) return;
  const text = readFileSync(file, "utf8");
  const lines = text.trimEnd().split(/\r?\n/).length;
  if (lines > MAX_AGENTS_LINES) {
    errors.push(`${relativeFile}: ${lines} lines exceeds ${MAX_AGENTS_LINES}-line map limit`);
  }
  const bytes = Buffer.byteLength(text);
  if (maxBytes && bytes > maxBytes) {
    errors.push(`${relativeFile}: ${bytes} bytes exceeds ${maxBytes}-byte map limit`);
  }
}

/**
 * Checks agent documentation and skill invariants under a repository root.
 *
 * @param {string} [root] Repository root to inspect.
 * @returns {string[]} Sorted validation findings; an empty array means valid.
 */
export function checkAgentDocs(root = DEFAULT_ROOT) {
  const errors = [];
  const rootAgents = path.join(root, "AGENTS.md");
  if (!existsSync(rootAgents)) {
    errors.push("AGENTS.md: file does not exist");
  }
  checkAgentsSize(root, "AGENTS.md", MAX_ROOT_AGENTS_BYTES, errors);
  checkAgentsSize(root, "apps/data-navigator/AGENTS.md", null, errors);

  const markdownFiles = [rootAgents, path.join(root, "apps/data-navigator/AGENTS.md")];
  const docsDirectory = path.join(root, "docs");
  if (existsSync(docsDirectory) && statSync(docsDirectory).isDirectory()) {
    const docsFiles = readdirSync(docsDirectory)
      .filter((entry) => entry.endsWith(".md"))
      .sort()
      .map((entry) => path.join(docsDirectory, entry));
    markdownFiles.push(...docsFiles);
  }
  for (const markdownFile of markdownFiles) {
    checkMarkdownFile(root, markdownFile, errors);
  }

  const portableNames = new Map();
  for (const skillDir of collectSkillDirs(root, ".agents/skills")) {
    checkSkill(root, skillDir, true, portableNames, errors);
  }
  const runtimeNames = new Map();
  for (const skillDir of collectSkillDirs(root, "apps/data-navigator/src-tauri/skills")) {
    checkSkill(root, skillDir, false, runtimeNames, errors);
  }

  return [...new Set(errors)];
}

function isMainModule() {
  return Boolean(
    process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href,
  );
}

if (isMainModule()) {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_ROOT;
  const errors = checkAgentDocs(root);
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`✗ ${error}`);
    }
    console.error(`\n${errors.length} agent-doc check(s) failed.`);
    process.exit(1);
  }
  console.log("Agent docs and skills are consistent.");
}
