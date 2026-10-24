import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusBadge } from "@/features/telecom/components/status-badge";
import {
  StatusDictionaryButton,
  StatusDictionaryModal,
} from "@/features/telecom/components/status-dictionary-modal";
import {
  lookupStatusCode,
  searchStatusDictionary,
  TELECOM_STATUS_DICTIONARY,
} from "@/features/telecom/lib/telecom-status-dictionary";

describe("Telecom Status & Error Code Dictionary Knowledge Base", () => {
  describe("lookupStatusCode", () => {
    it("returns authoritative definitions for standard telecom codes", () => {
      const pst = lookupStatusCode("PST");
      expect(pst.code).toBe("PST");
      expect(pst.category).toBe("SUCCESS");
      expect(pst.severity).toBe("nominal");
      expect(pst.name).toContain("Transaction Réussie");
      expect(pst.recoverySteps.length).toBeGreaterThan(0);

      const dct = lookupStatusCode("DCT");
      expect(dct.code).toBe("DCT");
      expect(dct.category).toBe("DECLINED");
      expect(dct.severity).toBe("high");
      expect(dct.rootCause).toContain("cœur de réseau");

      const hld = lookupStatusCode("HLD");
      expect(hld.code).toBe("HLD");
      expect(hld.category).toBe("INSTANCE");

      const errTimeout = lookupStatusCode("ERR_TIMEOUT");
      expect(errTimeout.code).toBe("ERR_TIMEOUT");
      expect(errTimeout.category).toBe("ERROR_CODE");
    });

    it("resolves lowercase, prefix variants, and unknown codes gracefully", () => {
      const lower = lookupStatusCode("dct");
      expect(lower.code).toBe("DCT");

      const pstVariant = lookupStatusCode("PST8");
      expect(pstVariant.category).toBe("SUCCESS");

      const unknown = lookupStatusCode("CUSTOM_XYZ_99");
      expect(unknown.code).toBe("CUSTOM_XYZ_99");
      expect(unknown.category).toBe("DECLINED");
      expect(unknown.recoverySteps.length).toBeGreaterThan(0);
    });
  });

  describe("searchStatusDictionary", () => {
    it("filters definitions by search query", () => {
      const timeoutResults = searchStatusDictionary("timeout");
      expect(timeoutResults.length).toBeGreaterThanOrEqual(2);
      expect(timeoutResults.some((d) => d.code === "DCT")).toBe(true);
      expect(timeoutResults.some((d) => d.code === "ERR_TIMEOUT")).toBe(true);

      const fraudResults = searchStatusDictionary("fraude");
      expect(fraudResults.some((d) => d.code === "HLD")).toBe(true);
    });

    it("filters definitions by category", () => {
      const errorCodes = searchStatusDictionary("", "ERROR_CODE");
      expect(errorCodes.length).toBeGreaterThan(0);
      expect(errorCodes.every((d) => d.category === "ERROR_CODE")).toBe(true);

      const refunds = searchStatusDictionary("", "REFUND");
      expect(refunds.every((d) => d.category === "REFUND")).toBe(true);
    });
  });

  describe("StatusDictionaryModal component", () => {
    beforeEach(() => {
      Object.assign(navigator, {
        clipboard: {
          writeText: vi.fn().mockResolvedValue(undefined),
        },
      });
    });

    it("renders modal when open and displays active detail pane", () => {
      const onClose = vi.fn();
      render(<StatusDictionaryModal isOpen={true} initialCode="DCT" onClose={onClose} />);

      expect(screen.getByTestId("status-dictionary-modal")).toBeInTheDocument();
      const detailPane = screen.getByTestId("status-code-detail-pane");
      expect(detailPane).toBeInTheDocument();

      // Heading and code inside detail pane
      expect(screen.getByText(/Dictionnaire des Statuts/i)).toBeInTheDocument();
      expect(screen.getAllByText("DCT").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Cause Racine/i)).toBeInTheDocument();
      expect(screen.getByText(/Procédure Opérationnelle/i)).toBeInTheDocument();

      // Close modal
      fireEvent.click(screen.getByTestId("close-dictionary-modal-btn"));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("filters code list via search input and switches active code", () => {
      render(<StatusDictionaryModal isOpen={true} initialCode="PST" onClose={vi.fn()} />);

      const searchInput = screen.getByTestId("dictionary-search-input");
      fireEvent.change(searchInput, { target: { value: "Solde Insuffisant" } });

      // Code DCB should be listed
      const dcbItem = screen.getByTestId("status-code-item-DCB");
      expect(dcbItem).toBeInTheDocument();

      // Click to view DCB details
      fireEvent.click(dcbItem);
      expect(screen.getByText(/Fonds insuffisants/i)).toBeInTheDocument();
    });

    it("filters by category tabs and navigates via related code pills", () => {
      render(<StatusDictionaryModal isOpen={true} initialCode="DCT" onClose={vi.fn()} />);

      // Related code pill for TTO should exist on DCT detail pane
      const ttoPill = screen.getByTestId("related-code-pill-TTO");
      expect(ttoPill).toBeInTheDocument();

      // Click pill to jump to TTO
      fireEvent.click(ttoPill);
      expect(screen.getAllByText("TTO").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/Expiration Session Client/i).length).toBeGreaterThanOrEqual(1);

      // Filter by Error Code category
      fireEvent.click(screen.getByTestId("category-filter-error_code"));
      expect(screen.getByTestId("status-code-item-ERR_NETWORK")).toBeInTheDocument();
    });

    it("copies detailed incident report to clipboard", async () => {
      render(<StatusDictionaryModal isOpen={true} initialCode="ERR_NETWORK" onClose={vi.fn()} />);

      const copyBtn = screen.getByTestId("copy-status-detail-btn");
      fireEvent.click(copyBtn);

      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining("[FICHE STATUT TÉLÉCOM - ERR_NETWORK]"),
      );
      await waitFor(() => {
        expect(screen.getByText("Copié !")).toBeInTheDocument();
      });
    });
  });

  describe("StatusBadge & StatusDictionaryButton integration", () => {
    it("renders interactive status badge that opens dictionary modal on click", () => {
      render(<StatusBadge status="DCT" interactive={true} />);

      const badge = screen.getByTestId("status-badge-DCT");
      expect(badge).toBeInTheDocument();

      // Modal initially not mounted
      expect(screen.queryByTestId("status-dictionary-modal")).not.toBeInTheDocument();

      // Click badge
      fireEvent.click(badge);
      expect(screen.getByTestId("status-dictionary-modal")).toBeInTheDocument();
      expect(screen.getAllByText(/Déclin par Expiration de Délai/i).length).toBeGreaterThanOrEqual(
        1,
      );
    });

    it("renders standalone StatusDictionaryButton and triggers onClick", () => {
      const onClick = vi.fn();
      render(<StatusDictionaryButton onClick={onClick} />);

      const btn = screen.getByTestId("open-status-dictionary-btn");
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent("Dictionnaire Statuts");

      fireEvent.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });
});
