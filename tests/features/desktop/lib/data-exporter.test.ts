import { describe, expect, it, vi } from "vitest";
import { copyToClipboard, escapeCsvCell, rowsToCsv } from "@/features/desktop/lib/data-exporter";

describe("data-exporter utility", () => {
  describe("escapeCsvCell", () => {
    it("handles null and undefined", () => {
      expect(escapeCsvCell(null)).toBe("");
      expect(escapeCsvCell(undefined)).toBe("");
    });

    it("returns simple strings without quotes", () => {
      expect(escapeCsvCell("bonjour")).toBe("bonjour");
      expect(escapeCsvCell(1234)).toBe("1234");
    });

    it("escapes strings containing comma, quotes, or newlines", () => {
      expect(escapeCsvCell('text with "quotes"')).toBe('"text with ""quotes"""');
      expect(escapeCsvCell("text, with comma")).toBe('"text, with comma"');
      expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    });

    it("serializes objects cleanly", () => {
      expect(escapeCsvCell({ a: 1 })).toBe('"{""a"":1}"');
    });
  });

  describe("rowsToCsv", () => {
    it("returns empty string on empty array", () => {
      expect(rowsToCsv([])).toBe("");
    });

    it("creates RFC 4180 CSV header and rows", () => {
      const rows = [
        { id: 1, name: "Alpha", amount: 100 },
        { id: 2, name: "Beta, Inc.", amount: 250 },
      ];
      const csv = rowsToCsv(rows);
      const lines = csv.split("\r\n");
      expect(lines[0]).toBe("id,name,amount");
      expect(lines[1]).toBe("1,Alpha,100");
      expect(lines[2]).toBe('2,"Beta, Inc.",250');
    });
  });

  describe("copyToClipboard", () => {
    it("uses navigator.clipboard when available", async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: { writeText },
      });

      const success = await copyToClipboard("SELECT * FROM test");
      expect(success).toBe(true);
      expect(writeText).toHaveBeenCalledWith("SELECT * FROM test");
    });
  });
});
