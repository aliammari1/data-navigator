import { useMoudirChatStore } from "@dn/ai-assistant/client";
import {
  exportMoudirToOffice,
  generateExecutiveHtmlBrief,
  parseMarkdownTable,
} from "@dn/ai-assistant/export";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installMoudirChatHost } from "@/adapters/chat/install-chat-host";
import { useDesktopStore } from "@/core/stores/desktop-store";

installMoudirChatHost();

describe("Moudir Copilot Executive PDF & HTML Summary One-Click Exporter", () => {
  beforeEach(() => {
    useDesktopStore.setState({
      windows: [],
      desktopFiles: [],
      recycleBin: [],
      zCounter: 0,
    });
    vi.clearAllMocks();
  });

  describe("generateExecutiveHtmlBrief", () => {
    it("generates a clean, standalone, responsive HTML executive memo", () => {
      const table = parseMarkdownTable(`
| Canal | Taux Succès | Volume |
| --- | --- | --- |
| Convergent | 98.4% | 12000 |
| Solde | 97.9% | 8500 |
`);

      const html = generateExecutiveHtmlBrief({
        title: "Synthèse Mensuelle Télécom",
        timestamp: "2026-10-18",
        paragraphs: [
          "Le trafic transactionnel a atteint un volume record avec un taux de succès stable.",
          "Les incidents de latence ont été réduits de 40% suite aux ajustements OCS.",
        ],
        bullets: [
          "Poursuivre la surveillance du canal Convergent",
          "Finaliser la réconciliation des recharges en instance",
        ],
        table,
      });

      expect(html).toContain("<!DOCTYPE html>");
      expect(html).toContain("Synthèse Mensuelle Télécom");
      expect(html).toContain("Le trafic transactionnel a atteint un volume record");
      expect(html).toContain("Poursuivre la surveillance du canal Convergent");
      expect(html).toContain("Convergent");
      expect(html).toContain("98.4%");
      expect(html).toContain("@media print");
    });
  });

  describe("exportMoudirToOffice with PDF format", () => {
    it("generates an executive PDF document with autotable, adds to desktop, and opens the canvas", async () => {
      const content = `
# Note de Synthèse Télécom Q3
Le réseau a démontré une excellente résilience avec plus de 98.5% de transactions approuvées.

| Région | Volume | Taux Échec |
| --- | --- | --- |
| Tunis | 450000 | 2.1% |
| Sfax | 280000 | 3.4% |
| Sousse | 190000 | 1.8% |

- Maintenir le dispositif d'astreinte lors des pics du soir
- Vérifier les files Kafka du switch de paiement
`;

      const res = await exportMoudirToOffice({
        text: content,
        format: "pdf",
        customTitle: "Synthese_Q3_Direction",
      });

      expect(res.fileId).toBeDefined();
      expect(res.name).toContain("Synthese_Q3_Direction");
      expect(res.name.endsWith(".pdf")).toBe(true);

      const files = useDesktopStore.getState().desktopFiles;
      const createdFile = files.find((f) => f.id === res.fileId);
      expect(createdFile).toBeDefined();
      expect(createdFile?.kind).toBe("pdf");
      expect(createdFile?.size).toBeGreaterThan(0);
      expect(createdFile?.dataUrl.startsWith("data:application/pdf;base64,")).toBe(true);

      expect(useMoudirChatStore.getState().canvasArtifact).toMatchObject({
        kind: "document",
        fileId: res.fileId,
      });
    });
  });

  describe("exportMoudirToOffice with HTML format", () => {
    it("generates an interactive HTML executive brief report", async () => {
      const content = `
# Analyse des Anomalies et Alertes
Plusieurs pics d'échecs DCT ont été identifiés entre 20h et 22h.

- Renforcer la capacité du pool de serveurs OCS
- Contacter le partenaire monétique pour réviser le timeout
`;

      const res = await exportMoudirToOffice({
        text: content,
        format: "html",
        customTitle: "Brief_Anomalies_NOC",
      });

      expect(res.fileId).toBeDefined();
      expect(res.name).toContain("Brief_Anomalies_NOC");
      expect(res.name.endsWith(".html")).toBe(true);

      const files = useDesktopStore.getState().desktopFiles;
      const createdFile = files.find((f) => f.id === res.fileId);
      expect(createdFile).toBeDefined();
      expect(createdFile?.kind).toBe("report");
      expect(createdFile?.size).toBeGreaterThan(0);
      expect(createdFile?.dataUrl.startsWith("data:text/html;base64,")).toBe(true);
    });
  });
});
