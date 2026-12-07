/**
 * Slice 5E contraction tests: document consumers import `@dn/documents` directly or the host-bound
 * screens from `@/adapters/documents`; the adapter binds each screen once.
 */

import * as pkgUi from "@dn/documents/ui";
import { describe, expect, it } from "vitest";
import * as adapter from "@/adapters/documents";

describe("documents slice contraction", () => {
  it("exposes host-bound screens that differ from the unbound package components", () => {
    expect(
      [
        adapter.OfficeFileEditor,
        adapter.OfficeReadingView,
        adapter.PlainFileViewer,
        adapter.PowerPointEditingWorkspace,
        adapter.WordEditingWorkspace,
      ].map((screen, index) => [
        screen !== undefined,
        screen !==
          [
            pkgUi.OfficeFileEditor,
            pkgUi.OfficeReadingView,
            pkgUi.PlainFileViewer,
            pkgUi.PowerPointEditingWorkspace,
            pkgUi.WordEditingWorkspace,
          ][index],
      ]),
    ).toEqual(Array.from({ length: 5 }, () => [true, true]));
  });
});
