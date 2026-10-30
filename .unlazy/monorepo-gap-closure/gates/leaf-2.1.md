# Gates: Leaf 2.1 Pnpm Tarball Packing & Lint/Type Validation

OWNS: tooling/tests/pack-validation.test.mjs, packages/*/package.json

- [x] G1: pnpm pack creates valid package tarballs without unresolved workspace or catalog specifiers
  CHECK: node tooling/tests/pack-validation.test.mjs && echo "TARBALL PACK OK"
  EXPECT: TARBALL PACK OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=ca8b8e9db9bee6af7c44b332c3ede4c005e2e333bed8b901d2cfa8f2e61cc8a9; exit=0; EXPECT=matched; output-sha256=944e223c01e1717c476f895c55892b4140ec43fefa370721a5b06d6c07a88581; output-bytes=1422; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: publint and attw report zero fatal export or type definition errors on packaged tarballs
  CHECK: node tooling/tests/pack-validation.test.mjs --lint && echo "PUBLINT AND ATTW OK"
  EXPECT: PUBLINT AND ATTW OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=d5dae93973ac24a437f9c3923df01e3c5803ee6fafc0c7875687c85cf7b33013; exit=0; EXPECT=matched; output-sha256=d9bf3f508e754b630f9046ec8445d7bcfed708767664b08ea688b274000b88e0; output-bytes=1764; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
