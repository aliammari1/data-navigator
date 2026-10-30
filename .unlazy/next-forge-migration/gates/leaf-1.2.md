# Gates: Architecture Rules & Dependency Cruiser Rebase

OWNS: .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs

Scope: Rebase dependency cruiser boundaries and architecture rules to current monorepo layout, verifying package boundaries and zero illegal host reaches.

- [x] G1: dependency cruiser runs from repository level and validates monorepo boundaries with zero errors
  CHECK: pnpm run check:deps && echo "DEPCRUISE REBASED OK"
  EXPECT: DEPCRUISE REBASED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=988451e1ad4296d0b431a3c16c5a219fc280b0875616cb46925d1b75919649ea; exit=0; EXPECT=matched; output-sha256=591fcfebdc4ae16bc89c12d2628fc1497c7fbadaa63d9e6b3e357849f71352c9; output-bytes=36499; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: architecture guard verifies package independence and legacy module absence
  CHECK: pnpm run check:architecture && echo "ARCHITECTURE GUARD REBASED OK"
  EXPECT: ARCHITECTURE GUARD REBASED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=4d0559fb8ad0e36521b3ab742d3adf32a5de5ad8c44cb53968829bc4123c284f; exit=0; EXPECT=matched; output-sha256=7776c304c08d30c1fda1861647e76922baa44abc3704f2d3530a31f274018764; output-bytes=3064; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
