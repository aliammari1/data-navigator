# Gates: Leaf 1.3 Full Repository Boundary & Architecture Guard

OWNS: .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs

- [x] G1: Dependency cruiser rule set scans packages and enforces monorepo architectural layering
  CHECK: pnpm run check:deps && echo "DEPENDENCY CRUISER EXPANDED OK"
  EXPECT: DEPENDENCY CRUISER EXPANDED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e851ef1657beb1a923250c74519a89f71b945008817ae8ee58c611b9dfa4f7ca; exit=0; EXPECT=matched; output-sha256=bb0fdc5b9c89227fcf9aa864dcb59fc54d661628a118e4d4d7c05c16d8b6ccc8; output-bytes=36509; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Architecture checks verify boundary compliance and reject host imports from packages
  CHECK: pnpm run check:architecture && echo "ARCHITECTURE RULES OK"
  EXPECT: ARCHITECTURE RULES OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=385674476319546f3456fd875a8853cf73a35e4cc30f225feed50ffeb7c0cf4f; exit=0; EXPECT=matched; output-sha256=85f0475978794281213f0d712c9b88e0226d59b7224f1009cd50e53bdc032a91; output-bytes=3056; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
