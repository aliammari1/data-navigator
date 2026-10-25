# Leaf 1.1: Settings Feature Plugin Descriptor

Scope: feature-plugin-migration
OWNS: packages/settings/**

- [x] G1: @dn/settings declares @dn/plugin-sdk dependency, exports ./plugin, and builds ESM and CJS bundles
  CHECK: pnpm --filter @dn/settings build && test -f packages/settings/dist/plugin/index.js && test -f packages/settings/dist/plugin/index.cjs && test -f packages/settings/dist/plugin/index.d.ts && echo "SETTINGS BUILD OK"
  EXPECT: SETTINGS BUILD OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=cea35fc7e00e7e21dcc523feee0a9ce3db1461ebef3511ef3c9135e03f264128; exit=0; EXPECT=matched; output-sha256=5d0942780102a0160ad0d15a673eee9f33f4e7ea9a57d4c276cca51436e841a2; output-bytes=1352; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: @dn/settings plugin descriptor tests pass
  CHECK: pnpm --filter @dn/settings test && echo "SETTINGS TESTS PASS"
  EXPECT: SETTINGS TESTS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=4ecfc8d58070cd6f55a1ac4a769edd974214dc28d2e9fea30feb592571d598ac; exit=0; EXPECT=matched; output-sha256=8f821e07b7590064ee917f6c102eec9c23466574a30fdba4f4b38b2d5cb27692; output-bytes=443; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
