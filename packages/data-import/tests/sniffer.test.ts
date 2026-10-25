import { describe, expect, it } from "vitest";
import { sniffDelimiter } from "../src/index.js";

describe("Data Import Sniffer", () => {
  it("detects comma delimiter from standard CSV text", () => {
    const csv = "id,name,age\n1,Alice,30\n2,Bob,25\n";
    expect(sniffDelimiter(csv)).toBe(",");
  });

  it("detects tab delimiter from TSV data", () => {
    const tsv = "id\tname\tage\n1\tAlice\t30\n2\tBob\t25\n";
    expect(sniffDelimiter(tsv)).toBe("\t");
  });

  it("detects semicolon delimiter from European formatted text", () => {
    const ssv = "id;canal;revenue\n1;Direct;1500.50\n2;Partner;2400.00\n";
    expect(sniffDelimiter(ssv)).toBe(";");
  });
});
