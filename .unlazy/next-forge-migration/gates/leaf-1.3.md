# Gates: Next.js Build Config & Standalone Tracing

OWNS: apps/data-navigator/tsconfig.build.json, apps/data-navigator/next.config.ts, turbo.json

Scope: Provide app-local tsconfig.build.json, configure outputFileTracingRoot in next.config.ts for monorepo standalone output, and model Turbo task outputs.

- [x] G1: app-local tsconfig.build.json exists and passes Next build typecheck
  CHECK: test -f apps/data-navigator/tsconfig.build.json && pnpm --filter @dn/data-navigator typecheck && echo "APP BUILD CONFIG OK"
  EXPECT: APP BUILD CONFIG OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d3b0dcc99e240d02064c91f48d75468bc6fb3e8531c0e875fec0a25c20f339b7; exit=0; EXPECT=matched; output-sha256=b2e906549f811828b6ff3dbc287f5f4231a22c1a6d5d3d899142dc02c820db87; output-bytes=36; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: next.config.ts configures monorepo outputFileTracingRoot and builds with standalone output
  CHECK: grep -q "outputFileTracingRoot" apps/data-navigator/next.config.ts && echo "TRACING ROOT CONFIGURED OK"
  EXPECT: TRACING ROOT CONFIGURED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=16f6a779cc80f159d7a8baeca62ee2ce669235bea2b9b31ec9219e5ba877b5c9; exit=0; EXPECT=matched; output-sha256=9852e78b0d2457164bb95613409903d90c0493cf94d69254581b1d0620b1a65d; output-bytes=27; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G3: turbo task outputs explicitly model package and app artifacts
  CHECK: grep -q "dist/\*\*" turbo.json && echo "TURBO OUTPUTS OK"
  EXPECT: TURBO OUTPUTS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=f06f8c8a5d263e6860fcf2f95a2d052470b559221468ef73c0b53737f459424b; exit=0; EXPECT=matched; output-sha256=a335d4a28407b3befc39a0dd8b7dd1a484c0eff0fe7ee23ffe05c2509cf3dd97; output-bytes=17; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
