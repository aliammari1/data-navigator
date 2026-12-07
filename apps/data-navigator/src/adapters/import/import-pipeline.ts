import {
  type ImportPipelineContext,
  importBatch as importPortableBatch,
  processFilePath as processPortableFile,
} from "@dn/data-import/pipeline";
import { importIngest } from "@/adapters/import/ingest";

export {
  fileNameFromPath,
  type ImportPipelineContext,
  isSupportedImportPath,
} from "@dn/data-import/pipeline";
export function processFilePath(
  path: string,
  context: ImportPipelineContext,
): Promise<string | null> {
  return processPortableFile(path, context, importIngest);
}
export function importBatch(
  paths: string[],
  context: ImportPipelineContext,
  options: { concurrency?: number } = {},
) {
  return importPortableBatch(paths, context, importIngest, options);
}
