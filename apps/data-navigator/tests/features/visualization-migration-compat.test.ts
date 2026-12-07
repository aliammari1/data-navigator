import * as Comlink from "comlink";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("comlink", () => ({
  wrap: vi.fn((worker: unknown) => ({ __worker: worker })),
  transfer: vi.fn((value: unknown) => value),
}));

vi.mock("@/adapters/electron/electron-fs", () => ({
  hasElectronFS: vi.fn(() => false),
  saveFileDialog: vi.fn(),
  writeLocalFile: vi.fn(),
}));

const STORAGE_KEY = "formulator-widget-registry-v1";

class FakeWorker {
  static instances: FakeWorker[] = [];
  static lastArgs: [URL | string, WorkerOptions | undefined] | null = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  constructor(url: URL | string, options?: WorkerOptions) {
    FakeWorker.lastArgs = [url, options];
    FakeWorker.instances.push(this);
  }
}

function setOffscreenCanvas(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(HTMLCanvasElement.prototype, "transferControlToOffscreen", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });
  } else {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, "transferControlToOffscreen");
  }
}

beforeEach(() => {
  vi.resetModules();
  FakeWorker.instances = [];
  FakeWorker.lastArgs = null;
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  setOffscreenCanvas(false);
});

describe("visualization migration compatibility shims", () => {
  it("shares one widget registry store and one localStorage key across import paths", async () => {
    const legacy = await import("@dn/visualization/ui");
    const canonical = await import("@dn/visualization/ui");
    const setItem = vi.spyOn(Storage.prototype, "setItem");

    legacy.useWidgetRegistry.getState().addWidget({
      chartSpec: { id: "c1", type: "bar", encodings: [], filters: [], limit: 10, title: "T" },
      result: null,
      title: "Widget",
      size: "md",
      attachedTo: [],
      tableName: "tx",
    });

    const writes = setItem.mock.calls.filter(([key]) => key === STORAGE_KEY);
    setItem.mockRestore();

    expect({
      sameStore: legacy.useWidgetRegistry === canonical.useWidgetRegistry,
      widgets: canonical.useWidgetRegistry.getState().widgets.map((widget) => widget.title),
      writes: writes.length,
      persistedKeys: Object.keys(localStorage),
    }).toEqual({
      sameStore: true,
      widgets: ["Widget"],
      writes: 1,
      persistedKeys: [STORAGE_KEY],
    });
  }, 30_000);

  it("shares one tree-shaken echarts instance across import paths", async () => {
    const legacy = await import("@dn/visualization");
    const canonical = await import("@dn/visualization");
    const viaIndex = await import("@/adapters/viz");

    expect([legacy.echarts === canonical.echarts, viaIndex.echarts === canonical.echarts]).toEqual([
      true,
      true,
    ]);
  }, 30_000);

  it("shares one document-saved listener registry between shim and adapter", async () => {
    const shim = await import("@/adapters/viz/save-bytes-adapter");
    const adapter = await import("@/adapters/viz/save-bytes-adapter");
    const canonical = await import("@dn/visualization/ui");

    const listener = vi.fn();
    const unsubscribe = shim.onDocumentSaved(listener);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);
    await adapter.saveBytes("pdf", "report.pdf", new ArrayBuffer(4));
    unsubscribe();

    expect({
      sameSaveBytes:
        shim.saveBytes === adapter.saveBytes && adapter.saveBytes === canonical.saveBytes,
      sameListenerFn: shim.onDocumentSaved === adapter.onDocumentSaved,
      notified: listener.mock.calls.length,
    }).toEqual({ sameSaveBytes: true, sameListenerFn: true, notified: 1 });
  });
});

describe("chart worker adapter", () => {
  it("constructs one lazy module worker named echarts and shares the id counter", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    setOffscreenCanvas(true);
    const adapter = await import("@/adapters/viz/chart-worker-adapter");
    const shim = await import("@dn/visualization/ui");

    const before = FakeWorker.instances.length;
    const first = adapter.getChartProxy();
    const second = shim.getChartProxy();

    expect({
      lazy: before,
      constructed: FakeWorker.instances.length,
      sameProxy: first === second,
      options: FakeWorker.lastArgs?.[1],
      wrapCalls: vi.mocked(Comlink.wrap).mock.calls.length,
      ids: [adapter.nextChartId(), shim.nextChartId()],
    }).toEqual({
      lazy: 0,
      constructed: 1,
      sameProxy: true,
      options: { type: "module", name: "echarts" },
      wrapCalls: 1,
      ids: [1, 2],
    });
  });

  it("falls back to null without creating a worker when OffscreenCanvas is unavailable", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    setOffscreenCanvas(false);
    const adapter = await import("@/adapters/viz/chart-worker-adapter");

    expect({
      supported: adapter.supportsOffscreenChart(),
      proxy: adapter.getChartProxy(),
      constructed: FakeWorker.instances.length,
    }).toEqual({ supported: false, proxy: null, constructed: 0 });
  });

  it("terminates the worker and allows a fresh one after reset", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    setOffscreenCanvas(true);
    const adapter = await import("@/adapters/viz/chart-worker-adapter");

    adapter.getChartProxy();
    const [worker] = FakeWorker.instances;
    adapter.resetChartClientForTests();
    adapter.getChartProxy();

    expect({
      terminated: vi.mocked(worker.terminate).mock.calls.length,
      constructed: FakeWorker.instances.length,
    }).toEqual({ terminated: 1, constructed: 2 });
  });
});
