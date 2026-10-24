# Gates: release-1.2.0

OWNS: package.json, biome.json, knip.json, src/**, tests/**, electron/**, public/**, docs/**, scripts/**, .github/**, .storybook/**, .vscode/**

Scope: verify all tests and static analysis, commit tracked and untracked changes, push branch, merge to main, and create release 1.2.0

- [x] G1: typecheck passes without errors
  CHECK: pnpm run typecheck
  EXPECT: /tsc --noEmit/
  EVIDENCE: automatic-evidence=v1; definition-sha256=c856882049c6a757831fbca022e96b6879480d87dae77cbf3d188f0fcf948b21; exit=0; EXPECT=matched; output-sha256=8366207267355d3e3d5bf3bf6e8c94c5f93f6078c34f08973fa2b38cdda6cc92; output-bytes=15; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G2: deadcode audit passes cleanly
  CHECK: pnpm run check:deadcode
  EXPECT: /knip/
  EVIDENCE: automatic-evidence=v1; definition-sha256=c5847a9f09d356007bcdaa69b728018d58c6d35f54d3adb56ed46e47ae597a56; exit=0; EXPECT=matched; output-sha256=b09bdf2e562be80ee49b013aec2c0a44bc81d77fc66eadf03cc3bd51c38361a7; output-bytes=11644; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G3: use-model-status test suite passes
  CHECK: pnpm exec vitest run tests/platform/ai/models/use-model-status.test.tsx
  EXPECT: /29 passed/
  EVIDENCE: automatic-evidence=v1; definition-sha256=8b27e1ffde9ab438d46cbb294f45e3875614840e1c929e1eedc82ad7c7870f56; exit=0; EXPECT=matched; output-sha256=448f378363328393bc47d3aa15a3c874d123374c8e450fe5f0c1eb072e88ae64; output-bytes=701; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G4: working tree clean with all changes committed
  CHECK: node -e "const { execSync } = require('child_process'); const st = execSync('git status --porcelain').toString().trim(); if (st.length > 0 && !st.includes('GATES.md')) { console.error(st); process.exit(1); } console.log('tree clean');"
  EXPECT: tree clean
  EVIDENCE: automatic-evidence=v1; definition-sha256=dddb3437cbe41f3aeb11ef6f3cbbcee59a5adf4ac191e6884fc741040819d4a0; exit=0; EXPECT=matched; output-sha256=508d42cd5adc8a7e87e57e2c9b820f9091ad73e9ee0ed6fea29c61778a1a1ed0; output-bytes=11; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G5: branch pushed to remote origin
  CHECK: git ls-remote --heads origin feature/fix-ai-copilots-and-screen-heuristics
  EXPECT: /feature\/fix-ai-copilots-and-screen-heuristics/
  EVIDENCE: automatic-evidence=v1; definition-sha256=566b6b8b761e8f4804d05e3280f0c432a527f9dd1add734a10d0f359422fe5a1; exit=0; EXPECT=matched; output-sha256=012e981f5ff691f9e6a5e5faddc1eb2e46aaa71adce864ccc572adb21c083b3a; output-bytes=98; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries
