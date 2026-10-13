import { describe, expect, it } from "vitest";
import { getUniqueFolderName } from "@/features/folders/lib/folder-naming";

describe("getUniqueFolderName", () => {
  it("returns the desired name if it is not taken", () => {
    expect(getUniqueFolderName("Documents", ["Downloads", "Pictures"])).toBe("Documents");
  });

  it("appends ' - copy' on the first collision", () => {
    expect(getUniqueFolderName("Documents", ["Documents"])).toBe("Documents - copy");
  });

  it("handles case-insensitive collisions", () => {
    expect(getUniqueFolderName("documents", ["DOCUMENTS"])).toBe("documents - copy");
  });

  it("appends ' - copy 2' when ' - copy' is already taken", () => {
    expect(getUniqueFolderName("Documents", ["Documents", "Documents - copy"])).toBe(
      "Documents - copy 2",
    );
  });

  it("increments to ' - copy 3' and further for successive copies", () => {
    expect(
      getUniqueFolderName("Documents", ["Documents", "Documents - copy", "Documents - copy 2"]),
    ).toBe("Documents - copy 3");
  });

  it("recognizes existing '(2)' notation and advances to next number", () => {
    expect(
      getUniqueFolderName("Documents", ["Documents", "Documents - copy", "Documents - copy (2)"]),
    ).toBe("Documents - copy 3");
  });

  it("strips existing '- copy' suffix when copying a copy", () => {
    expect(getUniqueFolderName("Documents - copy", ["Documents", "Documents - copy"])).toBe(
      "Documents - copy 2",
    );
  });

  it("falls back to 'Nouveau dossier' if desired name is empty", () => {
    expect(getUniqueFolderName("", [])).toBe("Nouveau dossier");
    expect(getUniqueFolderName("   ", ["Nouveau dossier"])).toBe("Nouveau dossier - copy");
  });
});
