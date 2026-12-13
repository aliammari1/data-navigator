import { describe, expect, it } from "vitest";
import { buildMoudirDatasetRequest, buildMoudirDatasetsRequest } from "../src/model/index.js";
import type { CatalogDataset } from "../src/types.js";

const dataset = {
  id: "ds-1",
  name: "Sales",
  format: "parquet",
  rowCount: 10,
  sizeBytes: 2048,
  columns: [{}, {}],
} as CatalogDataset;

describe("moudir request builders", () => {
  it("attaches a typed file only when a dataset id is given", () => {
    expect(buildMoudirDatasetRequest("Sales", "ds-1", dataset)).toEqual({
      question:
        "Analyse le jeu de données « Sales » : résume sa structure, sa qualité et les points notables.",
      datasetId: "ds-1",
      file: {
        id: "ds-1",
        name: "Sales.parquet",
        format: "parquet",
        metadata: { rowCount: 10, sizeBytes: 2048, columns: 2 },
      },
    });
    expect(buildMoudirDatasetRequest("le dossier", undefined, undefined).file).toBeUndefined();
  });

  it("returns null for none, a single request for one, comparative for many", () => {
    const lookup = (id: string) => (id === "ds-1" ? dataset : undefined);
    expect(buildMoudirDatasetsRequest([], lookup)).toBeNull();
    expect(buildMoudirDatasetsRequest([{ id: "ds-1", name: "Sales" }], lookup)?.file?.id).toBe(
      "ds-1",
    );
    const many = buildMoudirDatasetsRequest(
      [
        { id: "ds-1", name: "Sales" },
        { id: "ds-2", name: "Other" },
      ],
      lookup,
    );
    expect(many?.files?.map((file) => file.name)).toEqual(["Sales.parquet", "Other.csv"]);
    expect(many?.question).toContain("« Sales », « Other »");
  });
});
