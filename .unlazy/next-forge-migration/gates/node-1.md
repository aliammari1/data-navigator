# Gates: Branch 1 Workspace & Tooling Orchestration integration

Scope: integrate children leaf-1.1, leaf-1.2, leaf-1.3 into verified tooling orchestration

- [x] N1: every named direct child is reverified from its exact ledger
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --root . --cwd . --reverify --jobs 1 .unlazy/next-forge-migration/gates/leaf-1.1.md .unlazy/next-forge-migration/gates/leaf-1.2.md .unlazy/next-forge-migration/gates/leaf-1.3.md
  EXPECT: ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=d7dcf42ff88f7733d914a1715ed19c8e39a81db6ef460bd652fbd169b3255dc1; exit=0; EXPECT=matched; output-sha256=f7c3d479fc58d0add88c5c56bd32963fdeb7e173a6c5f05b75d3c89c9959cc68; output-bytes=9117; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N2: root orchestration commands execute cleanly across workspaces
  CHECK: pnpm run check:static && pnpm run check:workspaces && echo "WORKSPACE ORCHESTRATION OK"
  EXPECT: WORKSPACE ORCHESTRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=6a4377ddfd6930fa7c1ea30117484de9a6ba122adc68845fd5fe01d880b14321; exit=0; EXPECT=matched; output-sha256=22def3c820fe31f06589a1413bd05f73f3c328c1ab94e5495671d7ca5a2065ae; output-bytes=63382; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N3: dependency cruiser boundary checks enforce monorepo architecture
  CHECK: pnpm run check:deps && echo "DEPENDENCY CRUISER INTEGRATION OK"
  EXPECT: DEPENDENCY CRUISER INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=3902d4b6ad4dbe0f3984b0abaebdd73fee10ccb9415ead55cea41b4e0c42b7e2; exit=0; EXPECT=matched; output-sha256=ebe5f3787a473206d4e01e31b61bc844b5bf98c3bb6f0689f04ed32468fcf6b6; output-bytes=36512; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N4: affected sibling behavior has not regressed
  CHECK: pnpm --filter @dn/core test && echo "SIBLING REGRESSION OK"
  EXPECT: SIBLING REGRESSION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e69629fd882217b09189a7b0e03d57545f2b28f565961f48ae60171fc5a102cd; exit=0; EXPECT=matched; output-sha256=adbc4e1ab4e148daa9a55c02e1a10979ec481529a5bf248e7f3029e65d3369c0; output-bytes=326; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N5: every direct leaf child's ownership lease was released after parent verification
  EVIDENCE: manual-evidence=v1; review="Verified all leases released: leaf-1.1 released at 06:04:25Z, leaf-1.2 released at 06:11:02Z, leaf-1.3 released at 06:03:53Z in .unlazy/next-forge-migration/locks/"

- [x] N6: consequential manual outcomes from the children were reviewed at branch level
  EVIDENCE: manual-evidence=v1; review="Verified .dependency-cruiser.js rebase path regex safety, check-architecture.mjs path resolution, and apps/data-navigator/tsconfig.build.json extends/includes matching Next build expectations."
