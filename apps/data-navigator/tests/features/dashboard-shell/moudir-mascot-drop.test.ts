import { getNativeFilePath, handleMascotDroppedFiles, isSupportedMascotFile } from "@dn/desktop/ui";
import { describe, expect, test, vi } from "vitest";
import { isSupportedImportPath } from "@/adapters/import/import-pipeline";

describe("moudir-mascot-drop", () => {
  describe("isSupportedMascotFile", () => {
    test("accepts supported tabular file extensions and rejects unsupported formats", () => {
      const csvFile = new File(["a,b\n1,2"], "revenus.csv", { type: "text/csv" });
      const parquetFile = new File(["parquet"], "factures.PARQUET");
      const pngFile = new File(["png"], "capture.png", { type: "image/png" });

      expect(isSupportedMascotFile(csvFile, isSupportedImportPath)).toBe(true);
      expect(isSupportedMascotFile(parquetFile, isSupportedImportPath)).toBe(true);
      expect(isSupportedMascotFile(pngFile, isSupportedImportPath)).toBe(false);
    });
  });

  describe("getNativeFilePath", () => {
    test("returns the native path when present and non-empty, otherwise null", () => {
      const browserFile = new File(["a,b"], "sample.csv");
      const nativeFile = Object.assign(new File(["a,b"], "sample.csv"), {
        path: "/tmp/sample.csv",
      });
      const blankPathFile = Object.assign(new File(["a,b"], "sample.csv"), {
        path: "   ",
      });

      expect(getNativeFilePath(browserFile)).toBeNull();
      expect(getNativeFilePath(nativeFile)).toBe("/tmp/sample.csv");
      expect(getNativeFilePath(blankPathFile)).toBeNull();
    });
  });

  describe("handleMascotDroppedFiles", () => {
    test("navigates to upload for a supported CSV when canUpload is true", () => {
      const onNavigateUpload = vi.fn();
      const onAskAboutFile = vi.fn();
      const csvFile = new File(["id,montant\n1,42"], "ventes.csv", { type: "text/csv" });

      const result = handleMascotDroppedFiles([csvFile], {
        isSupportedImportPath,
        canUpload: true,
        canAsk: true,
        onNavigateUpload,
        onAskAboutFile,
      });

      expect(result).toEqual({
        ok: true,
        fileName: "ventes.csv",
        message: "Prêt à importer ventes.csv",
        action: "upload",
      });
      expect(onNavigateUpload).toHaveBeenCalledTimes(1);
      expect(onAskAboutFile).not.toHaveBeenCalled();
    });

    test("rejects an unsupported PNG file", () => {
      const onNavigateUpload = vi.fn();
      const onAskAboutFile = vi.fn();
      const pngFile = new File(["binary"], "logo.png", { type: "image/png" });

      const result = handleMascotDroppedFiles([pngFile], {
        isSupportedImportPath,
        canUpload: true,
        canAsk: true,
        onNavigateUpload,
        onAskAboutFile,
      });

      expect(result).toEqual({
        ok: false,
        fileName: "logo.png",
        message: "Format non pris en charge (CSV, Parquet, Excel, JSON).",
        action: "unsupported",
      });
      expect(onNavigateUpload).not.toHaveBeenCalled();
      expect(onAskAboutFile).not.toHaveBeenCalled();
    });

    test("falls back to asking Moudir when canUpload is false and canAsk is true", () => {
      const onNavigateUpload = vi.fn();
      const onAskAboutFile = vi.fn();
      const csvFile = new File(["id,montant\n1,42"], "clients.csv", { type: "text/csv" });

      const result = handleMascotDroppedFiles([csvFile], {
        isSupportedImportPath,
        canUpload: false,
        canAsk: true,
        onNavigateUpload,
        onAskAboutFile,
      });

      expect(result).toEqual({
        ok: true,
        fileName: "clients.csv",
        message: "Analyse de clients.csv",
        action: "analyze",
      });
      expect(onNavigateUpload).not.toHaveBeenCalled();
      expect(onAskAboutFile).toHaveBeenCalledTimes(1);
      expect(onAskAboutFile.mock.calls[0]?.[0]).toContain("clients.csv");
    });

    test("denies import for a guest without upload or ask permissions", () => {
      const onNavigateUpload = vi.fn();
      const onAskAboutFile = vi.fn();
      const csvFile = new File(["id,montant\n1,42"], "clients.csv", { type: "text/csv" });

      const result = handleMascotDroppedFiles([csvFile], {
        isSupportedImportPath,
        canUpload: false,
        canAsk: false,
        onNavigateUpload,
        onAskAboutFile,
      });

      expect(result).toEqual({
        ok: false,
        fileName: "clients.csv",
        message: "Import non autorisé pour ce profil.",
        action: "unsupported",
      });
      expect(onNavigateUpload).not.toHaveBeenCalled();
      expect(onAskAboutFile).not.toHaveBeenCalled();
    });
  });
});
