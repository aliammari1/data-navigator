# Branch 2 Gates: Tarball Packaging & Portability Verification

Scope: feature-plugin-migration

- [x] N1: every named direct child is reverified from its exact ledger
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --root . --cwd . --reverify --jobs 1 .unlazy/feature-plugin-migration/gates/leaf-2.1.md .unlazy/feature-plugin-migration/gates/leaf-2.2.md .unlazy/feature-plugin-migration/gates/leaf-2.3.md
  EXPECT: ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=70b8abc8129e643025cf61cfbc20954dc7c4cce48a0bd978b66d61f6097bd6e5; exit=0; EXPECT=matched; output-sha256=18a52fb7d2f90d656634edc148919abeee1f731153f36f480f30ddffe937dc15; output-bytes=6819; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N2: pnpm pack creates valid standalone tarballs checked by publint and attw across all packages
  CHECK: node tooling/tests/pack-validation.test.mjs && echo "PACK INTEGRATION OK"
  EXPECT: PACK INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1824d2a58414cd3652892150929a2bbbb5798ff400c01c3456f334ca030e4a64; exit=0; EXPECT=matched; output-sha256=1c076f79cac95dc5761b6d7cb2bae208afc9e219fbf0be3c542f3ff933444fe3; output-bytes=3841; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N3: detached external consumer executes multi-feature packages with zero repository dependencies
  CHECK: node tooling/tests/external-portability.test.mjs && echo "PORTABILITY INTEGRATION OK"
  EXPECT: PORTABILITY INTEGRATION OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=47cd8eb9888fd4fd901c974657396904cd9c55535e803328de557a05c8fafb49; exit=0; EXPECT=matched; output-sha256=d027304570bb34cb86417361571edff6460d03b2fe2283c93d13cde65a7c46e7; output-bytes=2403; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N4: affected sibling behavior has not regressed
  CHECK: pnpm run test:packages && echo "SIBLINGS PASS"
  EXPECT: SIBLINGS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=d60436b14d3bf9d76bc262131a149c63ee66d4df94a25c86417710b65b7cb954; exit=0; EXPECT=matched; output-sha256=1cef90ff90a19bce911e6e6d40b6dca084be9eea10254340576e3a852c739d19; output-bytes=19502; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
