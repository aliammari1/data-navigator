# Gates: Leaf 2.2 Detached External Consumer Execution

OWNS: tooling/tests/external-portability.test.mjs, apps/collaboration/**

- [x] G1: External consumer installs and runs packed tarballs in pure isolation with zero workspace symlinks
  CHECK: node tooling/tests/external-portability.test.mjs && echo "EXTERNAL TARBALL CONSUMER OK"
  EXPECT: EXTERNAL TARBALL CONSUMER OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=b9774262651b6929fdf3af9424e258783e1b9365e6f72870180557ab9d49417a; exit=0; EXPECT=matched; output-sha256=a392bb9b1d5f7a8edcf3a401220ddb9f419bbd7707f3196dd34f4558f78ed49a; output-bytes=1567; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Collaboration plugin descriptor imports and functions in external consumer with zero host dependencies
  CHECK: node tooling/tests/external-portability.test.mjs --plugin && echo "EXTERNAL PLUGIN CONSUMER OK"
  EXPECT: EXTERNAL PLUGIN CONSUMER OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=e5d7df99c5a3ea20eb7ce5cf1beda4e1367d2090f7d724537da627d59bc24747; exit=0; EXPECT=matched; output-sha256=862be06902367d11b4cf0ba42f1401a8fc809b5f8017836425a4f2b92905eb44; output-bytes=369; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
