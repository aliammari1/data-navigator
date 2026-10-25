# Gates: @dn/plugin-sdk Package & Contract

OWNS: packages/plugin-sdk/**

Scope: Create lightweight, zero-dependency @dn/plugin-sdk package defining feature plugin descriptors, contribution interfaces, and plugin registry.

- [x] G1: @dn/plugin-sdk defines FeaturePluginDescriptor and contribution interfaces with comprehensive tests
  CHECK: pnpm --filter @dn/plugin-sdk test && echo "PLUGIN SDK TESTS OK"
  EXPECT: PLUGIN SDK TESTS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=982b04cb2eea60f30882841d459b57f2e3cf342d3f03fa7df1909a3b005ecfbe; exit=0; EXPECT=matched; output-sha256=24b39eabb110edf4fc9d28b587d867ac8be326c486819ac7f204b318c18eeeb4; output-bytes=339; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: @dn/plugin-sdk builds clean dual ESM and CJS outputs with declaration files
  CHECK: pnpm --filter @dn/plugin-sdk build && test -f packages/plugin-sdk/dist/index.d.ts && echo "PLUGIN SDK BUILD OK"
  EXPECT: PLUGIN SDK BUILD OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=463e1289ca02d5c006d82e43b914a3b734042e6876d06782d4447d472a8699f4; exit=0; EXPECT=matched; output-sha256=4feee411273d5f4d497a4862fcc07ed2cc032d06297fcc5124569acc4806559f; output-bytes=650; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
