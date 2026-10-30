# Gates: Public Repository and Verified CI Workflows

OWNS: GATES.md, docs/archive/**, tooling/scripts/**, .github/workflows/**

Scope: Make aliammari1/data-navigator public via gh, push feat/platform-monorepo, and ensure all CI workflows pass without workarounds.

- [x] G1: Repository visibility is configured as public on GitHub
  CHECK: node -e 'import("child_process").then(({execSync}) => { const res = JSON.parse(execSync("gh repo view aliammari1/data-navigator --json visibility", {encoding:"utf8"})); if (res.visibility !== "PUBLIC") process.exit(1); console.log("REPO VISIBILITY PUBLIC OK"); })'
  EXPECT: REPO VISIBILITY PUBLIC OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=c625e78beea7a7035c9f1217e82be82eda75306fd39731d064ac1bc5e4ec81bd; exit=0; EXPECT=matched; output-sha256=f2cc90ad5e678582a4fdb4d39aaad6e31df5007cb225088a53ed3225500e6a1b; output-bytes=26; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=2e2df63d360c/59 entries

- [x] G2: Feature branch is pushed to remote origin
  CHECK: git ls-remote --heads origin feat/platform-monorepo | grep -q "refs/heads/feat/platform-monorepo" && echo "BRANCH PUSHED OK"
  EXPECT: BRANCH PUSHED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=241410e2482fd0125c94c9a0084de8caf5bf258b4696c48a5971a80f299aa15f; exit=0; EXPECT=matched; output-sha256=27eb899c06faae6ebda67ce1bee8153bfb5c42f8960dfc7d1d4bca1aca812e81; output-bytes=17; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=2e2df63d360c/59 entries

- [x] G3: Pull request is opened for feat/platform-monorepo against main
  CHECK: gh pr view feat/platform-monorepo --json state --jq .state | grep -q "^OPEN$" && echo "PR OPEN OK"
  EXPECT: PR OPEN OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=ef1f7a0a5e62094b12428ce2a5f88ec4ac4b706fb990c2c15b2519dc1b75716c; exit=0; EXPECT=matched; output-sha256=1ce0dbc8564135b98530d6ced19762467cbb72ca7ebbcdb25a2ddd02edbcf7b8; output-bytes=11; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=2e2df63d360c/59 entries

- [x] G4: Local monorepo boundaries and static checks pass cleanly
  CHECK: pnpm run check:workspaces && pnpm run check:static && echo "LOCAL CHECKS PASSED OK"
  EXPECT: LOCAL CHECKS PASSED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=bd75502b06bffeb746b01334b5b20bbfd68f142388b8c23bc5d013ee8856a0f7; exit=0; EXPECT=matched; output-sha256=4bbc6761590fa74a5f9c6b6be4209c71e4d8c4bd7d33f4656b8ccfb252ac339b; output-bytes=78074; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=2e2df63d360c/59 entries

- [x] G5: All GitHub Actions CI checks on the pull request complete successfully
  CHECK: node tooling/scripts/verify-pr-ci.mjs
  EXPECT: PR CI CHECKS ALL PASSED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=3c19a12eace8f3fc7ea157379889566621a24aa283835df05237e942650d6e91; exit=0; EXPECT=matched; output-sha256=7de7305b2ecc4ebe49a05c350533beb9d20f97af0df0e9138dafcb753b4f7334; output-bytes=966; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=2e2df63d360c/59 entries
