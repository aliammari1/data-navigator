# Leaf 1.3: Data Import, Analytics & Documents Plugins

Scope: feature-plugin-migration
OWNS: packages/data-import/**, packages/analytics/**, packages/documents/**

- [x] G1: @dn/data-import, @dn/analytics, and @dn/documents declare @dn/plugin-sdk and export ./plugin with ESM/CJS bundles
  CHECK: pnpm --filter @dn/data-import --filter @dn/analytics --filter @dn/documents build && test -f packages/data-import/dist/plugin/index.js && test -f packages/analytics/dist/plugin/index.js && test -f packages/documents/dist/plugin/index.js && echo "ALL THREE BUILDS OK"
  EXPECT: ALL THREE BUILDS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=c81e0d019f5df753d39813f0e3c1bcff296b4a3e1a41927316c1e4a5fc6af983; exit=0; EXPECT=matched; output-sha256=bc2a11a6c7e23b68ef7ff0ad93e6f8db9ed5e4e91b031e449cc0732240656fd0; output-bytes=6352; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: plugin descriptor tests pass across data-import, analytics, and documents
  CHECK: pnpm --filter @dn/data-import --filter @dn/analytics --filter @dn/documents test && echo "ALL THREE TESTS PASS"
  EXPECT: ALL THREE TESTS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=47a71c2372ea554e3054dc73ae03223fa4bd4c4f824466ad479d4a78816ff51c; exit=0; EXPECT=matched; output-sha256=ed33a538fb9db4ee76645840ce1fc7797284dbf5d8f84c178223b1da931fb1e0; output-bytes=2071; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
