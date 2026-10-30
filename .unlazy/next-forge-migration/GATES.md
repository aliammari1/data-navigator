# Gates: Next Forge Monorepo Migration Root

Scope: Complete monorepo migration to Next Forge apps/packages structure with portable feature plugins, robust orchestration, verified isolation, and working desktop packaging.

- [x] R1: Branch 1 Workspace & Tooling Orchestration verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/next-forge-migration/gates/node-1.md && echo "BRANCH 1 OK"
  EXPECT: BRANCH 1 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=480310095f9804f2f0a2369ed8e2ee7c2a7baabd6a7c069c0dd2475d0cb5c6a0; exit=0; EXPECT=matched; output-sha256=8bb22ba5f8053b4f60cca25e36038f6a6ceb3b11f84ed80c468d2fe007792742; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R2: Branch 2 Plugin Architecture & Portable Features verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/next-forge-migration/gates/node-2.md && echo "BRANCH 2 OK"
  EXPECT: BRANCH 2 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=5dc041030626d0c9dd482cef7cdef09bd28450f0b1cee632821d4b4858513e00; exit=0; EXPECT=matched; output-sha256=bdb530842b6c0a9aad489c54bb8de7b4ef535ca0c0075499aadb32a268ce7bfe; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R3: Branch 3 Desktop Packaging & Documentation verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/next-forge-migration/gates/node-3.md && echo "BRANCH 3 OK"
  EXPECT: BRANCH 3 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=bcade646ad4bb95b9c89b4e79a7824dacd1afe818f44dd42482989f40e4f4f9d; exit=0; EXPECT=matched; output-sha256=587dbb5d75d24a70f0499d734499f425be75bcc88d57ba6cbca7bf47f1bce350; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R4: Entire monorepo passes comprehensive quality suite
  CHECK: pnpm run check && pnpm run test:packages && echo "MONOREPO QUALITY SUITE PASSED"
  EXPECT: MONOREPO QUALITY SUITE PASSED
  EVIDENCE: automatic-evidence=v1; definition-sha256=f46e97e37a082517739deaa4786d8aaa682bd4db0a3dedfd43d70834bb75de31; exit=0; EXPECT=matched; output-sha256=a4313d712b7e1e20039acfc0304ab7a425309c69b03719ce1a73c7d2a212e803; output-bytes=939732; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
