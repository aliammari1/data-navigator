import type { MoudirArtifact } from "@dn/ai-assistant/client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import * as duckdbModule from "@/adapters/duckdb/duckdb";
import {
  executeMoudirQuery,
  exportQueryResultsToCsv,
  saveQueryResultToDesktop,
  translateNaturalLanguageToSql,
} from "@/adapters/viz/duckdb-chart-bridge";
import { MoudirCanvas } from "@/components/moudir-chat/moudir-canvas";
import { useDesktopStore } from "@/core/stores/desktop-store";

describe("Milestone 45: Moudir Copilot Offline Semantic Search & Telecom Dataset Cross-Querying", () => {
  beforeEach(() => {
    installMoudirChatHost();
    useDesktopStore.setState({ desktopFiles: [] });
    vi.restoreAllMocks();
  });

  describe("Natural Language to DuckDB SQL Translation", () => {
    it("translates channel revenue queries to optimized aggregate SQL", () => {
      const sql = translateNaturalLanguageToSql("Top 5 canaux par revenu", "telecom_1m");
      expect(sql).toContain('FROM "telecom_1m"');
      expect(sql).toContain("CANAL");
      expect(sql).toContain("revenu_total_tnd");
      expect(sql).toContain("taux_succes_pct");
      expect(sql).toContain("LIMIT 5");
    });

    it("translates peak failure queries to hourly breakdown SQL", () => {
      const sql = translateNaturalLanguageToSql("Heures de pointe d'échecs", "transactions");
      expect(sql).toContain("EXTRACT(HOUR FROM TRY_CAST(DATE_HEURE AS TIMESTAMP))");
      expect(sql).toContain("echecs");
      expect(sql).toContain("taux_echec_pct");
    });

    it("translates status breakdown and error queries accurately", () => {
      const statusSql = translateNaturalLanguageToSql("Taux de succès & statuts");
      expect(statusSql).toContain("STATUT");
      expect(statusSql).toContain("total_transactions");

      const errorSql = translateNaturalLanguageToSql("Top erreurs & anomalies");
      expect(errorSql).toContain("CODE_ERREUR");
      expect(errorSql).toContain("montant_impacte_tnd");

      const ussdSql = translateNaturalLanguageToSql("Conversion USSD vs Web");
      expect(ussdSql).toContain("'USSD'");
      expect(ussdSql).toContain("'WEB'");
    });

    it("passes through raw SQL queries untouched", () => {
      const raw = "SELECT count(*) FROM my_custom_table WHERE amount > 100;";
      const result = translateNaturalLanguageToSql(raw);
      expect(result).toBe(raw);
    });
  });

  describe("Query Execution Engine & CSV Exporter", () => {
    it("executes query with performance timing and row telemetry", async () => {
      const mockRows = [
        { CANAL: "USSD", volume_tx: 450000, revenu_total_tnd: 1250000.5, taux_succes_pct: 97.2 },
        { CANAL: "WEB", volume_tx: 320000, revenu_total_tnd: 980000.0, taux_succes_pct: 95.8 },
      ];

      vi.spyOn(duckdbModule, "runReadOnlyQuery").mockResolvedValue(mockRows);

      const result = await executeMoudirQuery("Top 5 canaux par revenu", "telecom_1m");

      expect(result.rowCount).toBe(2);
      expect(result.columns).toEqual(["CANAL", "volume_tx", "revenu_total_tnd", "taux_succes_pct"]);
      expect(result.rows).toEqual(mockRows);
      expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.error).toBeUndefined();
    });

    it("handles query errors gracefully without throwing", async () => {
      vi.spyOn(duckdbModule, "runReadOnlyQuery").mockRejectedValue(
        new Error("Table unknown_table does not exist"),
      );

      const result = await executeMoudirQuery("SELECT * FROM unknown_table");

      expect(result.rowCount).toBe(0);
      expect(result.error).toContain("Table unknown_table does not exist");
      expect(result.rows).toEqual([]);
    });

    it("formats query results as RFC4180 CSV and saves directly to desktop files", () => {
      const result = {
        sql: "SELECT * FROM t",
        rows: [
          { canal: "USSD", ca: 1000 },
          { canal: "Web;Portal", ca: 2000 },
        ],
        columns: ["canal", "ca"],
        rowCount: 2,
        executionTimeMs: 12.4,
      };

      const csv = exportQueryResultsToCsv(result);
      expect(csv).toContain("canal;ca");
      expect(csv).toContain("USSD;1000");
      expect(csv).toContain('"Web;Portal";2000');

      const fileId = saveQueryResultToDesktop(result, "Canaux_Revenu");
      expect(fileId).toBeDefined();

      const files = useDesktopStore.getState().desktopFiles;
      expect(files).toHaveLength(1);
      expect(files[0].name).toMatch(/^Canaux_Revenu_\d+\.csv$/);
      expect(files[0].tags).toEqual(["#Télécom", "#Requête", "#DuckDB"]);
    });
  });

  describe("MoudirCanvas Interactive SQL Execution & Table Results", () => {
    it("renders execute button, executes query and displays results table with speed badges", async () => {
      const mockRows = [
        { CANAL: "USSD", volume: 500000, revenu: 1200000 },
        { CANAL: "WEB", volume: 300000, revenu: 850000 },
      ];

      vi.spyOn(duckdbModule, "runReadOnlyQuery").mockResolvedValue(mockRows);

      const sqlArtifact: MoudirArtifact = {
        kind: "sql",
        title: "Top Canaux Télécom",
        query:
          "SELECT CANAL, COUNT(*) as volume, SUM(MONTANT) as revenu FROM transactions GROUP BY CANAL",
        dataset: "telecom_synthetic_1m",
      };

      render(<MoudirCanvas artifact={sqlArtifact} onClose={vi.fn()} />);

      const execBtn = screen.getByTestId("execute-sql-btn");
      expect(execBtn).toBeInTheDocument();
      expect(execBtn).toHaveTextContent("Exécuter dans DuckDB");

      fireEvent.click(execBtn);

      await waitFor(() => {
        expect(screen.getByTestId("sql-row-count-badge")).toHaveTextContent("2 lignes");
        expect(screen.getByTestId("sql-execution-time-badge")).toBeInTheDocument();
        expect(screen.getByTestId("sql-result-table")).toBeInTheDocument();
      });

      // Check table contents
      const table = screen.getByTestId("sql-result-table");
      expect(table).toHaveTextContent("USSD");
      expect(table).toHaveTextContent("WEB");
      expect(table).toHaveTextContent("500000");

      // Export CSV action
      const exportCsvBtn = screen.getByTestId("sql-export-csv-btn");
      expect(exportCsvBtn).toBeInTheDocument();
      fireEvent.click(exportCsvBtn);

      expect(screen.getByTestId("sql-export-saved-feedback")).toHaveTextContent(
        "Résultats exportés en CSV sur le Bureau",
      );

      const desktopFiles = useDesktopStore.getState().desktopFiles;
      expect(desktopFiles).toHaveLength(1);
      expect(desktopFiles[0].kind).toBe("csv");
    });
  });
});
