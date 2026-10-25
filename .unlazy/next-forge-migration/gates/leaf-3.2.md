# Gates: Documentation Sync & Parity Verification

OWNS: docs/**

Scope: Synchronize architecture documentation, plugin guide, and migration status to reflect Next Forge-style structure and verified developer commands.

- [x] G1: docs/monorepo-migration.md documents apps/packages structure, plugin-sdk, and developer commands
  CHECK: test -f docs/monorepo-migration.md && grep -q "plugin-sdk" docs/monorepo-migration.md && grep -q "apps/data-navigator" docs/monorepo-migration.md && echo "MONOREPO DOCS SYNCED OK"
  EXPECT: MONOREPO DOCS SYNCED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=5d3576c6a25ca6e045a92bc3786bfa56b3b9efc99b9523fe9177b65581bc6794; exit=0; EXPECT=matched; output-sha256=c6bb0d718c64519363c16a5c4551422ecd4b9314a921e72d762772bf0731fc5b; output-bytes=24; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: portable features migration plan updated to reflect active implementation
  CHECK: test -f docs/portable-features-migration-plan.md && grep -q "plugin-sdk" docs/portable-features-migration-plan.md && echo "MIGRATION PLAN SYNCED OK"
  EXPECT: MIGRATION PLAN SYNCED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a76e924c63cce2b30e16ec0e83c9c9a605a61b5ac38faf1c28b6efc734997b6b; exit=0; EXPECT=matched; output-sha256=5cb663aa65652c38e4b3f92fa3888d993b9b292b0e4c06b5bf1910c38a12a0f0; output-bytes=25; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
