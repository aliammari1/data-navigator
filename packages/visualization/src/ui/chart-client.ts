"use client";

/**
 * Comlink client for the shared chart.worker — a lazy worker singleton with a
 * capability guard and host-injected worker factory.
 */

import * as Comlink from "comlink";
import type { ChartWorkerApi, ChartWorkerFactory } from "../ports.js";

let workerFactory: ChartWorkerFactory | null = null;
let worker: Worker | null = null;
let proxy: Comlink.Remote<ChartWorkerApi> | null = null;
let unavailable = false;
let nextId = 1;

/**
 * Register the host's chart worker factory. Called once by the host adapter so
 * `@dn/visualization` never constructs relative worker URLs into app source.
 */
export function registerChartWorkerFactory(factory: ChartWorkerFactory): void {
  workerFactory = factory;
}

/** True only when off-main-thread chart rendering is actually possible. */
export function supportsOffscreenChart(): boolean {
  return (
    typeof Worker !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function"
  );
}

/**
 * Return the lazy singleton Comlink proxy for the chart worker, or `null` when
 * OffscreenCanvas/Worker is unsupported, no worker factory was registered, or
 * worker construction fails.
 */
export function getChartProxy(): Comlink.Remote<ChartWorkerApi> | null {
  if (unavailable) return null;
  if (proxy) return proxy;
  if (!supportsOffscreenChart() || !workerFactory) {
    unavailable = true;
    return null;
  }
  try {
    worker = workerFactory.createWorker();
    proxy = Comlink.wrap<ChartWorkerApi>(worker);
    return proxy;
  } catch {
    unavailable = true;
    return null;
  }
}

/** Monotonic id allocator for chart instances. */
export function nextChartId(): number {
  return nextId++;
}

/**
 * Reset the singleton worker/proxy/id state. Intended for deterministic unit
 * tests and worker teardown.
 */
export function resetChartClientForTests(options: { clearFactory?: boolean } = {}): void {
  if (worker && typeof worker.terminate === "function") {
    worker.terminate();
  }
  worker = null;
  proxy = null;
  unavailable = false;
  nextId = 1;
  if (options.clearFactory) {
    workerFactory = null;
  }
}
