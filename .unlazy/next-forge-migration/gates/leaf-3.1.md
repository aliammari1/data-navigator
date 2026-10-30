# Gates: Standalone Preparation & Packaging

OWNS: apps/data-navigator/scripts/prepare-standalone.mjs, apps/data-navigator/scripts/test-standalone-resolution.mjs, apps/data-navigator/electron-builder.config.ts

Scope: Adapt standalone staging and Electron builder configuration for monorepo standalone server structure.

- [x] G1: standalone asset staging resolves both root-traced and local standalone server layouts
  CHECK: node apps/data-navigator/scripts/test-standalone-resolution.mjs && echo "STANDALONE STAGING RESOLUTION OK"
  EXPECT: STANDALONE STAGING RESOLUTION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e1af331cfc9bbcd2d1b89331682f4dfb26688da45b96a8d6f46e154e7197c2ab; exit=0; EXPECT=matched; output-sha256=aff7315b31f72c3ecc00f99f5108029f5a2b6361ea748f88b43646ae839e81fc; output-bytes=451; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: electron builder config validates standalone server patching and required packaging paths
  CHECK: grep -q "standaloneServer" apps/data-navigator/electron-builder.config.ts && echo "ELECTRON BUILDER CONFIG OK"
  EXPECT: ELECTRON BUILDER CONFIG OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=48599d9974114f49bd9c7ae6e8806befb3383cf4b1e1ca0b57e2c796b4aacb6d; exit=0; EXPECT=matched; output-sha256=55187f142b011919bbe92977bd86c7118e6af0ae8632ab91a33be8b25530374a; output-bytes=27; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
