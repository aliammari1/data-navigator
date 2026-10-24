# Gates: fix-e2e-and-release-1.2.0

OWNS: tests/e2e/**, GATES.md

Scope: fix Playwright selector ambiguity and French localization mismatches, verify all E2E tests pass locally, push, pass GitHub CI, merge PR #87, and release v1.2.0

- [x] G1: Anchor Overview and review tab button selectors in collaboration journey
  CHECK: node -e "const f = require('fs').readFileSync('tests/e2e/collaboration-journey.spec.ts', 'utf8'); if (!f.includes('Overview') || !f.includes('Vue d')) process.exit(1); console.log('G1 passed');"
  EXPECT: G1 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=97f0e42f322ee8231d9ed393c62910b661b7b0e621d9881191741ec24405126f; exit=0; EXPECT=matched; output-sha256=f2eccf07a7062467a5e1b23d69231bfa88022ee4216c3f1e8a5ea1e77b9da4b7; output-bytes=10; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G2: Fix French localized radio and button selectors in complete user journeys
  CHECK: node -e "const f = require('fs').readFileSync('tests/e2e/complete-user-journeys.spec.ts', 'utf8'); if (!f.includes('light|clair') || !f.includes('shortcuts|raccourcis')) process.exit(1); console.log('G2 passed');"
  EXPECT: G2 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=ffe9d729c004430a4aa0a4fed01d401ffe2437c728b157c71626f030aac61a2f; exit=0; EXPECT=matched; output-sha256=c74a08aa586d438fefdfe1d4364f4bf45ae7e75d1e81e8dfb92248c3957ab5f8; output-bytes=10; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G3: Eliminate error-masking assertion in CSV import journey
  CHECK: node -e "const f = require('fs').readFileSync('tests/e2e/complete-user-journeys.spec.ts', 'utf8'); if (f.includes('/duckdb|electronduckdb|erreur|error|prêt|ready/i')) process.exit(1); console.log('G3 passed');"
  EXPECT: G3 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=361cb354b799dc441ea99ca9e1bc7ca24df187d20ecd242ad84f90a7728e0ab8; exit=0; EXPECT=matched; output-sha256=b30cad4da2edf142d7cdc47baaae62d2eba7646b12e1eb744ecb2c44d6bcf3b5; output-bytes=10; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [ ] G4: Full Playwright E2E test suite passes locally
  CHECK: node -e "const { execSync } = require('child_process'); execSync('pnpm exec playwright test', { stdio: 'inherit' }); console.log('playwright-suite-passed');"
  EXPECT: playwright-suite-passed
  EVIDENCE: pending

- [x] G5: All changes committed and pushed to remote origin
  CHECK: git ls-remote --heads origin feature/fix-ai-copilots-and-screen-heuristics
  EXPECT: /feature\/fix-ai-copilots-and-screen-heuristics/
  EVIDENCE: automatic-evidence=v1; definition-sha256=566b6b8b761e8f4804d05e3280f0c432a527f9dd1add734a10d0f359422fe5a1; exit=0; EXPECT=matched; output-sha256=f8528c2ec35cf28f33d58268efdc2f73539ae0b994dd516a921df0142fdaba21; output-bytes=98; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [ ] G6: Pull request merged to main and release published
  EVIDENCE: pending
