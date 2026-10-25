# Gates: Complete Portable Feature Plugin Migrations Root

Scope: Complete the migration of core product features into portable capability packages with @dn/plugin-sdk descriptors, ./plugin subpath exports, tarball validation, external consumer proofs, and desktop shell composition adoption.

- [x] R1: Branch 1 Capability Packages and Plugin Descriptors verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/feature-plugin-migration/gates/node-1.md && echo "BRANCH 1 OK"
  EXPECT: BRANCH 1 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a2d90408b7552a4e6ab84ebd5c284ac7383d1f20dd71b2e938ae39fa7877f5ea; exit=0; EXPECT=matched; output-sha256=6b3fe608915f266ab0ad6327ba628db3998dcdbb6f09e71f4164a1a33df2f6e2; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R2: Branch 2 Tarball Packaging and Portability Verification verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/feature-plugin-migration/gates/node-2.md && echo "BRANCH 2 OK"
  EXPECT: BRANCH 2 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=fbc2af5098df9f8b36f0d06633f5adfafc35bd3df91669abe50dee0bae2257c0; exit=0; EXPECT=matched; output-sha256=8172915928c8ccad341a39227637c315c8068252444a1db3fe043dabb5900bbf; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R3: Branch 3 Host Composition Seam and App Registry Wiring verified
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --status /home/thethirdone/Work/Web/data-navigator-collab-snapshot/.unlazy/feature-plugin-migration/gates/node-3.md && echo "BRANCH 3 OK"
  EXPECT: BRANCH 3 OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=c736f54633f25cba0d8bdb2dd5fd91a5fb50649cb0433f3f42e9de601df18b99; exit=0; EXPECT=matched; output-sha256=4167a0a6e271b97037ce8647a1a91ed8aad800ec2f4ffd34087a7bcfb6986a68; output-bytes=47; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] R4: Entire monorepo passes comprehensive quality and feature verification suite
  CHECK: pnpm run check && pnpm run test:packages && echo "ALL QUALITY GATES PASSED"
  EXPECT: ALL QUALITY GATES PASSED
  EVIDENCE: automatic-evidence=v1; definition-sha256=b0c410a392f0ea2c0eff2d9af53d6f46f2769806e867b18fd272ebb861f9386e; exit=0; EXPECT=matched; output-sha256=5848fe8b02974c0367bd4780eba1ce4b3c9451e287e2831d2e7fd98325d2d806; output-bytes=910478; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
