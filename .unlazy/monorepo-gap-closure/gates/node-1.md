# Gates: Branch 1 Foundation & Tooling Gap Closure integration

Scope: integrate children leaf-1.1, leaf-1.2, leaf-1.3 into verified tooling and dependency foundations

- [x] N1: every named direct child is reverified from its exact ledger
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --root . --cwd . --reverify --jobs 1 .unlazy/monorepo-gap-closure/gates/leaf-1.1.md .unlazy/monorepo-gap-closure/gates/leaf-1.2.md .unlazy/monorepo-gap-closure/gates/leaf-1.3.md
  EXPECT: ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=620ef3531cb01b74bc4bf0b90d0272fa967501cab17621deee6cd1193a50c5d9; exit=0; EXPECT=matched; output-sha256=ceaf902b6bd70703efe9b18f95908f7f3f4f28edaeb3de3dfb96a2a550bf1ac2; output-bytes=9059; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N2: root orchestration and CI delegation commands execute cleanly
  CHECK: pnpm run check:static && pnpm run check:workspaces && echo "TOOLING INTEGRATION OK"
  EXPECT: TOOLING INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=11acbc04a41997927e87f191c0757f1c70abdde54e1538eb8ab0212aef3bc68d; exit=0; EXPECT=matched; output-sha256=d6352a7dcc6522917deedb52483d4a37a636b2ad8bfbcc89c4bab763492a3af3; output-bytes=65662; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N3: dependency cruiser boundary checks enforce monorepo architecture across all workspaces
  CHECK: pnpm run check:deps && pnpm run check:architecture && echo "DEPENDENCY CRUISER INTEGRATION OK"
  EXPECT: DEPENDENCY CRUISER INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=c98f7e5d1f9303296a7ca4ca7275a4887949aafd3f7672020e2b7cdf3b8b8504; exit=0; EXPECT=matched; output-sha256=f94ce48449b2533700ba87505d449e149d564deedf9ea9a708b864422fedb988; output-bytes=39545; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N4: affected sibling behavior has not regressed
  CHECK: pnpm run test:packages && echo "SIBLINGS PASS"
  EXPECT: SIBLINGS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=d60436b14d3bf9d76bc262131a149c63ee66d4df94a25c86417710b65b7cb954; exit=0; EXPECT=matched; output-sha256=8876bbee993ff513362c013589e0391f40505ec6f2548d47ccfe744e48701665; output-bytes=20405; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
