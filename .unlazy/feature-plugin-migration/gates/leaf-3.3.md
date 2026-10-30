# Leaf 3.3: Architecture Boundaries & Monorepo Quality

Scope: feature-plugin-migration
OWNS: .dependency-cruiser.js, apps/data-navigator/scripts/check-architecture.mjs

- [x] G1: dependency cruiser and architecture guard rules pass across monorepo
  CHECK: pnpm run check:workspaces && node apps/data-navigator/scripts/check-architecture.mjs && echo "BOUNDARIES OK"
  EXPECT: BOUNDARIES OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=3a0ecdb72d24c7c4ea103ea630a502bea97705a960ac3fa5c75b87d218ab8270; exit=0; EXPECT=matched; output-sha256=ae9d0398b7e738a5b798bab18a881c47e4083d6fad9aab3184a0284733a4ffa1; output-bytes=3533; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: monorepo quality check passes completely
  CHECK: pnpm run check && echo "MONOREPO QUALITY PASS"
  EXPECT: MONOREPO QUALITY PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=25cc370c5393a0ed0a256dcbce4ebad7424e3eb69f8b6b1915de2b8ed0092a95; exit=0; EXPECT=matched; output-sha256=56bf2747540801318e11270bf415af0baac3c766165c2fe427f4dcaea588cd4c; output-bytes=888824; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
