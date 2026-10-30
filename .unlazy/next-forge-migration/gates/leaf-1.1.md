# Gates: Orchestration Scripts & Generator Module Type

OWNS: turbo/generators/**, package.json, lefthook.yml, .github/workflows/**

Scope: Repair repository root orchestration scripts, eliminate typeless module warnings in generator, and sync lefthook and CI scripts with actual monorepo commands.

- [x] G1: turbo generators specify explicit ES module format without root typeless warnings
  CHECK: node --test tooling/tests/workspace-generator.test.mjs 2>&1 | grep -q "MODULE_TYPELESS_PACKAGE_JSON" && echo "FAIL" || echo "GENERATOR TYPE OK"
  EXPECT: GENERATOR TYPE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=2d857a1c45a6c298ef8be6ec0c09147210ead8905cd062161f8ba84877cf2148; exit=0; EXPECT=matched; output-sha256=40fe88716699f67529f18b212cfcecef2297a2e6defad812d1b45c87eb616336; output-bytes=18; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: root package.json defines valid orchestration scripts check:architecture, check:deps, and check:deadcode
  CHECK: pnpm run check:architecture && echo "ARCH SCRIPTS OK"
  EXPECT: ARCH SCRIPTS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e31501c6bee601555f1ce8d6e6bc1dc8d6c5cf053f178feadfec10e4504f0f50; exit=0; EXPECT=matched; output-sha256=e1708a20b886efc382d1061002c77e089ec52455c82e23b7ccb30a5d1eeed700; output-bytes=3050; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G3: static analysis checks pass cleanly at repository root
  CHECK: pnpm run check:static && echo "STATIC ANALYSIS OK"
  EXPECT: STATIC ANALYSIS OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=514e4fdce85936a56e853d9f5d2a362f9dadca22eeed4b282f63daa212079de7; exit=0; EXPECT=matched; output-sha256=04f80996bf30fad137b1297435c0d3f484fed04b1f4df09b91c800570afc4d56; output-bytes=62776; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
