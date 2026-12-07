import { useMoudirChatStore } from "@dn/ai-assistant/client";
import {
  exportMoudirToOffice,
  parseBulletsAndHeadings,
  parseMarkdownTable,
} from "@dn/ai-assistant/export";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { useDesktopStore } from "@/core/stores/desktop-store";

installMoudirChatHost();

describe("Moudir Local Copilot Office Exporter", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [],
      recycleBin: [],
      zCounter: 0,
    });
    vi.clearAllMocks();
  });

  describe("Markdown Parsing Utilities", () => {
    it("correctly parses markdown table headers and rows", () => {
      const sampleText = `
Voici le récapitulatif des canaux :

| Canal | Volume | CA (TND) | Taux Succès |
| --- | --- | --- | --- |
| Convergent | 12000 | 45000.5 | 98.4% |
| Solde | 8500 | 22400.0 | 97.8% |
| Factures | 4100 | 18900.2 | 99.2% |

Fin du rapport.
`;
      const result = parseMarkdownTable(sampleText);
      expect(result).not.toBeNull();
      expect(result?.headers).toEqual(["Canal", "Volume", "CA (TND)", "Taux Succès"]);
      expect(result?.rows).toHaveLength(3);
      expect(result?.rows[0]).toEqual(["Convergent", "12000", "45000.5", "98.4%"]);
    });

    it("returns null when no markdown table exists", () => {
      const plainText = "Rapport sans tableau. Simple paragraphe avec puces.";
      expect(parseMarkdownTable(plainText)).toBeNull();
    });

    it("extracts headings, bullets, and paragraphs", () => {
      const markdown = `
# Analyse Performance Réseau 2026

Le trafic a enregistré une forte hausse lors du weekend.

- Vérifier la saturation du canal Convergent
- Ajuster les capacités sur l'heure de pointe
• Monitoring continu des erreurs 504
`;
      const parsed = parseBulletsAndHeadings(markdown);
      expect(parsed.title).toBe("Analyse Performance Réseau 2026");
      expect(parsed.bullets).toHaveLength(3);
      expect(parsed.bullets[0]).toContain("saturation du canal Convergent");
      expect(parsed.paragraphs).toHaveLength(1);
    });
  });

  describe("exportMoudirToOffice workflow", () => {
    it("generates an Excel spreadsheet, adds to desktop files, and opens the canvas", async () => {
      const content = `
| Indicateur | Valeur | Cible |
| --- | --- | --- |
| Taux Succès | 98.7% | > 97% |
| Latence | 420 ms | < 500 ms |
`;
      const res = await exportMoudirToOffice({
        text: content,
        format: "xlsx",
        customTitle: "KPI_Telecom_Moudir",
      });

      expect(res.fileId).toBeDefined();
      expect(res.name).toContain("KPI_Telecom_Moudir");
      expect(res.name.endsWith(".xlsx")).toBe(true);

      const files = useDesktopStore.getState().desktopFiles;
      expect(files.some((f) => f.id === res.fileId)).toBe(true);
      const created = files.find((f) => f.id === res.fileId);
      expect(created?.kind).toBe("xlsx");
      expect(created?.size).toBeGreaterThan(0);

      expect(useMoudirChatStore.getState().canvasArtifact).toMatchObject({
        kind: "document",
        fileId: res.fileId,
      });
    });

    it("generates a PowerPoint presentation deck from bullet points", async () => {
      const content = `
# Synthèse Stratégique Avril 2026
- Trafic global en hausse de +14%
- Stabilisation du taux de succès au-dessus de 98.5%
- Aucun incident critique recensé sur les passerelles de paiement
`;
      const res = await exportMoudirToOffice({
        text: content,
        format: "pptx",
      });

      expect(res.fileId).toBeDefined();
      expect(res.name.endsWith(".pptx")).toBe(true);

      const files = useDesktopStore.getState().desktopFiles;
      const created = files.find((f) => f.id === res.fileId);
      expect(created?.kind).toBe("pptx");
      expect(created?.size).toBeGreaterThan(0);
    });

    it("generates an Executive Word document report", async () => {
      const content = `
# Rapport Exécutif Direction

Analyse des performances hebdomadaires consolidées par Moudir Copilot.

- Recommandation 1 : Poursuivre le déploiement
- Recommandation 2 : Renforcer les alertes
`;
      const res = await exportMoudirToOffice({
        text: content,
        format: "docx",
      });

      expect(res.fileId).toBeDefined();
      expect(res.name.endsWith(".docx")).toBe(true);

      const files = useDesktopStore.getState().desktopFiles;
      const created = files.find((f) => f.id === res.fileId);
      expect(created?.kind).toBe("docx");
      expect(created?.size).toBeGreaterThan(0);
    });
  });
});
