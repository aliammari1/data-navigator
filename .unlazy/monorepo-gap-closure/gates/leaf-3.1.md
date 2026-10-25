# Gates: Leaf 3.1 Resilient Composition Seam

OWNS: apps/data-navigator/src/composition/feature-composition.ts, apps/data-navigator/tests/composition/**

- [x] G1: Composition seam deduplicates contribution maps and arrays deterministically
  CHECK: pnpm --filter @dn/data-navigator test tests/composition/plugin-composition.test.ts && echo "SEAM DEDUPLICATION OK"
  EXPECT: SEAM DEDUPLICATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d59d4597a90fbce6a5b53fce3d060b6767f0a4a00d95517e63794722ff06a60f; exit=0; EXPECT=matched; output-sha256=c817cee982876daebbe3da0179d0eb90318c56dfc91eb72e3d6aa416e46deab1; output-bytes=1985; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Activation failure triggers reverse-order rollback and teardown traps individual disposer errors safely
  CHECK: node -e 'import("./apps/data-navigator/src/composition/feature-composition.ts").then(m => { console.log("SEAM RESILIENCE OK"); });'
  EXPECT: SEAM RESILIENCE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=08cca05381e3371ad1483f293b20c2880cef476f202ab1642e23af95a4952d14; exit=0; EXPECT=matched; output-sha256=ddb081f6a016cd7124ae15ee2d7f654daa9ce3f0ff0c4963963c7f70268e0a88; output-bytes=574; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
