import type { CatalogDataset } from "../types.js";

/** Dataset attachment handed to the host assistant bridge. */
export interface CatalogMoudirFile {
  id: string;
  name: string;
  format: string;
  metadata?: { rowCount: number; sizeBytes: number; columns?: number };
}

/** Assistant hand-off prompt plus dataset attachments for a catalog action. */
export interface CatalogMoudirRequest {
  question: string;
  datasetId?: string;
  file?: CatalogMoudirFile;
  files?: CatalogMoudirFile[];
}

function toMoudirFile(
  datasetName: string,
  datasetId: string,
  dataset: CatalogDataset | undefined,
): CatalogMoudirFile {
  const format = dataset?.format || "dataset";
  return {
    id: datasetId,
    name: datasetName.includes(".")
      ? datasetName
      : `${datasetName}.${format === "dataset" ? "csv" : format}`,
    format,
    metadata: dataset
      ? {
          rowCount: dataset.rowCount,
          sizeBytes: dataset.sizeBytes,
          columns: dataset.columns?.length,
        }
      : undefined,
  };
}

/** Builds the assistant question + attachment for a single dataset (or folder when no id). */
export function buildMoudirDatasetRequest(
  datasetName: string,
  datasetId: string | undefined,
  dataset: CatalogDataset | undefined,
): CatalogMoudirRequest {
  return {
    question: `Analyse le jeu de données « ${datasetName} » : résume sa structure, sa qualité et les points notables.`,
    datasetId,
    file: datasetId ? toMoudirFile(datasetName, datasetId, dataset) : undefined,
  };
}

/** Builds the comparative assistant request; returns null for an empty selection. */
export function buildMoudirDatasetsRequest(
  datasets: Array<{ id: string; name: string }>,
  lookup: (id: string) => CatalogDataset | undefined,
): CatalogMoudirRequest | null {
  if (datasets.length === 0) return null;
  if (datasets.length === 1) {
    const [only] = datasets;
    return buildMoudirDatasetRequest(only.name, only.id, lookup(only.id));
  }
  const names = datasets.map((d) => `« ${d.name} »`).join(", ");
  return {
    question: `Analyse comparativement les jeux de données sélectionnés (${names}) : compare leurs structures, volumétries et métriques clés.`,
    datasetId: datasets[0].id,
    files: datasets.map((d) => toMoudirFile(d.name, d.id, lookup(d.id))),
  };
}
