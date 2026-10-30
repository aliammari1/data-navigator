# Leaf 2.1: Multi-Package Tarball Packing & Lint

Scope: feature-plugin-migration
OWNS: tooling/tests/pack-validation.test.mjs

- [x] G1: pack validation test exercises tarball generation, publint, and attw across capability packages
  CHECK: grep -q "@dn/settings" tooling/tests/pack-validation.test.mjs && grep -q "@dn/data-catalog" tooling/tests/pack-validation.test.mjs && echo "PACK TEST COVERS PACKAGES"
  EXPECT: PACK TEST COVERS PACKAGES
  EVIDENCE: automatic-evidence=v1; definition-sha256=c24b8533fd36094012317ad16428340cffb77407b34530dd75c63e4f614172c2; exit=0; EXPECT=matched; output-sha256=e3002ff85cf274585e5b0868825e3210c30033ec1c6f6f1adb69adf0d2d7d7c3; output-bytes=26; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: pack validation passes with publint and attw
  CHECK: node tooling/tests/pack-validation.test.mjs && echo "PACK VALIDATION ALL MET"
  EXPECT: PACK VALIDATION ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=a062bed96cde63d943a40b1fb91137b3379b95774908a45e5884d3a411ae6bae; exit=0; EXPECT=matched; output-sha256=7720a669d0e4af28c66fa253aa3da0ffd3b636b205c52098858ad20f0bcbfc61; output-bytes=3847; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
