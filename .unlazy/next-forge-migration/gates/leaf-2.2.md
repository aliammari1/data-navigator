# Gates: Collaboration Plugin Descriptor & Host Seam

OWNS: packages/collaboration/src/plugin/**, packages/collaboration/package.json, packages/collaboration/tsdown.config.ts, apps/data-navigator/src/composition/**, apps/data-navigator/tests/composition/**

Scope: Add optional ./plugin export to @dn/collaboration and implement typed host feature composition seam in apps/data-navigator/src/composition.

- [x] G1: @dn/collaboration exports typed plugin descriptor compatible with @dn/plugin-sdk
  CHECK: pnpm --filter @dn/collaboration test && echo "COLLAB PLUGIN EXPORT OK"
  EXPECT: COLLAB PLUGIN EXPORT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=2816cadb9b44556622915425528fe2ce1c78ecfed5978c6f5a1981f5e9ac9357; exit=0; EXPECT=matched; output-sha256=db65cb3069d86563db6305480d80dbb705042f0c9fd77c4cdabe2b663566c60c; output-bytes=492; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: host composition seam composes plugins and enforces required service bindings
  CHECK: pnpm --filter @dn/data-navigator test tests/composition/plugin-composition.test.ts && echo "HOST COMPOSITION SEAM OK"
  EXPECT: HOST COMPOSITION SEAM OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=c50a188abf2494e15d9aabc18313fcaf21e624edab48e8dcacc350e13c3e7187; exit=0; EXPECT=matched; output-sha256=979a102e601989809a652bed3fecc80d20ec170274697fc41e6bbf93c5c1b1b9; output-bytes=795; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
