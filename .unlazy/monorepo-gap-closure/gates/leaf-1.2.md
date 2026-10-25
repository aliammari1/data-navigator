# Gates: Leaf 1.2 CI Workflows & Turbo Cache Modeling

OWNS: .github/workflows/**, turbo.json

- [x] G1: CI workflows reference valid script entry points and app locations
  CHECK: node -e 'const fs = require("fs"); const ci = fs.readFileSync(".github/workflows/ci.yml", "utf8"); if (ci.includes("node scripts/bench-engines.mjs")) process.exit(1); console.log("CI WORKFLOWS OK");'
  EXPECT: CI WORKFLOWS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=9677194a652168ad157b2f21740fdf62fcc20c51b42f2d748ebdf6d5281f5c08; exit=0; EXPECT=matched; output-sha256=6f44fb986ac0aefc680bf3af1c5964c4e1b4f9ecb8ec8fb2c6dc959515983a7a; output-bytes=16; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Electron workflows target monorepo application paths and electron-builder configs
  CHECK: node -e 'const fs = require("fs"); const el = fs.readFileSync(".github/workflows/electron-linux.yml", "utf8"); if (el.includes("--config electron-builder.config.ts") && !el.includes("apps/data-navigator")) process.exit(1); console.log("ELECTRON WORKFLOWS OK");'
  EXPECT: ELECTRON WORKFLOWS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=6ddeda301627281b4f66d507a36931bf175c4aab4de91bee5b7e0963768a9745; exit=0; EXPECT=matched; output-sha256=c387eb39072dc33ec363c4891d6df41acfe2f6cc6285bb5d68fe72b25e912d4e; output-bytes=22; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G3: Turborepo task configuration captures app build outputs
  CHECK: node -e 'const t = JSON.parse(require("fs").readFileSync("turbo.json")); const outputs = t.tasks.build?.outputs || []; if (!outputs.some(o => o.includes("build/**") || o.includes("dist/**"))) process.exit(1); console.log("TURBO CACHE MODELING OK");'
  EXPECT: TURBO CACHE MODELING OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1e7017cfbe16fe633aa6524af54a15bf16715b4fa3509c28d2dd0bf94e01925a; exit=0; EXPECT=matched; output-sha256=128bc03da9b6c4985dab62382283df675d7514e2789faf6bcb98faf3e221e16a; output-bytes=24; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
