# Gates: External Consumer Portability Proof

OWNS: tooling/tests/**, apps/collaboration/**

Scope: Provide standalone reference consumer tests and external portability tests verifying package tarballs and source copies without monorepo leaks.

- [x] G1: standalone collaboration app demonstrates independent execution with zero desktop imports
  CHECK: pnpm --filter @dn/app-collaboration-demo test && echo "STANDALONE PROOF APP OK"
  EXPECT: STANDALONE PROOF APP OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a7aaf5935e70682e6ee6e2484f2d012d6d8af4a9f4fe4c224ccc6e9ce8f0fe4a; exit=0; EXPECT=matched; output-sha256=45359193528597555ddfa872684c14ee9324a5548ad790e9bf94ef9518fc255e; output-bytes=466; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: external consumer portability fixture verifies package isolation and absence of workspace protocol leaks
  CHECK: node --test tooling/tests/external-portability.test.mjs && echo "EXTERNAL PORTABILITY FIXTURE OK"
  EXPECT: EXTERNAL PORTABILITY FIXTURE OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=8e4be48b3e2759b2e91697084d6869dc072f3b41697348819769271366e52e06; exit=0; EXPECT=matched; output-sha256=3b470fff5e9ee48307c49437022817bacf89e34d765899fd77e8b8c0a66205d8; output-bytes=1455; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
