import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CatalogExplorerView } from "../src/components/CatalogExplorerView.js";
import { DatasetPreviewPanel } from "../src/components/DatasetPreviewPanel.js";
import { FolderTreeView } from "../src/components/FolderTreeView.js";
import type { FlatRow, FSNode } from "../src/types.js";

afterEach(() => {
  cleanup();
});

describe("CatalogExplorerView", () => {
  const sampleNodes: FSNode[] = [
    {
      id: "f1",
      name: "Telecom Data",
      type: "folder",
      parentId: null,
      size: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      starred: false,
    },
    {
      id: "d1",
      name: "subscribers.csv",
      type: "csv",
      parentId: "f1",
      size: 1024,
      rowCount: 500,
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      starred: true,
    },
  ];

  it("renders empty state when no nodes are provided", () => {
    render(<CatalogExplorerView nodes={[]} selectedId={null} onSelect={vi.fn()} />);
    expect(screen.getByTestId("catalog-empty")).toBeDefined();
  });

  it("renders nodes and triggers selection on click", () => {
    const handleSelect = vi.fn();
    render(<CatalogExplorerView nodes={sampleNodes} selectedId="d1" onSelect={handleSelect} />);

    const nodeEl = screen.getByTestId("catalog-node-d1");
    expect(nodeEl).toBeDefined();
    expect(screen.getByText("subscribers.csv")).toBeDefined();
    expect(screen.getByText("500 rows")).toBeDefined();

    fireEvent.click(nodeEl);
    expect(handleSelect).toHaveBeenCalledWith(sampleNodes[1]);
  });
});

describe("FolderTreeView", () => {
  const sampleRows: FlatRow[] = [
    {
      node: {
        id: "f1",
        name: "Root Folder",
        type: "folder",
        parentId: null,
        size: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        tags: [],
        starred: false,
      },
      depth: 0,
      hasChildren: true,
      isExpanded: true,
    },
  ];

  it("renders tree nodes and triggers expand/collapse", () => {
    const handleToggle = vi.fn();
    render(
      <FolderTreeView
        rows={sampleRows}
        selectedId="f1"
        onSelect={vi.fn()}
        onToggleExpand={handleToggle}
      />,
    );

    expect(screen.getByText("Root Folder")).toBeDefined();
    const toggleBtn = screen.getByTestId("toggle-f1");
    fireEvent.click(toggleBtn);
    expect(handleToggle).toHaveBeenCalledWith("f1");
  });
});

describe("DatasetPreviewPanel", () => {
  it("renders empty message when no node selected", () => {
    render(<DatasetPreviewPanel node={null} />);
    expect(screen.getByTestId("preview-empty")).toBeDefined();
  });

  it("renders dataset schema and rows", () => {
    const node: FSNode = {
      id: "d1",
      name: "subscribers.csv",
      type: "csv",
      parentId: null,
      size: 4096,
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      starred: false,
    };
    render(
      <DatasetPreviewPanel
        node={node}
        columns={[
          { name: "id", type: "INTEGER" },
          { name: "msisdn", type: "VARCHAR" },
        ]}
        rows={[{ id: 1, msisdn: "21698000000" }]}
      />,
    );

    expect(screen.getByText("subscribers.csv")).toBeDefined();
    expect(screen.getByText("21698000000")).toBeDefined();
  });
});
