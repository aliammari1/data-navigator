"use client";

export type {
  CellComment,
  ConditionalFormattingRule,
  KpiToneId,
} from "./components/OfficeFileEditor.js";
export {
  classifyKpiTone,
  default as OfficeFileEditor,
  isMetricSheet,
  kpiDisplayValue,
} from "./components/OfficeFileEditor.js";
export type {
  ReadingBlock,
  ReadingChartData,
  ReadingImage,
  ReadingTableData,
} from "./components/OfficeReadingView.js";
export {
  default as OfficeReadingView,
  SvgSlideChart,
  tableToChartData,
} from "./components/OfficeReadingView.js";
export { default as PlainFileViewer } from "./components/PlainFileViewer.js";
export { default as PowerPointEditingWorkspace } from "./components/PowerPointEditingWorkspace.js";
export type { ReaderPreset, ReaderShortcut } from "./components/ReaderViewControls.js";
export { ReaderViewControls } from "./components/ReaderViewControls.js";
export { default as WordEditingWorkspace } from "./components/WordEditingWorkspace.js";
export type { ExecutiveThemeConfig, ExecutiveThemeId } from "./executive-themes.js";
export { EXECUTIVE_THEMES } from "./executive-themes.js";
export { DocumentsHostProvider, useDocumentsHost } from "./host.js";
export type { PdfViewerScreenProps } from "./screens/PdfViewerScreen.js";
export { default as PdfViewerScreen } from "./screens/PdfViewerScreen.js";
