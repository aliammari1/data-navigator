import { describe, expect, it, vi } from "vitest";
import {
  copyToClipboard,
  escapeCsvCell,
  exportDatasetToCsv,
  exportDatasetToJson,
  exportRowsToCsv,
  rowsToCsv,
} from "@/features/desktop/lib/data-exporter";

vi.mock("@/platform/duckdb/duckdb", () => ({
  runReadOnlyQuery: vi.fn(async (sql: string) => {
    if (sql.includes("mock_table")) {
      return [
        { id: 1, name: "Item A" },
        { id: 2, name: "Item B" },
      ];
    }
    return [];
  }),
}));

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

  describe("file download triggers", () => {
    it("triggers CSV and JSON downloads with DOM click", async () => {
      const createObjectURL = vi.fn(() => "blob:mock-url");
      const revokeObjectURL = vi.fn();
      global.URL.createObjectURL = createObjectURL;
      global.URL.revokeObjectURL = revokeObjectURL;

      const clickSpy = vi.fn();
      const appendSpy = vi.spyOn(document.body, "appendChild");
      const removeSpy = vi.spyOn(document.body, "removeChild");

      vi.spyOn(document, "createElement").mockImplementation((tag) => {
        const el = document.createElementNS("http://www.w3.org/1999/xhtml", tag);
        if (tag === "a") {
          el.click = clickSpy;
        }
        return el;
      });

      exportRowsToCsv([{ a: 1 }], "test");
      expect(clickSpy).toHaveBeenCalled();
      expect(createObjectURL).toHaveBeenCalled();

      await exportDatasetToCsv("mock_table");
      expect(clickSpy).toHaveBeenCalledTimes(2);

      await exportDatasetToJson("mock_table");
      expect(clickSpy).toHaveBeenCalledTimes(3);

      appendSpy.mockRestore();
      removeSpy.mockRestore();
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

    it("falls back to textarea execCommand if navigator.clipboard fails", async () => {
      Object.assign(navigator, {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new Error("Permission denied")),
        },
      });

      const execCommand = vi.fn(() => true);
      document.execCommand = execCommand;

      const success = await copyToClipboard("fallback text");
      expect(success).toBe(true);
      expect(execCommand).toHaveBeenCalledWith("copy");
    });
  });
});
