# Leaf 3.2: Desktop App Registry & Multi-Plugin Wiring

Scope: feature-plugin-migration
OWNS: apps/data-navigator/src/features/desktop/core/app-registry.tsx, apps/data-navigator/src/features/dashboard-shell/**

- [x] G1: app-registry wires screen contributions from capability plugins
  CHECK: grep -q "settingsPluginDescriptor" apps/data-navigator/src/features/desktop/core/app-registry.tsx && grep -q "catalogPluginDescriptor" apps/data-navigator/src/features/desktop/core/app-registry.tsx && echo "APP REGISTRY WIRED OK"
  EXPECT: APP REGISTRY WIRED OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=7b28b4650d5d4516017ff48b0790f9301dcf647e1bc469b7b0bacbebeabf38d8; exit=0; EXPECT=matched; output-sha256=bd21134f8c95d490e0ce491074de10bf0600119c423db5bed8ecb912ae721998; output-bytes=22; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: host dashboard shell builds and typechecks cleanly with feature plugins
  CHECK: pnpm --filter @dn/data-navigator typecheck && echo "SHELL TYPECHECK OK"
  EXPECT: SHELL TYPECHECK OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=3f8d28553560342e3c49aa5fcae69b5df31293bd562882042f27a40bf25a2f27; exit=0; EXPECT=matched; output-sha256=272fc390acb57750150fa9cf636a80c6bdfb935389167a8aca70d5e7b6986451; output-bytes=35; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
