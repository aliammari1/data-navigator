/**
 * Slice 5B compatibility invariants for `@dn/data-catalog` and the host
 * adapters that bind it.
 *
 * Verifies the frozen `data-navigator-folders` / `data-navigator-datasets` keys,
 * and pure helper parity for the moved naming/date/format logic.
 */

import * as catalogModel from "@dn/data-catalog/model";
import { STORAGE_KEYS } from "@dn/storage";
import { describe, expect, it } from "vitest";
import { useFoldersStore } from "@/core/stores/folders-store";

describe("data-catalog migration compatibility", () => {
  describe("frozen persistence keys", () => {
    it("keeps the folders and datasets storage keys unchanged", () => {
      expect({ folders: STORAGE_KEYS.folders, datasets: STORAGE_KEYS.datasets }).toEqual({
        folders: "data-navigator-folders",
        datasets: "data-navigator-datasets",
      });
      expect(useFoldersStore.persist.getOptions().name).toBe("data-navigator-folders");
    });
  });

  describe("pure helper parity", () => {
    it("generates Windows-style unique folder names", () => {
      expect([
        catalogModel.getUniqueFolderName("Reports", []),
        catalogModel.getUniqueFolderName("Reports", ["reports"]),
        catalogModel.getUniqueFolderName("Reports - copy", ["Reports", "Reports - copy"]),
      ]).toEqual(["Reports", "Reports - copy", "Reports - copy 2"]);
    });

    it("extracts temporal info and proposes a folder path", () => {
      const [plan] = catalogModel.analyzeTemporalDatasets(
        [{ id: "d1", name: "sales_2024-03-15.csv" }],
        "year-month",
      );
      expect({ year: plan.year, month: plan.month, proposedPath: plan.proposedPath }).toEqual({
        year: 2024,
        month: 3,
        proposedPath: ["2024", "03 - Mars"],
      });
    });

    it("builds the node list with a synthetic root, folders and datasets", () => {
      const nodes = catalogModel.buildFolderNodes({
        datasets: [
          {
            id: "d1",
            name: "a.csv",
            format: "csv",
            sizeBytes: 10,
            rowCount: 1,
            colCount: 1,
            createdAt: "2024-01-01T00:00:00.000Z",
            updatedAt: "2024-01-01T00:00:00.000Z",
            tags: [],
            qualityScore: 90,
          },
        ],
        folders: [
          {
            id: "f1",
            name: "F",
            parentId: null,
            starred: false,
            createdAt: "2024-01-01T00:00:00.000Z",
          },
        ],
        datasetFolderMap: { d1: "f1" },
        starredDatasets: [],
        catalogExports: [],
      });
      expect(nodes.map((n) => [n.id, n.parentId])).toEqual([
        ["root", null],
        ["f1", "root"],
        ["d1", "f1"],
      ]);
    });
  });
});
