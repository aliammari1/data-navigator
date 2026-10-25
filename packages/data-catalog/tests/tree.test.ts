import { describe, expect, it } from "vitest";
import { type FSNode, flattenTree, sortNodes } from "../src/index.js";

describe("Data Catalog Tree Domain", () => {
  const sampleNodes: FSNode[] = [
    {
      id: "f-root",
      name: "Telecom Data",
      type: "folder",
      parentId: null,
      size: 0,
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
      tags: [],
      starred: true,
    },
    {
      id: "file-1",
      name: "subscribers.csv",
      type: "csv",
      parentId: "f-root",
      size: 1024 * 1024,
      createdAt: new Date("2026-01-02"),
      updatedAt: new Date("2026-01-02"),
      tags: ["active"],
      starred: false,
    },
    {
      id: "file-2",
      name: "billing.parquet",
      type: "parquet",
      parentId: null,
      size: 5 * 1024 * 1024,
      createdAt: new Date("2026-01-03"),
      updatedAt: new Date("2026-01-03"),
      tags: [],
      starred: false,
    },
  ];

  it("sorts folders before files and alphabetically by default", () => {
    const sorted = sortNodes(sampleNodes);
    expect(sorted[0].name).toBe("Telecom Data");
    expect(sorted[1].name).toBe("billing.parquet");
    expect(sorted[2].name).toBe("subscribers.csv");
  });

  it("flattens hierarchical tree respecting expansion state", () => {
    const collapsed = flattenTree(sampleNodes, new Set());
    expect(collapsed.length).toBe(2); // f-root and file-2
    expect(collapsed[0].node.id).toBe("f-root");
    expect(collapsed[0].hasChildren).toBe(true);
    expect(collapsed[0].isExpanded).toBe(false);

    const expanded = flattenTree(sampleNodes, new Set(["f-root"]));
    expect(expanded.length).toBe(3); // f-root, subscribers.csv, and billing.parquet
    expect(expanded[1].node.id).toBe("file-1");
    expect(expanded[1].depth).toBe(1);
  });
});
