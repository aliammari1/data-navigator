# Gates: Leaf 1.1 Dependencies, Packaging & Tooling

OWNS: packages/collaboration/package.json, package.json

- [x] G1: Developer packaging tools publint and attw installed and callable via pnpm exec
  CHECK: pnpm exec publint --version && pnpm exec attw --version && echo "TOOLS INSTALLED OK"
  EXPECT: TOOLS INSTALLED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=4f9b52a620f6c947b2bb1124012956496a208876c994523e99c0f05a9c5ffe30; exit=0; EXPECT=matched; output-sha256=4b41f4849e7aed2b00b15b4b05ca555cd33827801cc898a115e34e7b1af3f9ff; output-bytes=84; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: @dn/collaboration declares @dn/plugin-sdk in runtime dependencies
  CHECK: node -e 'const pkg = JSON.parse(require("fs").readFileSync("packages/collaboration/package.json")); if (!pkg.dependencies || !pkg.dependencies["@dn/plugin-sdk"]) process.exit(1); console.log("COLLAB RUNTIME DEP OK");'
  EXPECT: COLLAB RUNTIME DEP OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=26dacd6dc30a5ed63858798095903e6a15a1a6791504130af7e27957358b5d25; exit=0; EXPECT=matched; output-sha256=690bbdf16f50964b199b33477b97728f22e8cf8f5bcf24a5553d23c2d95d4670; output-bytes=22; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G3: Root package.json provides all workflow delegation scripts
  CHECK: node -e 'const pkg = JSON.parse(require("fs").readFileSync("package.json")); const required = ["test:eval", "test:mutation", "test:release-provenance", "audit:security", "audit:security:full"]; for (const s of required) if (!pkg.scripts[s]) { console.error("Missing script: " + s); process.exit(1); } console.log("WORKFLOW SCRIPTS OK");'
  EXPECT: WORKFLOW SCRIPTS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=ae16163b30d326846da5c99c8c7d9a5c2de19e2a24ef34bd29f879e6dbc9fab6; exit=0; EXPECT=matched; output-sha256=d178b763027ba5bb2b6323a59a091fc86a50ecf3676daf91af5d6237fbfe708a; output-bytes=20; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
