# Leaf 2.2: Multi-Feature Detached External Consumer

Scope: feature-plugin-migration
OWNS: tooling/tests/external-portability.test.mjs

- [x] G1: external portability test covers multi-feature package plugin imports
  CHECK: grep -q "@dn/settings/plugin" tooling/tests/external-portability.test.mjs && grep -q "@dn/data-catalog/plugin" tooling/tests/external-portability.test.mjs && echo "EXTERNAL TEST COVERS MULTI-FEATURE"
  EXPECT: EXTERNAL TEST COVERS MULTI-FEATURE
  EVIDENCE: automatic-evidence=v1; definition-sha256=3bfdf5fe689a288316fd4a1747a77d807d2f02e4dac58fb9916b1e73573e06f1; exit=0; EXPECT=matched; output-sha256=8bd4a61d935ffb80ed6edfd23b4e9de28cea5e4b0c72813212fc46fff9721f42; output-bytes=35; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: external consumer test executes with zero workspace symlinks
  CHECK: node tooling/tests/external-portability.test.mjs && echo "EXTERNAL PORTABILITY ALL MET"
  EXPECT: EXTERNAL PORTABILITY ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=c103e4717d9bd9f5efa81815b5ecb861f7f8a447fc1a3f21f5e8f5d801964a12; exit=0; EXPECT=matched; output-sha256=c4e5f4e6566839161d934fbb9ddb911be1bfe0bec1a79c44fc576d439e5b3535; output-bytes=2410; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
