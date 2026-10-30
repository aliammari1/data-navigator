# Gates: Branch 2 Portable Tarball Packaging & Detached Proofs integration

Scope: integrate children leaf-2.1, leaf-2.2, leaf-2.3 into verified portable distribution pipeline

- [x] N1: every named direct child is reverified from its exact ledger
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --root . --cwd . --reverify --jobs 1 .unlazy/monorepo-gap-closure/gates/leaf-2.1.md .unlazy/monorepo-gap-closure/gates/leaf-2.2.md .unlazy/monorepo-gap-closure/gates/leaf-2.3.md
  EXPECT: ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=41e75d42e71adaa12e7cb87d190a4f6a750e3588bb843c2ee45470909c176904; exit=0; EXPECT=matched; output-sha256=01b3f56277051f5d20f4b7c31c43df97a14b9f77d47623f43cfaa7fdeef28b24; output-bytes=6967; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N2: pnpm pack creates valid standalone tarballs checked by publint and attw
  CHECK: node tooling/tests/pack-validation.test.mjs && echo "PACK INTEGRATION OK"
  EXPECT: PACK INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1824d2a58414cd3652892150929a2bbbb5798ff400c01c3456f334ca030e4a64; exit=0; EXPECT=matched; output-sha256=d01327c8a93bb5eae8755bb59496b6530b88184ddaddd421624dd47c8cf27fab; output-bytes=1425; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N3: detached external consumer executes package dist and plugin entries with zero repository dependencies
  CHECK: node tooling/tests/external-portability.test.mjs && echo "PORTABILITY INTEGRATION OK"
  EXPECT: PORTABILITY INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=47cd8eb9888fd4fd901c974657396904cd9c55535e803328de557a05c8fafb49; exit=0; EXPECT=matched; output-sha256=f8a58cebd7077a89ae91a2a457fdfd5e0239048d4cc70a1e4b1d47eb080121ea; output-bytes=1565; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N4: affected sibling behavior has not regressed
  CHECK: pnpm run test:packages && echo "SIBLINGS PASS"
  EXPECT: SIBLINGS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=d60436b14d3bf9d76bc262131a149c63ee66d4df94a25c86417710b65b7cb954; exit=0; EXPECT=matched; output-sha256=efdbe01221287e4cbffff472fe644f17043637f72e716ccc01465a077b3ee75f; output-bytes=19557; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
