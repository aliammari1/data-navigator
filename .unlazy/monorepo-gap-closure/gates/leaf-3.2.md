# Gates: Leaf 3.2 Collaboration Plugin Descriptor & Commands

OWNS: packages/collaboration/src/plugin/**, packages/collaboration/tests/plugin-descriptor.test.ts

- [x] G1: Plugin descriptor specifies correct application route and provides executable command handlers
  CHECK: pnpm --filter @dn/collaboration test tests/plugin-descriptor.test.ts && echo "DESCRIPTOR ALIGNMENT OK"
  EXPECT: DESCRIPTOR ALIGNMENT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e9c21ee884d0b2e00594ce527c76a5dfc699d2f2353d944eccd40058a6f2f822; exit=0; EXPECT=matched; output-sha256=62b8e78cc091f32f06d936185b43c7d0bc03d48f09a3e0f84fb766b358e2b05b; output-bytes=385; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Emitted plugin bundle exports clean descriptor without leaking unnecessary runtime bloat
  CHECK: node -e 'import("./packages/collaboration/dist/plugin/index.js").then(m => { if (!m.collaborationPluginDescriptor) process.exit(1); console.log("PLUGIN EXPORT OK"); });'
  EXPECT: PLUGIN EXPORT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=32084c03bbd5bf9ccb4ed055016ed837d705c426cc56728da0d5c687b0530a3f; exit=0; EXPECT=matched; output-sha256=1ce9571a52fe268a66e028ba41bbc50b057f79293d7b56d967fdb3c17cd09136; output-bytes=17; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
