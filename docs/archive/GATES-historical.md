# Gates: Full Platform Capability Packages Migration

> Historical record from an earlier migration. Its package names and completion claims do not describe the current workspace; see `docs/architecture/package-ownership.md` for current ownership.

OWNS: packages/**, apps/**, tooling/**, src/**, docs/**, package.json, pnpm-workspace.yaml, turbo.json, tsconfig.json

Scope: Extract all domain and engine capabilities from src/ and electron/ into independently buildable, testable packages (@dn/data-catalog, @dn/settings, @dn/data-import, @dn/storage, @dn/visualization, @dn/analytics, @dn/documents, @dn/data-engine, @dn/ai-engine, @dn/electron-bridge) with zero cross-feature imports and verified isolation.

- [x] G1: @dn/data-catalog package extracted with filesystem node contracts and independent tests
  CHECK: pnpm --filter @dn/data-catalog test && echo "DATA CATALOG OK"
  EXPECT: DATA CATALOG OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1bf28ba27aaec41cdc49cd39e902d4239c9922c7e7ffda53ba60c9918949dae1; exit=0; EXPECT=matched; output-sha256=93963f3ace92b5113bd23910406d89f19d8a7a672a3b0b3aecd4d6c2f7ac9cf0; output-bytes=328; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G2: @dn/settings package extracted with settings schema, numeric clamping, and independent tests
  CHECK: pnpm --filter @dn/settings test && echo "SETTINGS OK"
  EXPECT: SETTINGS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d7129a79bfc0ba6c0d9d5d4d320d0dfbae9690e426825c43c2b903fc8e7fe50d; exit=0; EXPECT=matched; output-sha256=4c29cf1154f4e53817532350e9f87fde657b2d2bfb388058204db1399a9af84a; output-bytes=331; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G3: @dn/data-import package extracted with data ingestion contracts and independent tests
  CHECK: pnpm --filter @dn/data-import test && echo "DATA IMPORT OK"
  EXPECT: DATA IMPORT OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=8e8093a75172c10d5dfc1a18520a7e90074a16485f32cba2b5e28e487dcf722f; exit=0; EXPECT=matched; output-sha256=01f80ec5540a9a9d94ba422568d2a93aad639b15bac8e079533e0a9f97e129e2; output-bytes=329; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G4: @dn/storage package extracted with persistent storage interfaces and in-memory test adapter
  CHECK: pnpm --filter @dn/storage test && echo "STORAGE OK"
  EXPECT: STORAGE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=33fc98b8e5838eb5db5cfc1813ccdd4953e10e6f361bc37ff8583be0c762d306; exit=0; EXPECT=matched; output-sha256=e22490287fe718bf0542ee3c204ccac3c9b1bf9363419752cafd46df726dd6e7; output-bytes=327; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G8: @dn/visualization package extracted with stats primitives and deterministic RNG
  CHECK: pnpm --filter @dn/visualization test && echo "VISUALIZATION OK"
  EXPECT: VISUALIZATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1eb5e1e6c2d51aa70bb3e19348c12303e18bb9de52adfdd588d544ef9bd7f83a; exit=0; EXPECT=matched; output-sha256=a4eb196ab10130bb06642b8ac2b55feab345a79f83083266fb485b84666248f9; output-bytes=339; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G9: @dn/analytics package extracted with formatting, status dictionary, and metric types
  CHECK: pnpm --filter @dn/analytics test && echo "ANALYTICS OK"
  EXPECT: ANALYTICS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=debe02a3af161b6de6fc428b6349a28763405a3953913c23cf75d5d4eba3b792; exit=0; EXPECT=matched; output-sha256=80d5854c09cf80a163ce0851c488c5956eeb3b7ffad3673f7f8e6e2460763726; output-bytes=326; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G10: @dn/documents package extracted with office template definitions and export contracts
  CHECK: pnpm --filter @dn/documents test && echo "DOCUMENTS OK"
  EXPECT: DOCUMENTS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=9f8ec7c861b416b34797bdc7e88c24304443a0c053b33a001b8f35ed155b90d6; exit=0; EXPECT=matched; output-sha256=b6bc54aa9614fc9f0a1ea454ff7bc5bc655bc9c722868ce1e7aad25e0a9ff166; output-bytes=327; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G11: @dn/data-engine package extracted with SQL guard and query interfaces
  CHECK: pnpm --filter @dn/data-engine test && echo "DATA ENGINE OK"
  EXPECT: DATA ENGINE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d4fe72693794056ae5f201dcf416728f560e0b16be37bb26af6bb6c26d751106; exit=0; EXPECT=matched; output-sha256=3ee99e54b7a2f62539dfc0baada81b79bdbac7db9dc05ae235149ae63d347588; output-bytes=331; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G12: @dn/ai-engine package extracted with structured output parser and AI interfaces
  CHECK: pnpm --filter @dn/ai-engine test && echo "AI ENGINE OK"
  EXPECT: AI ENGINE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=dbe37b66acb128b4024885faa00ac9f89a3ad4fa09869639fe6aa6aea430b347; exit=0; EXPECT=matched; output-sha256=ffed6b7059aaaa5d923c09b453e52badc6184b10deabfcfae6b88d6beddbdad3; output-bytes=328; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G13: @dn/electron-bridge package extracted with filter guard and IPC schemas
  CHECK: pnpm --filter @dn/electron-bridge test && echo "ELECTRON BRIDGE OK"
  EXPECT: ELECTRON BRIDGE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=8c6f4e026bd41280a6e76f2f09e9c890fd4ee19aebb183c40b63c964e1404e0e; exit=0; EXPECT=matched; output-sha256=1cf20d3b68c42d33b70fa00082de403b0924d750d8f50efa12e17bdf0233c447; output-bytes=342; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G14: Turbo boundaries enforce clean separation across all workspace packages
  CHECK: pnpm exec turbo boundaries && echo "TURBO BOUNDARIES OK"
  EXPECT: TURBO BOUNDARIES OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e24f87ed43d57c78972ac8626d8fced47bd6f0fb450231169a7390cc42459b6e; exit=0; EXPECT=matched; output-sha256=8d15031b07a47558d10c825c4a227655a792818ad1fa6638bb50408dece94de5; output-bytes=110; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G15: Monorepo package test suite passes across all packages via Turbo
  CHECK: pnpm run test:packages && echo "ALL PACKAGES TESTED OK"
  EXPECT: ALL PACKAGES TESTED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=433191caf5c78a293c6ffc6d58ba0e6bf73d2f366498326a088922c63403ce49; exit=0; EXPECT=matched; output-sha256=19aa65ce98b078824aaea5788d551bbff1bd4c8153036e98c06ba013d746d0e0; output-bytes=18092; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G16: Monorepo-wide typecheck passes across all packages and host
  CHECK: pnpm run typecheck && echo "ALL TYPECHECKS OK"
  EXPECT: ALL TYPECHECKS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=ff94e60ee5be369db74ec12c49ab250b915a96852de0c5c11c14918887a39ccd; exit=0; EXPECT=matched; output-sha256=a99cd8c96a7f55f512f3a19cdca26d0aa62829238ea96bd3a899fc2cf18debd2; output-bytes=8164; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G17: Option B - Domain UI screens and components are exported from feature packages (@dn/data-catalog, @dn/settings, @dn/data-import, @dn/analytics, @dn/desktop-shell, @dn/ai-assistant, @dn/documents) and verified with component tests
  CHECK: pnpm run test:packages && echo "FEATURE UI PACKAGES OK"
  EXPECT: FEATURE UI PACKAGES OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=b1d2fd32c55c8a8bb38372d331bc8db5b5876e888fea38d60de502723b535fb0; exit=0; EXPECT=matched; output-sha256=5e52e72c17823c302dfc7f3f07a321f8fba6f2176e806eb5e32a3e4907009557; output-bytes=41039; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G18: Option A - Desktop application host relocated to apps/data-navigator and root src and electron directories are absent
  CHECK: test -d apps/data-navigator/src && test ! -d src && test ! -d electron && echo "HOST RELOCATED OK"
  EXPECT: HOST RELOCATED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=0b879160ef437320808bb02d82c0f68488cb2fef5bb68baf4f676b38d665c28d; exit=0; EXPECT=matched; output-sha256=764e213d6d35e3ac910602d9464b70a2c86164cc20949c702e56c9600b16e840; output-bytes=18; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G19: Option A - Desktop application host builds and passes typecheck in apps/data-navigator
  CHECK: pnpm --filter @dn/data-navigator typecheck && echo "APP TYPECHECK OK"
  EXPECT: APP TYPECHECK OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=ad85575555893406026a2439eb666b693ad00cab3bd864f8f0a56218a307c054; exit=0; EXPECT=matched; output-sha256=2853207485199af2fff3bfff7ca8f0c09497cd48823e6da2b517092bfbd7155c; output-bytes=112; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G20: Option A - Full desktop application unit test suite passes completely from apps/data-navigator
  CHECK: pnpm --filter @dn/data-navigator test && echo "APP TESTS PASSED OK"
  EXPECT: APP TESTS PASSED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a5b42880983bf60c95c825003d3dc45f3ee4781b489493b19230b5cbb43cad7a; exit=0; EXPECT=matched; output-sha256=61f7044981919912dcca2853e3dd108c2e39bcabc2263e856870c92b7fb19e85; output-bytes=115; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries

- [x] G21 (historical; demo removed): Standalone collaboration demo proof app builds and verifies zero desktop imports
  CHECK: pnpm --filter @dn/app-collaboration-demo test && echo "STANDALONE PROOF OK"
  EXPECT: STANDALONE PROOF OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d4d2ef141ca35c7e378313621df818c494aa54e228b01f1dc0a93a545fc67379; exit=0; EXPECT=matched; output-sha256=186406124e7058dcf2a418193eb3894a65af9eabd2ae994657f579bde3b06ee8; output-bytes=462; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=77e2a3bb2e22/56 entries
