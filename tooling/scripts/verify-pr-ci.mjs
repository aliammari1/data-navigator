#!/usr/bin/env node
import { execSync } from "node:child_process";

function getChecks() {
  try {
    const raw = execSync(
      "gh pr checks feat/platform-monorepo --json name,state,bucket,workflow,link",
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return JSON.parse(raw);
  } catch (err) {
    if (err.stdout) {
      try {
        return JSON.parse(err.stdout.toString());
      } catch {}
    }
    return null;
  }
}

console.log("Inspecting GitHub Actions checks for feat/platform-monorepo...");
const checks = getChecks();

if (!checks || checks.length === 0) {
  console.error("No checks found yet for PR. Has the PR been opened and workflows triggered?");
  process.exit(1);
}

let pending = 0;
let failed = 0;
let passed = 0;

for (const c of checks) {
  const status = c.bucket || c.state;
  if (status === "pass" || c.state === "SUCCESS") {
    passed++;
    console.log(`  ✓ ${c.workflow || ""} -> ${c.name}: ${c.state}`);
  } else if (
    status === "pending" ||
    c.state === "PENDING" ||
    c.state === "IN_PROGRESS" ||
    c.state === "QUEUED"
  ) {
    pending++;
    console.log(`  ⏳ ${c.workflow || ""} -> ${c.name}: ${c.state}`);
  } else if (c.state === "SKIPPED" || c.state === "NEUTRAL" || status === "skipping") {
    console.log(`  - ${c.workflow || ""} -> ${c.name}: ${c.state} (skipped)`);
  } else {
    failed++;
    console.log(`  ✗ ${c.workflow || ""} -> ${c.name}: ${c.state} (${c.link})`);
  }
}

if (failed > 0) {
  console.error(`\nCI FAILED: ${failed} check(s) failed, ${passed} passed, ${pending} pending.`);
  process.exit(1);
}

if (pending > 0) {
  console.error(`\nCI PENDING: ${pending} check(s) still in progress, ${passed} passed.`);
  process.exit(1);
}

console.log(`\nAll ${passed} CI check(s) passed successfully!`);
console.log("PR CI CHECKS ALL PASSED OK");
process.exit(0);
