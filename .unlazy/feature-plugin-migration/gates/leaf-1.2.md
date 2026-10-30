# Leaf 1.2: Data Catalog Feature Plugin Descriptor

Scope: feature-plugin-migration
OWNS: packages/data-catalog/**

- [x] G1: @dn/data-catalog declares @dn/plugin-sdk dependency, exports ./plugin, and builds ESM and CJS bundles
  CHECK: pnpm --filter @dn/data-catalog build && test -f packages/data-catalog/dist/plugin/index.js && test -f packages/data-catalog/dist/plugin/index.cjs && test -f packages/data-catalog/dist/plugin/index.d.ts && echo "CATALOG BUILD OK"
  EXPECT: CATALOG BUILD OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=786ef609e7c966f5a736b99fd86998d9a2d6250c0ed6dea22964fd1e8cb144ba; exit=0; EXPECT=matched; output-sha256=17de49a479cf0d3ad0503801fddf4dc498fa31a00a86486668882579d95a90eb; output-bytes=1439; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: @dn/data-catalog plugin descriptor tests pass
  CHECK: pnpm --filter @dn/data-catalog test && echo "CATALOG TESTS PASS"
  EXPECT: CATALOG TESTS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=5fe2f723c9de1e604dea6ebda6b5be5e7e139d88bd800f2e0e82f19aa7b56269; exit=0; EXPECT=matched; output-sha256=2955f796b394d85c54b95b5f55157c8090f9db43a23bc025cd209845e5872816; output-bytes=436; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
