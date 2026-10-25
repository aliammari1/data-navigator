# Branch 1 Gates: Capability Packages & Plugin Descriptors

Scope: feature-plugin-migration

- [x] N1: every named direct child is reverified from its exact ledger
  CHECK: node /home/thethirdone/.gemini/antigravity-cli/skills/unlazy/scripts/gate-check.mjs --root . --cwd . --reverify --jobs 1 .unlazy/feature-plugin-migration/gates/leaf-1.1.md .unlazy/feature-plugin-migration/gates/leaf-1.2.md .unlazy/feature-plugin-migration/gates/leaf-1.3.md
  EXPECT: ALL MET
  EVIDENCE: automatic-evidence=v1; definition-sha256=f593bd5303271a3906e118f6b4c962102fbfa07af197be34f6a9289b544ba32e; exit=0; EXPECT=matched; output-sha256=72ca9a24bb0eeebefc32a2f8a65f83b9f53cf60ed07f5fbb0c1e4d64d52dd3f7; output-bytes=6869; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N2: all capability packages build both ESM and CJS bundles with declarations
  CHECK: pnpm --filter @dn/settings --filter @dn/data-catalog --filter @dn/data-import --filter @dn/analytics --filter @dn/documents build && echo "PACKAGES BUILD OK"
  EXPECT: PACKAGES BUILD OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=1ded764039d83b1a7210cd54fca8b1ec713f0a413cb1c45ce23cfb27f16d1dde; exit=0; EXPECT=matched; output-sha256=7cd5d012a8afd089bcc43ea6db06f353dd0fe74990d43a12425ed18fad33e03b; output-bytes=10512; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N3: plugin descriptor unit tests pass across all capability packages
  CHECK: pnpm --filter @dn/settings --filter @dn/data-catalog --filter @dn/data-import --filter @dn/analytics --filter @dn/documents test && echo "PLUGIN DESCRIPTORS TEST OK"
  EXPECT: PLUGIN DESCRIPTORS TEST OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=a99e98547874c5dbba8833e7e28c56dc81b2b8dd64e7ba39c4571194aa4b0300; exit=0; EXPECT=matched; output-sha256=fdec57967992518b8d3f169be2cc659a47fd19a4c260104066762e30c8b09e3d; output-bytes=3435; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] N4: affected sibling behavior has not regressed
  CHECK: pnpm --filter @dn/collaboration --filter @dn/plugin-sdk test && echo "SIBLINGS PASS"
  EXPECT: SIBLINGS PASS
  EVIDENCE: automatic-evidence=v1; definition-sha256=736a6c2eb69cc689bb01d0dafe1135d368911ee881a95fa756cdd35be3153ddb; exit=0; EXPECT=matched; output-sha256=32910fcfef9aa62b8e09bbabb32018d194eb97580d011c3358ef4c574e2ec2b7; output-bytes=832; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
