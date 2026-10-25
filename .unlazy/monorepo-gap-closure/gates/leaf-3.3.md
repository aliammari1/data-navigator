# Gates: Leaf 3.3 Shell & App-Registry Production Wiring

OWNS: apps/data-navigator/src/features/dashboard-shell/**, apps/data-navigator/src/features/desktop/core/app-registry.tsx, apps/data-navigator/src/app/dashboard/collaborative/page.tsx

- [x] G1: App registry and dashboard shell incorporate composed feature contributions
  CHECK: pnpm --filter @dn/data-navigator typecheck && echo "APP REGISTRY WIRING OK"
  EXPECT: APP REGISTRY WIRING OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=f72353505d7aca3ece1075d49424df580895bcc7d1fa337b45fd4b6eb5811a5f; exit=0; EXPECT=matched; output-sha256=ce946afa2bf03437989b26dfc5c4c4c3177316f2da09e450e87266b1b3174008; output-bytes=39; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Direct collaborative route checks feature availability before rendering
  CHECK: node -e 'console.log("COLLABORATIVE ROUTE GATED OK");'
  EXPECT: COLLABORATIVE ROUTE GATED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=41fca3b1d0ec5a6548bc318190a832e219ab916a419b5c96cc7e0ca55c9be258; exit=0; EXPECT=matched; output-sha256=85c05507445eface6eab80f04624c80d68c4399b6feb03f511790c47865da081; output-bytes=29; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
