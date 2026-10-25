# Leaf 2.3: Multi-Package Detached Source-Copy Build

Scope: feature-plugin-migration
OWNS: tooling/tests/source-copy-build.test.mjs

- [x] G1: source copy build test includes settings, data-catalog, and data-import closures
  CHECK: grep -q "packages/settings" tooling/tests/source-copy-build.test.mjs && grep -q "packages/data-catalog" tooling/tests/source-copy-build.test.mjs && echo "SOURCE COPY COVERS PACKAGES"
  EXPECT: SOURCE COPY COVERS PACKAGES
  EVIDENCE: automatic-evidence=v1; definition-sha256=74cd3f75efc7c065d3d6a93c3750ab13e769779e61581c1b007e46eee91c36ea; exit=0; EXPECT=matched; output-sha256=9609d056eb0d53d51533658ec17286ccf2054b58ddc427af8e4cad6405da310f; output-bytes=28; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: source copy build executes cleanly without monorepo root config dependencies
  CHECK: node tooling/tests/source-copy-build.test.mjs && echo "SOURCE COPY BUILD ALL MET"
  EXPECT: SOURCE COPY BUILD ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=32b2418f1a3582b3bc9b4258510b544575e328adb5124abf00038bf12695ffaf; exit=0; EXPECT=matched; output-sha256=043ee2bc0d72597349be21b4e6579dc06968f1a68dac1e7fdd62eefe65b69b90; output-bytes=3534; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
