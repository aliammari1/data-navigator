# Gates: Leaf 2.3 Detached Source-Copy Build & Typecheck

OWNS: tooling/tests/source-copy-build.test.mjs

- [x] G1: Transitive source-copy closure builds and typechecks completely in a detached directory with no parent traversal
  CHECK: node tooling/tests/source-copy-build.test.mjs && echo "SOURCE COPY BUILD OK"
  EXPECT: SOURCE COPY BUILD OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=37573108e340a06b969217844c3dc944b160f64b274ac7a2b15f65931694bdff; exit=0; EXPECT=matched; output-sha256=945d748655ee468a2687bb91fdfe360f3ea19f3481b75117b0d4b38cb3f63496; output-bytes=1662; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries

- [x] G2: Copied packages retain valid TypeScript declarations and internal resolution
  CHECK: node tooling/tests/source-copy-build.test.mjs --types && echo "SOURCE COPY TYPES OK"
  EXPECT: SOURCE COPY TYPES OK
  EVIDENCE: automatic-evidence=v1; definition-sha256=f7bd58c5c77c108360361676fd2d29ae0e4e69481f3baaf5440c3a433942ce12; exit=0; EXPECT=matched; output-sha256=8f06794a404c244907f4b6f68f13d3d25422773cd09612ba294da2cb93a734a1; output-bytes=1645; shell=/bin/sh; cwd=/home/thethirdone/Work/Web/data-navigator-collab-snapshot; path=34df5fd15d9f/57 entries
