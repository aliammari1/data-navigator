# Gates: Refine and Redesign Revenue Tab into Unified Telecom Hub

OWNS: apps/data-navigator/src/features/telecom/**, apps/data-navigator/tests/features/telecom/**, docs/ideas/**, GATES.md

Scope: Redesign and relayout the Revenu tab into a cohesive, 3-mode Unified Financial and Monetization Hub matching the platform design system, integrating Sabba revenue classification, global Revenue Groups, a visual waterfall cascade, and an interactive audit ledger.

- [x] G1: Revenue channel classification conformance matches the rapport journalier channel criteria
  CHECK: pnpm --filter @dn/data-navigator vitest run tests/features/telecom/lib/telecom-revenue-conformance.test.ts
  EXPECT: 1 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=fc6bcf8821e487843f46aee6cf06cc6446d7331c19dbf6b8d1456e7ae5b64ebb; exit=0; EXPECT=matched; output-sha256=3a1f0d22887f856d69ed7af97928abc5c46da2bea6cae2ede597a8b9abefe80d; output-bytes=725; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=5e772b167cc8/59 entries

- [x] G2: RevenueTab renders unified scorecard, 3-mode switcher (Synthèse, Cascade, Grand Livre), revenue groups, and master-detail audit inspector
  CHECK: pnpm --filter @dn/data-navigator vitest run tests/features/telecom/revenue-tab.test.tsx
  EXPECT: 1 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=20fa48c83420becfd80b7d1263c644723441310faf6763465327e563541f8c3e; exit=0; EXPECT=matched; output-sha256=9980f8e63e72f2fb779ad9d8fca81679356e91985013ad6c2b4ac6e77986a2d7; output-bytes=713; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=5e772b167cc8/59 entries

- [x] G3: Complete telecom test suite for revenue (navigation, config, tab, conformance) passes
  CHECK: pnpm --filter @dn/data-navigator vitest run tests/features/telecom/revenue-navigation.test.ts tests/features/telecom/revenue-config.test.tsx tests/features/telecom/revenue-tab.test.tsx
  EXPECT: 3 passed
  EVIDENCE: automatic-evidence=v1; definition-sha256=d3a42ed42d34f6c0d55058e21b9e86a7375ad466bc0b3c18d23a3df457c01412; exit=0; EXPECT=matched; output-sha256=7cf93a5c291d6590d76fc5336ae56ed5d280d471722bdd06170e2bc9bf6ccb70; output-bytes=954; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=5e772b167cc8/59 entries

- [x] G4: Idea reference document is saved in docs/ideas/unified-telecom-revenue-hub.md
  CHECK: test -f docs/ideas/unified-telecom-revenue-hub.md && echo "IDEA_DOC_EXISTS"
  EXPECT: IDEA_DOC_EXISTS
  EVIDENCE: automatic-evidence=v1; definition-sha256=d64cdc18c4122b7eec63212f6236427f421747d97a66e5f21d5200eb857c7a1d; exit=0; EXPECT=matched; output-sha256=04be2850445080d7691d6f2b97a0b60f2de78b91ea25e11789f9121e27f56b63; output-bytes=16; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=5e772b167cc8/59 entries

- [x] G5: Entire workspace passes static typecheck and linting
  CHECK: pnpm run check:static
  EXPECT: 33 successful, 33 total
  EVIDENCE: automatic-evidence=v1; definition-sha256=b51387dafbd2fc540bf5718ea5916fac332d778c09ca4beeb1f66d3ce3690e9a; exit=0; EXPECT=matched; output-sha256=912f336d6c224a78bcadf414745a8c98a5f1ac25b81639a2fb7f9e685f8cffd3; output-bytes=66855; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=5e772b167cc8/59 entries
