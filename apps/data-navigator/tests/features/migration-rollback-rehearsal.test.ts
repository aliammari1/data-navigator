/**
 * Rollback rehearsal for Slices 5A (data import) and 5D (collaboration).
 *
 * The persisted formats are the compatibility boundary between the pre-migration
 * app and the package-owned code: Yjs update payloads (replayed by y-indexeddb),
 * the OPFS CSV draft file and legacy localStorage silos. Each case builds the
 * payload exactly as the previous code wrote it (frozen field names, synthetic
 * values), reopens it through the package-owned path, writes new state, and then
 * reads that state with a raw legacy-shaped reader — proving restore in both
 * directions with no conversion step.
 */
import "@/adapters/collab";
import { commentFromYMap } from "@dn/collaboration/client";
import {
  addAnnotation,
  appendAuditEvent,
  readAnnotations,
  readApproval,
  readAuditEvents,
  setApprovalStatus,
  ydoc,
} from "@dn/collaboration/crdt";
import { addComment } from "@dn/collaboration/ui";
import { clearDraft, loadDraft, saveDraft } from "@dn/data-import/csv";
import { type ImportIngestPort, processFilePath } from "@dn/data-import/pipeline";
import { useImportSession } from "@dn/data-import/session";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { type Dataset, useDataStore } from "@/core/stores/data-store";

const PEER = { id: "peer-rehearsal", name: "Synthetic Peer", color: "#336699" };

describe("collaboration rollback rehearsal (synthetic room state)", () => {
  it("restores legacy-shaped room state and keeps new writes readable by a legacy reader", () => {
    // 1. Legacy writer: raw Yjs with the frozen root names and field shapes.
    const legacy = new Y.Doc();
    const legacyComment = new Y.Map<unknown>();
    for (const [key, value] of Object.entries({
      id: "c_legacy",
      authorId: "legacy-peer",
      authorName: "Legacy Peer",
      authorColor: "#112233",
      content: "written before the migration",
      timestamp: 1_700_000_000_000,
      cell: null,
      resolved: false,
      pinned: false,
      type: "comment",
    })) {
      legacyComment.set(key, value);
    }
    legacy.getArray<Y.Map<unknown>>("comments").push([legacyComment]);
    const legacyNotes = legacy.getMap<Y.Array<Y.Map<unknown>>>("collabhub:annotations");
    const legacyNoteList = new Y.Array<Y.Map<unknown>>();
    const legacyNote = new Y.Map<unknown>();
    for (const [key, value] of Object.entries({
      id: "n_legacy",
      sectionId: "rehearsal-section",
      author: "Legacy Peer",
      text: "legacy annotation",
      color: "yellow",
      priority: "normal",
      at: 1_700_000_000_001,
      resolved: false,
    })) {
      legacyNote.set(key, value);
    }
    legacyNote.set("replies", new Y.Array<Y.Map<unknown>>());
    legacyNoteList.push([legacyNote]);
    legacyNotes.set("rehearsal-section", legacyNoteList);
    legacy.getArray<string>("collabhub:audit").push([
      JSON.stringify({
        id: "a_legacy",
        type: "system",
        description: "legacy audit",
        at: 1_700_000_000_002,
        user: "Legacy Peer",
      }),
    ]);

    // 2. Reopen through the package path (y-indexeddb replays updates like this).
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(legacy));
    expect(ydoc.getArray<Y.Map<unknown>>("comments").toArray().map(commentFromYMap)).toMatchObject([
      {
        id: "c_legacy",
        authorName: "Legacy Peer",
        content: "written before the migration",
        resolved: false,
      },
    ]);
    expect(readAnnotations("rehearsal-section").map((note) => note.id)).toEqual(["n_legacy"]);
    expect(readAuditEvents().map((event) => event.description)).toContain("legacy audit");

    // 3. New writes through the package-owned actions.
    const handle = {
      comments: ydoc.getArray<Y.Map<unknown>>("comments"),
      changes: ydoc.getArray<Y.Map<unknown>>("changes"),
      chat: ydoc.getArray<Y.Map<unknown>>("chat"),
      doc: ydoc,
    };
    addComment(handle as never, PEER, { content: "written after the migration", type: "comment" });
    addAnnotation({ sectionId: "rehearsal-section", author: PEER.name, text: "new annotation" });
    appendAuditEvent({ type: "system", description: "new audit", user: PEER.name });
    setApprovalStatus({ reportId: "rehearsal-report", status: "REVIEW", by: PEER.name });

    // 4. Rollback: a legacy-shaped reader (raw Yjs, frozen names) sees every row.
    const rolledBack = new Y.Doc();
    Y.applyUpdate(rolledBack, Y.encodeStateAsUpdate(ydoc));
    expect(
      rolledBack
        .getArray<Y.Map<unknown>>("comments")
        .toArray()
        .map((comment) => comment.get("content"))
        .sort(),
    ).toEqual(["written after the migration", "written before the migration"]);
    expect(
      rolledBack
        .getMap<Y.Array<Y.Map<unknown>>>("collabhub:annotations")
        .get("rehearsal-section")
        ?.toArray()
        .map((note) => note.get("text"))
        .sort(),
    ).toEqual(["legacy annotation", "new annotation"]);
    expect(
      rolledBack
        .getArray<string>("collabhub:audit")
        .toArray()
        .map((raw) => (JSON.parse(raw) as { description: string }).description),
    ).toEqual(expect.arrayContaining(["legacy audit", "new audit"]));
    expect(
      rolledBack
        .getMap<Y.Map<unknown>>("collabhub:approvals")
        .get("rehearsal-report")
        ?.get("status"),
    ).toBe("REVIEW");
    expect(readApproval("rehearsal-report")?.status).toBe("REVIEW");
  });

  it("freezes the persisted root names and legacy localStorage keys", async () => {
    const { STORAGE_KEYS } = await import("@dn/storage");
    expect({
      roots: [...ydoc.share.keys()]
        .filter((name) =>
          [
            "comments",
            "changes",
            "chat",
            "collabhub:annotations",
            "collabhub:approvals",
            "collabhub:audit",
          ].includes(name),
        )
        .sort(),
      keys: [
        STORAGE_KEYS.collabUsername,
        STORAGE_KEYS.collabHubStore,
        STORAGE_KEYS.legacyAuditEvents,
      ],
    }).toEqual({
      roots: [
        "chat",
        "changes",
        "collabhub:annotations",
        "collabhub:approvals",
        "collabhub:audit",
        "comments",
      ].sort(),
      keys: ["collab:username", "collab-hub-store", "audit:events"],
    });
  });
});

