"use client";

/**
 * Thin accessors over the injected host UI ports so chat components keep
 * plain hook/component call sites. Ports resolve at call/render time, never at
 * import time.
 */

import type { ComponentProps } from "react";
import type { MoudirChatUiPorts } from "../contracts/ui-host.js";
import { chatUi } from "../services/ui-host.js";

export function useActiveDatasetId() {
  return chatUi("datasets").useActiveDatasetId();
}

export function useDatasets() {
  return chatUi("datasets").useDatasets();
}

export function getDatasetsState() {
  return chatUi("datasets").getState();
}

export function setActiveDataset(datasetId: string) {
  chatUi("datasets").setActiveDataset(datasetId);
}

export function useActiveModel() {
  return chatUi("models").useActiveModel();
}

export function useModelStatus() {
  return chatUi("models").useModelStatus();
}

export function useIsOnline() {
  return chatUi("models").useIsOnline();
}

export function showModelRequiredDialog(reason?: string) {
  chatUi("models").showModelRequiredDialog(reason);
}

export function getDefaultModel() {
  return chatUi("models").defaultModel;
}

export function runReadOnlyQuery(sql: string) {
  return chatUi("queries").runReadOnlyQuery(sql);
}

export function useChartPinning() {
  return chatUi("dashboard").useChartPinning();
}

export function useEnableSandbox() {
  return chatUi("settings").useEnableSandbox();
}

export function copyTextToClipboard(text: string) {
  return chatUi("clipboard").copyText(text);
}

export function OnlineModeGate(props: ComponentProps<MoudirChatUiPorts["OnlineModeGate"]>) {
  const Gate = chatUi("OnlineModeGate");
  return <Gate {...props} />;
}

export function MoudirCanvas(props: ComponentProps<MoudirChatUiPorts["desktop"]["Canvas"]>) {
  const Canvas = chatUi("desktop").Canvas;
  return <Canvas {...props} />;
}

export function getPyodideStatus() {
  return chatUi("pyodide").getStatus();
}

export function downloadPyodide() {
  return chatUi("pyodide").download();
}

export function cancelPyodideDownload() {
  return chatUi("pyodide").cancelDownload();
}

export function onPyodideDownloadProgress(
  callback: Parameters<MoudirChatUiPorts["pyodide"]["onDownloadProgress"]>[0],
) {
  return chatUi("pyodide").onDownloadProgress(callback);
}

export function usePyodideSandbox() {
  return chatUi("pyodide").useSandbox();
}
