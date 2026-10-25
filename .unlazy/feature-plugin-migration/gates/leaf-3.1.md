# Leaf 3.1: Feature Composition Seam Refactor to SDK

Scope: feature-plugin-migration
OWNS: apps/data-navigator/src/composition/**, apps/data-navigator/tests/composition/**

- [x] G1: feature composition seam imports contracts directly from @dn/plugin-sdk rather than collaboration plugin
  CHECK: grep -q 'from "@dn/plugin-sdk"' apps/data-navigator/src/composition/feature-composition.ts && ! grep -q 'from "@dn/collaboration/plugin"' apps/data-navigator/src/composition/feature-composition.ts && echo "SEAM IMPORTS SDK OK"
  EXPECT: SEAM IMPORTS SDK OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=4e75443e6370c13c5ef8903b90905d5f694bdbfa5d5a51e1add61642f8340e0c; exit=0; EXPECT=matched; output-sha256=2347af67e310aae795a0aa16cc765696934d24c5c6aa0d6c96f1204ee4c8f460; output-bytes=20; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: composition unit tests verify multi-plugin composition and lifecycle
  CHECK: pnpm --filter @dn/data-navigator test tests/composition/plugin-composition.test.ts && echo "COMPOSITION TESTS PASS"
  EXPECT: COMPOSITION TESTS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=f646617015976b5d8867323b5a1d48445160be779676435e0b8af790f306c275; exit=0; EXPECT=matched; output-sha256=5b405ba0860b15f0390fb8ca5fc129cf561e56bc6c9ecad9716fa92acbf0eaa8; output-bytes=1986; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