describe("data-import rollback rehearsal (synthetic OPFS draft)", () => {
  const files = new Map<string, string>();

  beforeEach(() => {
    files.clear();
    vi.stubGlobal("navigator", {
      storage: {
        getDirectory: async () => ({
          getFileHandle: async (name: string, options?: { create?: boolean }) => {
            if (!files.has(name) && !options?.create)
              throw new DOMException("missing", "NotFoundError");
            return {
              createWritable: async () => {
                let buffer = "";
                return {
                  write: async (blob: Blob) => {
                    buffer += await blob.text();
                  },
                  close: async () => {
                    files.set(name, buffer);
                  },
                };
              },
              getFile: async () => ({ text: async () => files.get(name) ?? "" }),
            };
          },
          removeEntry: async (name: string) => {
            files.delete(name);
          },
        }),
      },
    });
  });

  it("reopens a legacy v1 draft and writes a draft a legacy reader accepts", async () => {
    const legacyDraft = {
      version: 1,
      rawText: "id,amount\n1,10\n2,20",
      delimiter: ",",
      hasHeader: true,
      skipEmpty: true,
      trimWS: false,
      colConfigs: [],
      datasetName: "synthetic_rehearsal",
      savedAt: 1_700_000_000_000,
    };
    files.set("csv-parser-draft.json", JSON.stringify(legacyDraft));
    expect(await loadDraft()).toEqual(legacyDraft);

    await saveDraft({ ...legacyDraft, rawText: "id,amount\n3,30" });
    const written = JSON.parse(files.get("csv-parser-draft.json") ?? "{}") as Record<
      string,
      unknown
    >;
    expect({ keys: Object.keys(written).sort(), version: written.version }).toEqual({
      keys: Object.keys(legacyDraft).sort(),
      version: 1,
    });

    await clearDraft();
    expect(await loadDraft()).toBeNull();
  });

  it("imports a synthetic file into the same dataset record shape the legacy pipeline produced", async () => {
    const legacyDataset: Dataset = {
      id: "ds_legacy",
      name: "legacy",
      tableName: "legacy_abc123",
      source: "upload",
      format: "csv",
      rowCount: 2,
      colCount: 1,
      sizeBytes: 12,
      columns: [{ name: "id", type: "number", nullCount: 0, uniqueCount: 2, sampleValues: [1, 2] }],
      tags: [],
      description: "",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      qualityScore: 100,
    };
    const ingest: ImportIngestPort = {
      loadUploadPathToDuckDB: async (_path, options) => ({
        tableName: options.tableName,
        datasetId: "ds_rehearsal",
        displayName: "rehearsal",
        format: "csv",
        rowCount: 2,
        colCount: 1,
        columns: [{ name: "id", type: "INTEGER", nullCount: 0, distinctCount: 2, sample: [1, 2] }],
        previewRows: [{ id: 1 }, { id: 2 }],
        metadataSource: "preview",
      }),
      summarizeDataset: async () => [],
      listDatasets: async () => [],
      getDatasetProfile: () => ({ tags: [], description: "", compatible: false }),
      onImportCommitted: async () => ({ runIds: [] }),
    };
    const added: Dataset[] = [];
    await processFilePath(
      "/synthetic/rehearsal.csv",
      {
        canUpload: true,
        encoding: "auto",
        addDataset: (dataset) => added.push(dataset as Dataset),
        setActiveDataset: () => {},
        setAppContext: () => {},
        addActivity: () => {},
      },
      ingest,
    );
    useDataStore.setState({ datasets: [] });
    useDataStore.getState().addDataset(added[0]);
    expect(Object.keys(useDataStore.getState().datasets[0]).sort()).toEqual(
      expect.arrayContaining(Object.keys(legacyDataset).filter((key) => key !== "sourcePath")),
    );
    expect(useDataStore.getState().datasets[0]).toMatchObject({
      id: "ds_rehearsal",
      format: "csv",
      source: "upload",
    });
    expect(useImportSession.getState().order).toHaveLength(1);
  });
});
