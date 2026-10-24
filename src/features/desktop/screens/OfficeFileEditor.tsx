"use client";

import {
  Activity,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  ArrowUpDown,
  Banknote,
  BarChart3,
  Bold,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  Italic,
  LineChart,
  MessageSquare,
  PieChart,
  Plus,
  Presentation,
  Printer,
  Redo2,
  RefreshCw,
  Replace,
  RotateCcw,
  Save,
  Search,
  Send,
  Sigma,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Timer,
  Trash2,
  Undo2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import OfficeReadingView, {
  type ReadingBlock,
  type ReadingChartData,
  type ReadingImage,
  SvgSlideChart,
  tableToChartData,
} from "@/features/desktop/screens/OfficeReadingView";
import PowerPointEditingWorkspace from "@/features/desktop/screens/PowerPointEditingWorkspace";
import WordEditingWorkspace from "@/features/desktop/screens/WordEditingWorkspace";
import { type DesktopFile, useDesktopStore } from "@/features/desktop/store/desktop-store";
import { readLocalFile, writeLocalFile } from "@/platform/electron/electron-fs";

export type CellComment = {
  id: string;
  sheetName: string;
  address: string;
  author: string;
  text: string;
  createdAt: string;
  resolved?: boolean;
};

export type ConditionalFormattingRule = {
  id: string;
  sheetName: string;
  type: "greaterThan" | "lessThan" | "equalTo" | "textContains" | "colorScale";
  value?: string;
  bg?: string;
  color?: string;
  label?: string;
};

type OfficeKind = "xlsx" | "docx" | "pptx" | "csv";
type OfficeFile = Pick<DesktopFile, "name" | "path" | "dataUrl"> & {
  id?: string;
  kind: OfficeKind;
};
type TextBlock = ReadingBlock;
type ZipEntry = { name: string; bytes: Uint8Array };
const ROWS_PER_PAGE = 100;
const COLUMNS_PER_PAGE = 12;

function cellInputValue(cell: import("exceljs").Cell): string {
  const value = cell.value;
  if (value && typeof value === "object" && "formula" in value) return `=${value.formula}`;
  return value == null ? "" : typeof value === "object" ? cell.text : String(value);
}

function setCellInput(cell: import("exceljs").Cell, input: string, allowFormula: boolean) {
  if (allowFormula && input.startsWith("=") && input.length > 1) {
    cell.value = { formula: input.slice(1) };
  } else if (input.trim() !== "" && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(input.trim())) {
    cell.value = Number(input);
  } else {
    cell.value = input;
  }
}

function getCellStyle(cell: import("exceljs").Cell): React.CSSProperties {
  const style: React.CSSProperties = {};
  if (cell.font?.bold) style.fontWeight = "bold";
  if (cell.font?.italic) style.fontStyle = "italic";
  if (cell.font?.underline) style.textDecoration = "underline";
  if (cell.font?.strike) style.textDecoration = "line-through";
  const fontArgb = cell.font?.color?.argb;
  if (fontArgb && /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(fontArgb)) {
    style.color = `#${fontArgb.slice(-6)}`;
  }
  if (cell.alignment?.horizontal) {
    style.textAlign = cell.alignment.horizontal as any;
  }
  const fill = cell.fill as any;
  if (fill && fill.type === "pattern" && fill.fgColor?.argb) {
    const raw = String(fill.fgColor.argb);
    style.backgroundColor = raw.length === 8 ? `#${raw.slice(2)}` : `#${raw}`;
  }
  return style;
}

function domainColumns(sheet: import("exceljs").Worksheet) {
  let status: number | null = null;
  let canal: number | null = null;
  const header = sheet.getRow(1);
  header.eachCell((cell, column) => {
    const name = String(cell.value ?? "")
      .trim()
      .toLowerCase();
    if (/^(statut|status)(?:\s|$)/.test(name)) status = column;
    if (/^(canal|canaux|channel)(?:\s|$)/.test(name)) canal = column;
  });
  return { status, canal };
}

function columnName(index: number): string {
  let value = index;
  let name = "";
  while (value > 0) {
    value -= 1;
    name = String.fromCharCode(65 + (value % 26)) + name;
    value = Math.floor(value / 26);
  }
  return name;
}

function columnIndex(address: string): number {
  return (
    address
      .match(/^[A-Z]+/)?.[0]
      .split("")
      .reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) ?? 0
  );
}

function bytesFromDataUrl(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Données du fichier invalides.");
  const payload = dataUrl.slice(comma + 1);
  const binary = dataUrl.slice(0, comma).includes(";base64")
    ? atob(payload)
    : decodeURIComponent(payload);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0)).buffer;
}

function bytesToDataUrl(bytes: Uint8Array, kind: OfficeKind): string {
  const mime: Record<OfficeKind, string> = {
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    csv: "text/csv",
  };
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${mime[kind]};base64,${btoa(binary)}`;
}

async function readBytes(path?: string, dataUrl?: string): Promise<ArrayBuffer> {
  if (path) {
    try {
      return await readLocalFile(path);
    } catch (err) {
      if (dataUrl) {
        return bytesFromDataUrl(dataUrl);
      }
      throw err;
    }
  }
  if (dataUrl) return bytesFromDataUrl(dataUrl);
  throw new Error("Ce fichier n'a pas de contenu accessible.");
}

function readU16(bytes: Uint8Array, offset: number) {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readU32(bytes: Uint8Array, offset: number) {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

async function unzip(buffer: ArrayBuffer): Promise<ZipEntry[]> {
  const bytes = new Uint8Array(buffer);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (readU32(bytes, i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("Archive Office invalide.");
  const count = readU16(bytes, end + 10);
  if (count > 2000) throw new Error("Archive Office trop volumineuse.");
  let offset = readU32(bytes, end + 16);
  const entries: ZipEntry[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (readU32(bytes, offset) !== 0x02014b50) throw new Error("Archive Office invalide.");
    const method = readU16(bytes, offset + 10);
    const compressedSize = readU32(bytes, offset + 20);
    const size = readU32(bytes, offset + 24);
    const nameLength = readU16(bytes, offset + 28);
    const extraLength = readU16(bytes, offset + 30);
    const commentLength = readU16(bytes, offset + 32);
    const localOffset = readU32(bytes, offset + 42);
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    total += size;
    if (
      name.startsWith("/") ||
      name.split("/").includes("..") ||
      size > 50_000_000 ||
      total > 100_000_000
    )
      throw new Error("Archive Office non prise en charge.");
    if (readU32(bytes, localOffset) !== 0x04034b50) throw new Error("Archive Office invalide.");
    const start =
      localOffset + 30 + readU16(bytes, localOffset + 26) + readU16(bytes, localOffset + 28);
    if (start + compressedSize > bytes.length) throw new Error("Archive Office tronquée.");
    const compressed = bytes.slice(start, start + compressedSize);
    let content: Uint8Array;
    if (method === 0) content = compressed;
    else if (method === 8) {
      const stream = new ReadableStream<BufferSource>({
        start(controller) {
          controller.enqueue(compressed);
          controller.close();
        },
      }).pipeThrough(new DecompressionStream("deflate-raw"));
      content = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error("Compression Office non prise en charge.");
    if (content.length !== size) throw new Error("Archive Office invalide.");
    entries.push({ name, bytes: content });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function putU16(out: Uint8Array, offset: number, value: number) {
  out[offset] = value & 255;
  out[offset + 1] = (value >>> 8) & 255;
}
function putU32(out: Uint8Array, offset: number, value: number) {
  putU16(out, offset, value);
  putU16(out, offset + 2, value >>> 16);
}
function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function zip(entries: ZipEntry[]): ArrayBuffer {
  const encoder = new TextEncoder();
  const names = entries.map((entry) => encoder.encode(entry.name));
  const localSize = entries.reduce(
    (n, entry, i) => n + 30 + (names[i]?.length ?? 0) + entry.bytes.length,
    0,
  );
  const centralSize = entries.reduce((n, _entry, i) => n + 46 + (names[i]?.length ?? 0), 0);
  const out = new Uint8Array(localSize + centralSize + 22);
  let local = 0;
  let central = localSize;
  entries.forEach((entry, i) => {
    const name = names[i] ?? new Uint8Array();
    const crc = crc32(entry.bytes);
    putU32(out, local, 0x04034b50);
    putU16(out, local + 4, 20);
    putU32(out, local + 14, crc);
    putU32(out, local + 18, entry.bytes.length);
    putU32(out, local + 22, entry.bytes.length);
    putU16(out, local + 26, name.length);
    out.set(name, local + 30);
    out.set(entry.bytes, local + 30 + name.length);
    putU32(out, central, 0x02014b50);
    putU16(out, central + 4, 20);
    putU16(out, central + 6, 20);
    putU32(out, central + 16, crc);
    putU32(out, central + 20, entry.bytes.length);
    putU32(out, central + 24, entry.bytes.length);
    putU16(out, central + 28, name.length);
    putU32(out, central + 42, local);
    out.set(name, central + 46);
    local += 30 + name.length + entry.bytes.length;
    central += 46 + name.length;
  });
  putU32(out, central, 0x06054b50);
  putU16(out, central + 8, entries.length);
  putU16(out, central + 10, entries.length);
  putU32(out, central + 12, centralSize);
  putU32(out, central + 16, localSize);
  return out.buffer;
}

function parsePptxChart(entry: ZipEntry): ReadingChartData | null {
  try {
    const xml = new DOMParser().parseFromString(
      new TextDecoder().decode(entry.bytes),
      "application/xml",
    );
    const chartTypes: Array<[ReadingChartData["type"], string]> = [
      ["bar", "barChart"],
      ["line", "lineChart"],
      ["pie", "pieChart"],
      ["doughnut", "doughnutChart"],
      ["area", "areaChart"],
    ];
    let chartNode: Element | undefined;
    let type: ReadingChartData["type"] = "bar";
    for (const [candidateType, tag] of chartTypes) {
      const candidate = xml.getElementsByTagName(`c:${tag}`)[0] || xml.getElementsByTagName(tag)[0];
      if (candidate) {
        chartNode = candidate;
        type = candidateType;
        break;
      }
    }
    if (!chartNode) return null;

    const titleEl = xml.getElementsByTagName("c:title")[0] || xml.getElementsByTagName("title")[0];
    const title = titleEl
      ? Array.from(titleEl.getElementsByTagName("a:t"))
          .map((t) => t.textContent ?? "")
          .join("")
      : undefined;

    const serEls = Array.from(
      chartNode.getElementsByTagName("c:ser").length
        ? chartNode.getElementsByTagName("c:ser")
        : chartNode.getElementsByTagName("ser"),
    );
    const seriesList: ReadingChartData["series"] = [];
    let commonCategories: string[] = [];

    serEls.forEach((ser, sIdx) => {
      const txEl = ser.getElementsByTagName("c:tx")[0] || ser.getElementsByTagName("tx")[0];
      const serName = txEl
        ? Array.from(
            txEl.getElementsByTagName("c:v").length
              ? txEl.getElementsByTagName("c:v")
              : txEl.getElementsByTagName("v"),
          )
            .map((v) => v.textContent ?? "")
            .join("")
        : `Série ${sIdx + 1}`;

      const srgb =
        ser.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val") ||
        ser.getElementsByTagName("srgbClr")[0]?.getAttribute("val");
      const color = srgb ? `#${srgb}` : undefined;

      const catEl = ser.getElementsByTagName("c:cat")[0] || ser.getElementsByTagName("cat")[0];
      if (catEl && commonCategories.length === 0) {
        const ptEls = Array.from(
          catEl.getElementsByTagName("c:pt").length
            ? catEl.getElementsByTagName("c:pt")
            : catEl.getElementsByTagName("pt"),
        );
        commonCategories = ptEls.map((pt) => {
          const v =
            pt.getElementsByTagName("c:v")[0]?.textContent ??
            pt.getElementsByTagName("v")[0]?.textContent ??
            "";
          return v.trim();
        });
      }

      const valEl = ser.getElementsByTagName("c:val")[0] || ser.getElementsByTagName("val")[0];
      const valPts = valEl
        ? Array.from(
            valEl.getElementsByTagName("c:pt").length
              ? valEl.getElementsByTagName("c:pt")
              : valEl.getElementsByTagName("pt"),
          )
        : [];
      const values = valPts.map((pt) => {
        const text =
          pt.getElementsByTagName("c:v")[0]?.textContent ??
          pt.getElementsByTagName("v")[0]?.textContent ??
          "0";
        const v = Number(text);
        return Number.isFinite(v) ? v : 0;
      });

      seriesList.push({
        name: serName || `Série ${sIdx + 1}`,
        values,
        color,
      });
    });

    if (seriesList.length === 0) return null;

    return {
      type,
      title,
      categories: commonCategories,
      series: seriesList,
    };
  } catch {
    return null;
  }
}

const WORD_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function docxNumberingFormats(entries: ZipEntry[]): Map<string, "bullet" | "number"> {
  const entry = entries.find((item) => item.name === "word/numbering.xml");
  const formats = new Map<string, "bullet" | "number">();
  if (!entry) return formats;
  const doc = new DOMParser().parseFromString(
    new TextDecoder().decode(entry.bytes),
    "application/xml",
  );
  const abstractFormats = new Map<string, "bullet" | "number">();
  for (const abstract of Array.from(doc.getElementsByTagName("w:abstractNum"))) {
    const id = abstract.getAttribute("w:abstractNumId");
    const format = abstract.getElementsByTagName("w:numFmt")[0]?.getAttribute("w:val");
    if (id && (format === "bullet" || format === "decimal"))
      abstractFormats.set(id, format === "bullet" ? "bullet" : "number");
  }
  for (const num of Array.from(doc.getElementsByTagName("w:num"))) {
    const id = num.getAttribute("w:numId");
    const abstractId = num.getElementsByTagName("w:abstractNumId")[0]?.getAttribute("w:val");
    const format = abstractFormats.get(abstractId ?? "");
    if (id && format) formats.set(id, format);
  }
  return formats;
}

function xmlBlocks(entries: ZipEntry[], kind: "docx" | "pptx"): TextBlock[] {
  const names =
    kind === "docx"
      ? entries.filter((entry) => entry.name === "word/document.xml")
      : entries
          .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name))
          .sort((a, b) => Number(a.name.match(/\d+/)?.[0]) - Number(b.name.match(/\d+/)?.[0]));
  const presentation = entries.find((entry) => entry.name === "ppt/presentation.xml");
  const presentationXml = presentation
    ? new DOMParser().parseFromString(
        new TextDecoder().decode(presentation.bytes),
        "application/xml",
      )
    : null;
  const slideSize = presentationXml?.getElementsByTagName("p:sldSz")[0];
  const slideWidth = Number(slideSize?.getAttribute("cx")) || 12_192_000;
  const slideHeight = Number(slideSize?.getAttribute("cy")) || 6_858_000;
  const blocks: TextBlock[] = [];
  let documentPage = 1;
  let paragraphsOnPage = 0;
  let paragraphIndex = 0;
  let tableIndex = 0;
  const numberingFormats = kind === "docx" ? docxNumberingFormats(entries) : new Map();

  for (const [slideIndex, entry] of names.entries()) {
    const doc = new DOMParser().parseFromString(
      new TextDecoder().decode(entry.bytes),
      "application/xml",
    );
    if (doc.querySelector("parsererror")) throw new Error("XML Office invalide.");

    if (kind === "docx") {
      const body = doc.getElementsByTagName("w:body")[0];
      const paragraphElements = Array.from(doc.getElementsByTagName("w:p"));
      const elements = body
        ? Array.from(body.children)
        : Array.from(doc.getElementsByTagName("w:p"));

      for (const el of elements) {
        const isTable = el.localName === "tbl" || el.tagName === "w:tbl";
        const isPara = el.localName === "p" || el.tagName === "w:p";

        if (isTable) {
          const trs = el.getElementsByTagName("w:tr").length
            ? Array.from(el.getElementsByTagName("w:tr"))
            : Array.from(el.getElementsByTagName("tr"));

          const rows: string[][] = [];
          for (const tr of trs) {
            const tcs = tr.getElementsByTagName("w:tc").length
              ? Array.from(tr.getElementsByTagName("w:tc"))
              : Array.from(tr.getElementsByTagName("tc"));

            const rowValues = tcs.map((tc) => {
              const textNodes = tc.getElementsByTagName("w:t").length
                ? Array.from(tc.getElementsByTagName("w:t"))
                : Array.from(tc.getElementsByTagName("t"));
              return textNodes
                .map((t) => t.textContent ?? "")
                .join("")
                .trim();
            });

            if (rowValues.some((v) => v.length > 0)) {
              rows.push(rowValues);
            }
          }

          if (rows.length > 0) {
            tableIndex += 1;
            const headers = rows[0] || [];
            const dataRows = rows.slice(1);
            const MAX_TABLE_PAGE_ROWS = 14;

            // If a table has several rows and current page is already half-full, start on a new page
            if (rows.length >= 8 && paragraphsOnPage >= 6) {
              documentPage += 1;
              paragraphsOnPage = 0;
            }

            if (dataRows.length > MAX_TABLE_PAGE_ROWS) {
              // Large tables (e.g. hourly 24 rows, daily 31 rows) are chunked cleanly across pages
              const baseIndex = tableIndex;
              for (let offset = 0; offset < dataRows.length; offset += MAX_TABLE_PAGE_ROWS) {
                if (offset > 0) {
                  documentPage += 1;
                  paragraphsOnPage = 0;
                }
                const chunkData = dataRows.slice(offset, offset + MAX_TABLE_PAGE_ROWS);
                const chunkAll = [headers, ...chunkData];
                const isContinuation = offset > 0;
                blocks.push({
                  file: entry.name,
                  index: -tableIndex,
                  label: isContinuation ? `Tableau ${baseIndex} (suite)` : `Tableau ${baseIndex}`,
                  text: chunkAll.map((r) => r.join(" | ")).join("\n"),
                  page: documentPage,
                  table: {
                    headers,
                    rows: chunkData,
                  },
                });
                paragraphsOnPage += 2 + chunkData.length;
                if (paragraphsOnPage >= 18) {
                  documentPage += 1;
                  paragraphsOnPage = 0;
                }
              }
            } else {
              // Table fits on a single page
              if (paragraphsOnPage + 2 + rows.length > 18 && paragraphsOnPage > 0) {
                documentPage += 1;
                paragraphsOnPage = 0;
              }
              blocks.push({
                file: entry.name,
                index: -tableIndex,
                label: `Tableau ${tableIndex}`,
                text: rows.map((r) => r.join(" | ")).join("\n"),
                page: documentPage,
                table: {
                  headers,
                  rows: dataRows,
                },
              });
              paragraphsOnPage += 2 + rows.length;
              if (paragraphsOnPage >= 18) {
                documentPage += 1;
                paragraphsOnPage = 0;
              }
            }
          }
        } else if (isPara) {
          const isExplicitBreak =
            el.getElementsByTagName("w:pageBreakBefore").length > 0 ||
            el.getElementsByTagName("pageBreakBefore").length > 0 ||
            (el.getElementsByTagName("w:pPr")[0]?.getElementsByTagName("w:pageBreakBefore")
              .length ?? 0) > 0 ||
            Array.from(el.getElementsByTagName("w:br")).some(
              (br) => br.getAttribute("w:type") === "page",
            );

          if (isExplicitBreak && paragraphsOnPage > 0) {
            documentPage += 1;
            paragraphsOnPage = 0;
          }

          const textNodes = el.getElementsByTagName("w:t").length
            ? Array.from(el.getElementsByTagName("w:t"))
            : Array.from(el.getElementsByTagName("t"));
          const text = textNodes.map((node) => node.textContent ?? "").join("");
          if (text) {
            const alignment = el.getElementsByTagName("w:jc")[0]?.getAttribute("w:val");
            const align =
              alignment === "center" || alignment === "ctr"
                ? "center"
                : alignment === "right" || alignment === "r"
                  ? "right"
                  : "left";
            const style = el.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") ?? "";
            const isHeading = /^heading|^titre/i.test(style);

            // Prevent orphan headings at the bottom of a page
            if (isHeading && paragraphsOnPage >= 14) {
              documentPage += 1;
              paragraphsOnPage = 0;
            } else if (paragraphsOnPage >= 18) {
              documentPage += 1;
              paragraphsOnPage = 0;
            }

            paragraphIndex += 1;
            blocks.push({
              file: entry.name,
              index: paragraphElements.indexOf(el),
              label: isHeading ? `Titre ${paragraphIndex}` : `Paragraphe ${paragraphIndex}`,
              text,
              page: documentPage,
              heading: isHeading,
              align,
              listType: numberingFormats.get(
                el.getElementsByTagName("w:numId")[0]?.getAttribute("w:val") ?? "",
              ),
              bold: el.getElementsByTagName("w:b").length > 0,
              italic: el.getElementsByTagName("w:i").length > 0,
              underline: el.getElementsByTagName("w:u").length > 0,
              strikethrough: el.getElementsByTagName("w:strike").length > 0,
              color: (() => {
                const value = el.getElementsByTagName("w:color")[0]?.getAttribute("w:val");
                return value && /^[0-9a-f]{6}$/i.test(value) ? `#${value}` : undefined;
              })(),
              fill: (() => {
                const value = el.getElementsByTagName("w:shd")[0]?.getAttribute("w:fill");
                return value && /^[0-9a-f]{6}$/i.test(value) ? `#${value}` : undefined;
              })(),
            });
            paragraphsOnPage += isHeading ? 2 : Math.max(1, Math.ceil(text.length / 140));
          }
          if (
            Array.from(el.getElementsByTagName("w:br")).some(
              (br) => br.getAttribute("w:type") === "page",
            )
          ) {
            documentPage += 1;
            paragraphsOnPage = 0;
          }
        }
      }
    } else {
      let zoneIndex = 0;

      // 1. Shapes (p:sp)
      const shapes = Array.from(doc.getElementsByTagName("p:sp"));
      for (const [shapeIndex, group] of shapes.entries()) {
        const text = Array.from(group.getElementsByTagName("a:t"))
          .map((node) => node.textContent ?? "")
          .join("");
        if (text) {
          zoneIndex += 1;
          const alignment = group.getElementsByTagName("a:pPr")[0]?.getAttribute("algn");
          const align =
            alignment === "center" || alignment === "ctr"
              ? "center"
              : alignment === "right" || alignment === "r"
                ? "right"
                : "left";
          const transform = group.getElementsByTagName("a:xfrm")[0];
          const offset = transform?.getElementsByTagName("a:off")[0];
          const extent = transform?.getElementsByTagName("a:ext")[0];
          const hasBox = !!offset && !!extent;
          const rawLeft = (Number(offset?.getAttribute("x")) / slideWidth) * 100;
          const rawTop = (Number(offset?.getAttribute("y")) / slideHeight) * 100;
          const rawW = (Number(extent?.getAttribute("cx")) / slideWidth) * 100;
          const rawH = (Number(extent?.getAttribute("cy")) / slideHeight) * 100;
          const left = Math.max(0, Math.min(95, Number.isFinite(rawLeft) ? rawLeft : 10));
          const top = Math.max(0, Math.min(95, Number.isFinite(rawTop) ? rawTop : 10));
          const width = Math.max(2, Math.min(100 - left, Number.isFinite(rawW) ? rawW : 80));
          const height = Math.max(2, Math.min(100 - top, Number.isFinite(rawH) ? rawH : 20));
          const box = hasBox
            ? { left, top, width, height }
            : {
                left: 6,
                top: Math.min(80, 10 + (zoneIndex - 1) * 14),
                width: 88,
                height: 12,
              };
          const rPr = group.getElementsByTagName("a:rPr")[0];
          const rawColor =
            rPr?.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val") ||
            group.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val") ||
            "";
          const color = /^[0-9a-f]{6}$/i.test(rawColor) ? `#${rawColor}` : undefined;
          const fontSize = Number(rPr?.getAttribute("sz")) / 100;
          const isBold = rPr?.getAttribute("b") === "1" || rPr?.getAttribute("b") === "true";

          const spPr = group.getElementsByTagName("p:spPr")[0];
          const rawFill =
            spPr
              ?.getElementsByTagName("a:solidFill")[0]
              ?.getElementsByTagName("a:srgbClr")[0]
              ?.getAttribute("val") || "";
          const fill = /^[0-9a-f]{6}$/i.test(rawFill) ? `#${rawFill}` : undefined;

          blocks.push({
            file: entry.name,
            index: shapeIndex,
            label: `Diapositive ${slideIndex + 1} · Zone ${zoneIndex}`,
            text,
            page: slideIndex + 1,
            align,
            box,
            heading: isBold || (Number.isFinite(fontSize) && fontSize >= 22),
            fontSize: Number.isFinite(fontSize) && fontSize > 0 ? fontSize : undefined,
            color,
            fill,
          });
        }
      }

      // 2. Graphic frames (p:graphicFrame -> a:tbl or c:chart)
      const frames = Array.from(doc.getElementsByTagName("p:graphicFrame"));
      for (const frame of frames) {
        const tbl = frame.getElementsByTagName("a:tbl")[0] || frame.getElementsByTagName("tbl")[0];
        const chartRef =
          frame.getElementsByTagName("c:chart")[0] || frame.getElementsByTagName("chart")[0];

        const transform =
          frame.getElementsByTagName("p:xfrm")[0] || frame.getElementsByTagName("xfrm")[0];
        const offset =
          transform?.getElementsByTagName("a:off")[0] || transform?.getElementsByTagName("off")[0];
        const extent =
          transform?.getElementsByTagName("a:ext")[0] || transform?.getElementsByTagName("ext")[0];
        const hasBox = !!offset && !!extent;
        const rawLeft = (Number(offset?.getAttribute("x")) / slideWidth) * 100;
        const rawTop = (Number(offset?.getAttribute("y")) / slideHeight) * 100;
        const rawW = (Number(extent?.getAttribute("cx")) / slideWidth) * 100;
        const rawH = (Number(extent?.getAttribute("cy")) / slideHeight) * 100;
        const left = Math.max(0, Math.min(95, Number.isFinite(rawLeft) ? rawLeft : 5));
        const top = Math.max(0, Math.min(95, Number.isFinite(rawTop) ? rawTop : 20));
        const width = Math.max(5, Math.min(100 - left, Number.isFinite(rawW) ? rawW : 90));
        const height = Math.max(5, Math.min(100 - top, Number.isFinite(rawH) ? rawH : 65));
        const box = hasBox ? { left, top, width, height } : undefined;

        if (chartRef) {
          const rId =
            chartRef.getAttribute("r:id") ||
            chartRef.getAttribute("id") ||
            chartRef.getAttribute("r:embed");
          const lastSlash = entry.name.lastIndexOf("/");
          const relFile = `${entry.name.slice(0, lastSlash)}/_rels/${entry.name.slice(lastSlash + 1)}.rels`;
          const relEntry = entries.find((e) => e.name === relFile);
          let chartEntry: ZipEntry | undefined;
          if (relEntry && rId) {
            const relDoc = new DOMParser().parseFromString(
              new TextDecoder().decode(relEntry.bytes),
              "application/xml",
            );
            const rels = Array.from(relDoc.getElementsByTagName("Relationship"));
            const match = rels.find((r) => r.getAttribute("Id") === rId);
            const target = match?.getAttribute("Target");
            if (target) {
              const cleanTarget = target.replace(/^(\.\.\/)+/, "");
              chartEntry = entries.find(
                (e) =>
                  e.name === `ppt/${cleanTarget}` ||
                  e.name.endsWith(cleanTarget.split("/").pop() ?? ""),
              );
            }
          }
          if (!chartEntry) {
            const chartFiles = entries.filter((e) => /^ppt\/charts\/chart\d+\.xml$/.test(e.name));
            chartEntry = chartFiles[slideIndex] || chartFiles[0];
          }
          if (chartEntry) {
            const chartData = parsePptxChart(chartEntry);
            if (chartData) {
              zoneIndex += 1;
              blocks.push({
                file: entry.name,
                index: -(blocks.length + 1),
                label: chartData.title || `Diapositive ${slideIndex + 1} · Graphique`,
                text: chartData.title || "Graphique",
                page: slideIndex + 1,
                box: box || { left: 5, top: 20, width: 90, height: 65 },
                chart: chartData,
              });
              continue;
            }
          }
        }

        if (tbl) {
          const trs = Array.from(tbl.getElementsByTagName("a:tr"));
          const rows: string[][] = [];
          for (const tr of trs) {
            const tcs = Array.from(tr.getElementsByTagName("a:tc"));
            const rowVals = tcs.map((tc) =>
              Array.from(tc.getElementsByTagName("a:t"))
                .map((t) => t.textContent ?? "")
                .join("")
                .trim(),
            );
            if (rowVals.some((v) => v.length > 0)) {
              rows.push(rowVals);
            }
          }

          if (rows.length > 0) {
            zoneIndex += 1;
            blocks.push({
              file: entry.name,
              index: -(blocks.length + 1),
              label: `Diapositive ${slideIndex + 1} · Tableau`,
              text: rows.map((r) => r.join(" | ")).join("\n"),
              page: slideIndex + 1,
              box,
              table: {
                headers: rows[0] || [],
                rows: rows.slice(1),
              },
            });
          }
        }
      }
    }
  }
  return blocks;
}

function officeImages(entries: ZipEntry[], kind: "docx" | "pptx"): ReadingImage[] {
  const sourceFiles =
    kind === "docx"
      ? entries.filter((entry) => entry.name === "word/document.xml")
      : entries
          .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name))
          .sort((a, b) => Number(a.name.match(/\d+/)?.[0]) - Number(b.name.match(/\d+/)?.[0]));
  const images: ReadingImage[] = [];
  const fileMap = new Map(entries.map((entry) => [entry.name, entry]));
  for (const [slideIndex, source] of sourceFiles.entries()) {
    const lastSlash = source.name.lastIndexOf("/");
    const relationshipFile = `${source.name.slice(0, lastSlash)}/_rels/${source.name.slice(lastSlash + 1)}.rels`;
    const relationshipEntry = fileMap.get(relationshipFile);
    if (!relationshipEntry) continue;
    const relations = new DOMParser().parseFromString(
      new TextDecoder().decode(relationshipEntry.bytes),
      "application/xml",
    );
    const targets = new Map(
      [...relations.getElementsByTagName("Relationship")].map((node) => [
        node.getAttribute("Id"),
        node.getAttribute("Target"),
      ]),
    );
    const document = new DOMParser().parseFromString(
      new TextDecoder().decode(source.bytes),
      "application/xml",
    );
    const shapes = [...document.getElementsByTagName(kind === "docx" ? "w:drawing" : "p:pic")];
    for (const shape of shapes) {
      const id = shape.getElementsByTagName("a:blip")[0]?.getAttribute("r:embed");
      const target = targets.get(id ?? null);
      if (!target) continue;
      const resolved = new URL(target, `https://office.local/${source.name}`);
      if (resolved.host !== "office.local") continue;
      const media = fileMap.get(decodeURIComponent(resolved.pathname.slice(1)));
      if (!media || media.bytes.length > 10_000_000) continue;
      const extension = media.name.split(".").at(-1)?.toLowerCase();
      const mime =
        extension === "png"
          ? "image/png"
          : extension === "jpg" || extension === "jpeg"
            ? "image/jpeg"
            : extension === "gif"
              ? "image/gif"
              : extension === "webp"
                ? "image/webp"
                : null;
      if (!mime) continue;
      let binary = "";
      for (let offset = 0; offset < media.bytes.length; offset += 16_384) {
        binary += String.fromCharCode(...media.bytes.subarray(offset, offset + 16_384));
      }
      const transform = shape.getElementsByTagName("a:xfrm")[0];
      const position = transform?.getElementsByTagName("a:off")[0];
      const extent = transform?.getElementsByTagName("a:ext")[0];
      images.push({
        page: kind === "pptx" ? slideIndex + 1 : 1,
        src: `data:${mime};base64,${btoa(binary)}`,
        box:
          position && extent
            ? {
                left: (Number(position.getAttribute("x")) / 12_192_000) * 100,
                top: (Number(position.getAttribute("y")) / 6_858_000) * 100,
                width: (Number(extent.getAttribute("cx")) / 12_192_000) * 100,
                height: (Number(extent.getAttribute("cy")) / 6_858_000) * 100,
              }
            : undefined,
      });
    }
  }
  return images;
}

function ensureDocxNumbering(entries: ZipEntry[], listTypes: Set<"bullet" | "number">) {
  const result = entries.map((entry) => ({ ...entry }));
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const getDocument = (name: string, fallback: string) => {
    const entry = result.find((item) => item.name === name);
    return new DOMParser().parseFromString(
      entry ? decoder.decode(entry.bytes) : fallback,
      "application/xml",
    );
  };
  const save = (name: string, doc: Document) => {
    const bytes = encoder.encode(new XMLSerializer().serializeToString(doc));
    const entry = result.find((item) => item.name === name);
    if (entry) entry.bytes = bytes;
    else result.push({ name, bytes });
  };
  const doc = getDocument("word/numbering.xml", `<w:numbering xmlns:w="${WORD_NS}"/>`);
  const root = doc.documentElement;
  const ids = new Map<"bullet" | "number", string>();
  for (const [id, format] of docxNumberingFormats(result)) {
    if (!ids.has(format)) ids.set(format, id);
  }
  let abstractId = Math.max(
    -1,
    ...Array.from(
      root.getElementsByTagName("w:abstractNum"),
      (node) => Number(node.getAttribute("w:abstractNumId")) || 0,
    ),
  );
  let numId = Math.max(
    0,
    ...Array.from(
      root.getElementsByTagName("w:num"),
      (node) => Number(node.getAttribute("w:numId")) || 0,
    ),
  );
  const node = (name: string, val?: string) => {
    const element = doc.createElementNS(WORD_NS, name);
    if (val !== undefined) element.setAttributeNS(WORD_NS, "w:val", val);
    return element;
  };
  for (const format of listTypes) {
    if (ids.has(format)) continue;
    abstractId += 1;
    numId += 1;
    const abstract = root.insertBefore(
      node("w:abstractNum"),
      root.getElementsByTagName("w:num")[0] ?? null,
    );
    abstract.setAttributeNS(WORD_NS, "w:abstractNumId", String(abstractId));
    const level = abstract.appendChild(node("w:lvl"));
    level.setAttributeNS(WORD_NS, "w:ilvl", "0");
    level.appendChild(node("w:start", "1"));
    level.appendChild(node("w:numFmt", format === "bullet" ? "bullet" : "decimal"));
    level.appendChild(node("w:lvlText", format === "bullet" ? "•" : "%1."));
    level.appendChild(node("w:lvlJc", "left"));
    const num = root.appendChild(node("w:num"));
    num.setAttributeNS(WORD_NS, "w:numId", String(numId));
    num.appendChild(node("w:abstractNumId", String(abstractId)));
    ids.set(format, String(numId));
  }
  save("word/numbering.xml", doc);

  const rels = getDocument(
    "word/_rels/document.xml.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>',
  );
  const relRoot = rels.documentElement;
  const numberingType =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering";
  if (
    !Array.from(relRoot.getElementsByTagName("Relationship")).some(
      (rel) => rel.getAttribute("Type") === numberingType,
    )
  ) {
    const used = new Set(
      Array.from(relRoot.getElementsByTagName("Relationship"), (rel) => rel.getAttribute("Id")),
    );
    let id = 1;
    while (used.has(`rId${id}`)) id += 1;
    const rel = relRoot.appendChild(rels.createElementNS(relRoot.namespaceURI, "Relationship"));
    rel.setAttribute("Id", `rId${id}`);
    rel.setAttribute("Type", numberingType);
    rel.setAttribute("Target", "numbering.xml");
  }
  save("word/_rels/document.xml.rels", rels);

  const types = getDocument(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  );
  const typesRoot = types.documentElement;
  if (
    !Array.from(typesRoot.getElementsByTagName("Override")).some(
      (item) => item.getAttribute("PartName") === "/word/numbering.xml",
    )
  ) {
    const override = typesRoot.appendChild(
      types.createElementNS(typesRoot.namespaceURI, "Override"),
    );
    override.setAttribute("PartName", "/word/numbering.xml");
    override.setAttribute(
      "ContentType",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml",
    );
  }
  save("[Content_Types].xml", types);
  return { entries: result, ids };
}

function updateXml(
  entries: ZipEntry[],
  blocks: TextBlock[],
  kind: "docx" | "pptx",
  deletedSlides = new Set<string>(),
  duplicateSources = new Map<string, string>(),
): ZipEntry[] {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const listTypes = new Set(blocks.flatMap((block) => (block.listType ? [block.listType] : [])));
  const numbering =
    kind === "docx" && listTypes.size
      ? ensureDocxNumbering(entries, listTypes)
      : { entries, ids: new Map<"bullet" | "number", string>() };
  const existingFormats = kind === "docx" ? docxNumberingFormats(entries) : new Map();
  const serialize = (entry: ZipEntry, doc: Document): ZipEntry => ({
    ...entry,
    bytes: encoder.encode(new XMLSerializer().serializeToString(doc)),
  });
  const setChild = (parent: Element, name: string, value: string | undefined) => {
    const existing = parent.getElementsByTagName(name)[0];
    if (value === undefined) {
      existing?.remove();
      return;
    }
    const node =
      existing ??
      parent.appendChild(
        parent.ownerDocument.createElementNS(
          parent.lookupNamespaceURI(name.split(":")[0] ?? "") || parent.namespaceURI,
          name,
        ),
      );
    if (value) node.setAttribute("w:val", value);
  };
  const textNode = (doc: Document, name: string, text: string) => {
    const node = doc.createElementNS(
      doc.documentElement.lookupNamespaceURI(name.split(":")[0] ?? "") ||
        doc.documentElement.namespaceURI,
      name,
    );
    node.textContent = text;
    return node;
  };
  const setList = (pPr: Element, block: TextBlock) => {
    const existing = pPr.getElementsByTagName("w:numPr")[0];
    const existingId = existing?.getElementsByTagName("w:numId")[0]?.getAttribute("w:val");
    if (!block.listType) {
      if (existingId && existingFormats.has(existingId)) existing?.remove();
      return;
    }
    if (existingId && existingFormats.get(existingId) === block.listType) return;
    const numPr = existing ?? pPr.appendChild(textNode(pPr.ownerDocument, "w:numPr", ""));
    const ilvl =
      numPr.getElementsByTagName("w:ilvl")[0] ??
      numPr.appendChild(textNode(pPr.ownerDocument, "w:ilvl", ""));
    ilvl.setAttribute("w:val", "0");
    const numId =
      numPr.getElementsByTagName("w:numId")[0] ??
      numPr.appendChild(textNode(pPr.ownerDocument, "w:numId", ""));
    numId.setAttribute("w:val", numbering.ids.get(block.listType) ?? "");
  };
  const updateText = (element: Element, block: TextBlock, textTag: string) => {
    let nodes = Array.from(element.getElementsByTagName(textTag));
    if (!nodes.length) {
      const run = textNode(element.ownerDocument, textTag === "w:t" ? "w:r" : "a:r", "");
      const paragraph =
        textTag === "w:t"
          ? element
          : (element.getElementsByTagName("a:p")[0] ??
            element.appendChild(textNode(element.ownerDocument, "a:p", "")));
      paragraph.appendChild(run);
      run.appendChild(textNode(element.ownerDocument, textTag, ""));
      nodes = Array.from(element.getElementsByTagName(textTag));
    }
    let offset = 0;
    nodes.forEach((node, index) => {
      const length = node.textContent?.length ?? 0;
      node.textContent =
        index === nodes.length - 1
          ? block.text.slice(offset)
          : block.text.slice(offset, offset + length);
      if (textTag === "w:t") node.setAttribute("xml:space", "preserve");
      offset += length;
    });
  };
  const appendShape = (doc: Document, parent: Element, block: TextBlock, index: number) => {
    const shape = parent.appendChild(textNode(doc, "p:sp", ""));
    const nv = shape.appendChild(textNode(doc, "p:nvSpPr", ""));
    nv.appendChild(textNode(doc, "p:cNvPr", "")).setAttribute("id", String(index + 2));
    nv.appendChild(textNode(doc, "p:cNvSpPr", ""));
    nv.appendChild(textNode(doc, "p:nvPr", ""));
    const shapeProps = shape.appendChild(textNode(doc, "p:spPr", ""));
    if (block.box) {
      const xfrm = shapeProps.appendChild(textNode(doc, "a:xfrm", ""));
      const offset = xfrm.appendChild(textNode(doc, "a:off", ""));
      offset.setAttribute("x", String(Math.round(block.box.left * 121_920)));
      offset.setAttribute("y", String(Math.round(block.box.top * 68_580)));
      const extent = xfrm.appendChild(textNode(doc, "a:ext", ""));
      extent.setAttribute("cx", String(Math.round(block.box.width * 121_920)));
      extent.setAttribute("cy", String(Math.round(block.box.height * 68_580)));
    }
    const body = shape.appendChild(textNode(doc, "p:txBody", ""));
    body.appendChild(textNode(doc, "a:bodyPr", ""));
    body.appendChild(textNode(doc, "a:lstStyle", ""));
    body
      .appendChild(textNode(doc, "a:p", ""))
      .appendChild(textNode(doc, "a:r", ""))
      .appendChild(textNode(doc, "a:t", block.text));
  };
  const edited = numbering.entries
    .filter((entry) => !deletedSlides.has(entry.name))
    .map((entry) => {
      const edits = blocks.filter((block) => block.file === entry.name && !block.chart);
      if (!edits.length && kind !== "docx") return entry;
      if (kind === "docx" && entry.name !== "word/document.xml") return entry;
      if (kind === "pptx" && !/^ppt\/slides\/slide\d+\.xml$/.test(entry.name)) return entry;
      const doc = new DOMParser().parseFromString(decoder.decode(entry.bytes), "application/xml");
      if (kind === "docx") {
        const body = doc.getElementsByTagName("w:body")[0] ?? doc.documentElement;
        const paragraphs = Array.from(body.children).filter((node) => node.tagName === "w:p");
        const tables = Array.from(body.children).filter((node) => node.tagName === "w:tbl");
        paragraphs.forEach((paragraph, index) => {
          const block = edits.find((item) => !item.table && item.index === index);
          if (!block) {
            paragraph.remove();
            return;
          }
          updateText(paragraph, block, "w:t");
          let pPr = paragraph.getElementsByTagName("w:pPr")[0];
          if (!pPr) {
            pPr = textNode(doc, "w:pPr", "");
            paragraph.insertBefore(pPr, paragraph.firstChild);
          }
          const style = block.heading ? "Heading1" : undefined;
          setChild(pPr, "w:pStyle", style);
          setList(pPr, block);
          const jc =
            pPr.getElementsByTagName("w:jc")[0] ?? pPr.appendChild(textNode(doc, "w:jc", ""));
          jc.setAttribute("w:val", block.align ?? "left");
          const run = paragraph.getElementsByTagName("w:r")[0];
          if (run) {
            let rPr = run.getElementsByTagName("w:rPr")[0];
            if (!rPr) {
              rPr = textNode(doc, "w:rPr", "");
              run.insertBefore(rPr, run.firstChild);
            }
            for (const [property, tag] of [
              ["bold", "w:b"],
              ["italic", "w:i"],
              ["underline", "w:u"],
              ["strikethrough", "w:strike"],
            ] as const) {
              setChild(
                rPr,
                tag,
                block[property] ? (property === "underline" ? "single" : "") : undefined,
              );
            }
            setChild(rPr, "w:color", block.color?.replace("#", ""));
            const shd = pPr.getElementsByTagName("w:shd")[0];
            if (block.fill)
              (shd ?? pPr.appendChild(textNode(doc, "w:shd", ""))).setAttribute(
                "w:fill",
                block.fill.replace("#", ""),
              );
            else shd?.remove();
          }
        });
        tables.forEach((table, index) => {
          const chunks = edits.filter((item) => item.table && item.index === -(index + 1));
          if (!chunks.length) {
            table.remove();
            return;
          }
          const rows = [
            chunks[0]?.table?.headers ?? [],
            ...chunks.flatMap((item) => item.table?.rows ?? []),
          ];
          Array.from(table.getElementsByTagName("w:tr")).forEach((row) => {
            row.remove();
          });
          for (const row of rows) {
            const tr = table.appendChild(textNode(doc, "w:tr", ""));
            for (const value of row) {
              const tc = tr.appendChild(textNode(doc, "w:tc", ""));
              const p = tc.appendChild(textNode(doc, "w:p", ""));
              p.appendChild(textNode(doc, "w:r", "")).appendChild(textNode(doc, "w:t", value));
            }
          }
        });
        for (const block of edits.filter((item) =>
          item.table ? item.index >= 0 : item.index < 0 || item.index >= paragraphs.length,
        )) {
          if (block.table) {
            const table = body.appendChild(textNode(doc, "w:tbl", ""));
            for (const row of [block.table.headers, ...block.table.rows]) {
              const tr = table.appendChild(textNode(doc, "w:tr", ""));
              for (const value of row)
                tr.appendChild(textNode(doc, "w:tc", ""))
                  .appendChild(textNode(doc, "w:p", ""))
                  .appendChild(textNode(doc, "w:r", ""))
                  .appendChild(textNode(doc, "w:t", value));
            }
          } else {
            const p = body.appendChild(textNode(doc, "w:p", ""));
            p.appendChild(textNode(doc, "w:r", "")).appendChild(textNode(doc, "w:t", block.text));
            if (block.heading || block.listType) {
              const pPr = p.insertBefore(textNode(doc, "w:pPr", ""), p.firstChild);
              if (block.heading)
                pPr.appendChild(textNode(doc, "w:pStyle", "")).setAttribute("w:val", "Heading1");
              setList(pPr, block);
            }
          }
        }
      } else {
        const shapes = Array.from(doc.getElementsByTagName("p:sp"));
        shapes.forEach((shape, index) => {
          const block = edits.find((item) => !item.table && item.index === index);
          if (block) updateText(shape, block, "a:t");
          else if (shape.getElementsByTagName("a:t").length) shape.remove();
        });
        const parent = doc.getElementsByTagName("p:spTree")[0] ?? doc.documentElement;
        edits
          .filter((item) => !item.table && item.index >= shapes.length)
          .forEach((block, index) => {
            appendShape(doc, parent, block, shapes.length + index);
          });
      }
      return serialize(entry, doc);
    });
  if (kind === "docx") return edited;
  const slides = edited.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
  for (const name of new Set(
    blocks.map((block) => block.file).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)),
  )) {
    if (slides.some((slide) => slide.name === name)) continue;
    const slideBlocks = blocks.filter(
      (block) => block.file === name && !block.table && !block.chart,
    );
    const sourceName = duplicateSources.get(name);
    const source = sourceName ? edited.find((entry) => entry.name === sourceName) : undefined;
    const doc = new DOMParser().parseFromString(
      source
        ? decoder.decode(source.bytes)
        : '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree/></p:cSld></p:sld>',
      "application/xml",
    );
    const tree = doc.getElementsByTagName("p:spTree")[0] ?? doc.documentElement;
    const shapes = Array.from(doc.getElementsByTagName("p:sp"));
    shapes.forEach((shape, index) => {
      const block = slideBlocks[index];
      if (block) updateText(shape, block, "a:t");
      else if (shape.getElementsByTagName("a:t").length) shape.remove();
    });
    slideBlocks.slice(shapes.length).forEach((block, index) => {
      appendShape(doc, tree, block, shapes.length + index);
    });
    const slide = serialize({ name, bytes: new Uint8Array() }, doc);
    edited.push(slide);
    slides.push(slide);
    if (sourceName) {
      const relationshipSource = `${sourceName.replace("/slides/", "/slides/_rels/")}.rels`;
      const relationship = entries.find((entry) => entry.name === relationshipSource);
      if (relationship)
        edited.push({
          name: `${name.replace("/slides/", "/slides/_rels/")}.rels`,
          bytes: relationship.bytes,
        });
    }
  }
  const presentation = edited.find((entry) => entry.name === "ppt/presentation.xml");
  const relationships = edited.find((entry) => entry.name === "ppt/_rels/presentation.xml.rels");
  const contentTypes = edited.find((entry) => entry.name === "[Content_Types].xml");
  const originalSlides = entries.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name));
  if (
    slides.map((slide) => slide.name).join("|") !==
      originalSlides.map((slide) => slide.name).join("|") &&
    (!presentation || !relationships || !contentTypes)
  ) {
    throw new Error(
      "La structure de cette présentation ne permet pas de modifier les diapositives.",
    );
  }
  if (presentation && relationships && contentTypes) {
    const relDoc = new DOMParser().parseFromString(
      decoder.decode(relationships.bytes),
      "application/xml",
    );
    const presDoc = new DOMParser().parseFromString(
      decoder.decode(presentation.bytes),
      "application/xml",
    );
    const typesDoc = new DOMParser().parseFromString(
      decoder.decode(contentTypes.bytes),
      "application/xml",
    );
    const relRoot = relDoc.documentElement;
    const slideList =
      presDoc.getElementsByTagName("p:sldIdLst")[0] ??
      presDoc.documentElement.appendChild(textNode(presDoc, "p:sldIdLst", ""));
    const typeRoot = typesDoc.documentElement;
    Array.from(relRoot.getElementsByTagName("Relationship"))
      .filter((node) => node.getAttribute("Type")?.endsWith("/slide"))
      .forEach((node) => {
        node.remove();
      });
    Array.from(slideList.getElementsByTagName("p:sldId")).forEach((node) => {
      node.remove();
    });
    Array.from(typeRoot.getElementsByTagName("Override"))
      .filter((node) => node.getAttribute("PartName")?.startsWith("/ppt/slides/slide"))
      .forEach((node) => {
        node.remove();
      });
    slides.forEach((slide, index) => {
      const id = `rIdOffice${index + 1}`;
      const rel = relDoc.createElementNS(relRoot.namespaceURI, "Relationship");
      rel.setAttribute("Id", id);
      rel.setAttribute(
        "Type",
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",
      );
      rel.setAttribute("Target", slide.name.replace("ppt/", ""));
      relRoot.appendChild(rel);
      const slideId = textNode(presDoc, "p:sldId", "");
      slideId.setAttribute("id", String(256 + index));
      slideId.setAttribute("r:id", id);
      slideList.appendChild(slideId);
      const override = typesDoc.createElementNS(typeRoot.namespaceURI, "Override");
      override.setAttribute("PartName", `/${slide.name}`);
      override.setAttribute(
        "ContentType",
        "application/vnd.openxmlformats-officedocument.presentationml.slide+xml",
      );
      typeRoot.appendChild(override);
    });
    for (const [entry, doc] of [
      [presentation, presDoc],
      [relationships, relDoc],
      [contentTypes, typesDoc],
    ] as const)
      entry.bytes = serialize(entry, doc).bytes;
  }
  return edited;
}

const KNOWN_STATUSES = [
  {
    key: "succes",
    label: "Succès / Réussie",
    color: "bg-emerald-500",
    match: ["succès", "succes", "réussie", "reussie", "success"],
  },
  {
    key: "echec",
    label: "Échec / Refusé",
    color: "bg-rose-500",
    match: ["échec", "echec", "refusé", "refuse", "declined", "failed"],
  },
  {
    key: "instance",
    label: "Instance / En attente",
    color: "bg-amber-500",
    match: ["instance", "en cours", "en attente", "pending"],
  },
  {
    key: "annulation",
    label: "Annulation",
    color: "bg-purple-500",
    match: ["annulation", "refund", "remboursement"],
  },
] as const;

function getStatusBadge(
  val: string,
): { label: string; bg: string; text: string; dot: string } | null {
  const clean = val.toLowerCase().trim();
  for (const s of KNOWN_STATUSES) {
    if (s.match.some((m) => clean === m || clean.startsWith(m))) {
      if (s.key === "succes")
        return {
          label: val,
          bg: "bg-emerald-100 dark:bg-emerald-950/60",
          text: "text-emerald-800 dark:text-emerald-300",
          dot: "bg-emerald-500",
        };
      if (s.key === "echec")
        return {
          label: val,
          bg: "bg-rose-100 dark:bg-rose-950/60",
          text: "text-rose-800 dark:text-rose-300",
          dot: "bg-rose-500",
        };
      if (s.key === "instance")
        return {
          label: val,
          bg: "bg-amber-100 dark:bg-amber-950/60",
          text: "text-amber-800 dark:text-amber-300",
          dot: "bg-amber-500",
        };
      if (s.key === "annulation")
        return {
          label: val,
          bg: "bg-purple-100 dark:bg-purple-950/60",
          text: "text-purple-800 dark:text-purple-300",
          dot: "bg-purple-500",
        };
    }
  }
  return null;
}

/** Unit signal of a value cell, used to detect metric (KPI) sheets. */
function valueUnitSignal(value: string): string {
  const text = value.trim();
  if (/%$/.test(text)) return "pct";
  if (/tnd|\bdt\b|€|\$|£/i.test(text)) return "money";
  if (/\bms\b|\bs\b/i.test(text) && /\d/.test(text)) return "time";
  return "plain";
}

function isNumericish(value: string): boolean {
  const text = value.trim();
  return text !== "" && /^[\d\s.,+-]+$/.test(text) && /\d/.test(text);
}

/**
 * A metric sheet is a 2-column key/value table (Métrique × Valeur) whose value
 * column mixes units (counts, %, TND, ms). Plotting it as one bar series is
 * meaningless, so it renders as KPI scorecards instead of a chart.
 */
export function isMetricSheet(headers: string[], rows: string[][]): boolean {
  if (headers.length !== 2 || rows.length < 2) return false;
  const numericFirst = rows.filter((r) => isNumericish(r[0] ?? "")).length;
  if (numericFirst > rows.length / 2) return false;
  return new Set(rows.map((r) => valueUnitSignal(r[1] ?? ""))).size >= 2;
}

export type KpiToneId =
  | "volume"
  | "success"
  | "danger"
  | "warning"
  | "refund"
  | "info"
  | "money"
  | "time"
  | "neutral";

const KPI_TONES: Record<KpiToneId, { color: string; icon: typeof Zap }> = {
  volume: { color: "#6366f1", icon: Zap },
  success: { color: "#10b981", icon: CheckCircle2 },
  danger: { color: "#ef4444", icon: XCircle },
  warning: { color: "#f59e0b", icon: Clock },
  refund: { color: "#8b5cf6", icon: RefreshCw },
  info: { color: "#3b82f6", icon: CheckCircle2 },
  money: { color: "#14b8a6", icon: Banknote },
  time: { color: "#06b6d4", icon: Timer },
  neutral: { color: "#64748b", icon: Activity },
};

/** Accent-insensitive lowercase for French metric labels. */
function normalizeFrLabel(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Pick the overview-style semantic tone for one metric row. */
export function classifyKpiTone(label: string, value: string): KpiToneId {
  const text = normalizeFrLabel(label);
  const hasPct = /%$/.test(value.trim()) || text.includes("taux") || text.includes("pourcent");
  if (hasPct) return "success";
  if (/montant|tnd|revenue|chiffre|panier/.test(text)) return "money";
  if (/echec|refus|declin|fail|erreur/.test(text)) return "danger";
  if (/instance|attente|pending|hold|doute/.test(text)) return "warning";
  if (/annul|rembours|refund/.test(text)) return "refund";
  if (/confirm|soumis|abonn|client|unique/.test(text)) return "info";
  if (/temps|duree|delai|traitement|vitesse/.test(text)) return "time";
  if (/reussi|succes/.test(text)) return "success";
  if (/transaction|volume|total|nombre|compte|trafic/.test(text)) return "volume";
  return "neutral";
}

/**
 * Display value for a KPI card. Keeps the original cell text, appending the
 * parenthesised unit from the label when the value carries none
 * ("10 649 067,000" + "(TND)" → "10 649 067,000 TND").
 */
export function kpiDisplayValue(label: string, value: string): string {
  const clean = value.trim();
  if (!clean) return "—";
  const unit = /\(([^)]+)\)/.exec(label)?.[1]?.trim() ?? "";
  if (!unit) return clean;
  if (/[%€$£]|tnd|\bdt\b|\bms\b|\bs\b/i.test(clean)) return clean;
  return `${clean} ${unit}`;
}

interface SheetKpi {
  label: string;
  value: string;
  tone: KpiToneId;
}

export default function OfficeFileEditor({
  file,
  hasSourceParams,
  onSwitchToParams,
  onDirtyChange,
}: {
  file: OfficeFile;
  hasSourceParams?: boolean;
  onSwitchToParams?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const windowContext = useWindowContext();
  const isActiveWindow = useDesktopStore((state) => {
    if (!windowContext) return true;
    const frontmost = state.windows
      .filter((item) => !item.minimized)
      .reduce<(typeof state.windows)[number] | null>(
        (current, item) => (!current || item.z > current.z ? item : current),
        null,
      );
    return frontmost?.id === windowContext.windowId;
  });
  const updateDesktopFileContent = useDesktopStore((state) => state.updateDesktopFileContent);
  const addDesktopFileVersion = useDesktopStore((state) => state.addDesktopFileVersion);
  const restoreDesktopFileVersion = useDesktopStore((state) => state.restoreDesktopFileVersion);
  const desktopFile = useDesktopStore((state) =>
    file.id
      ? state.desktopFiles.find((f) => f.id === file.id)
      : file.name
        ? state.desktopFiles.find((f) => f.name === file.name)
        : undefined,
  );
  const targetFileId = desktopFile?.id ?? file.id;
  const versions = desktopFile?.versionHistory ?? [];
  const activeDataUrl = desktopFile?.dataUrl ?? file.dataUrl;
  const canEdit = Boolean(file.path || (file.id && (file.dataUrl || activeDataUrl)));
  const [workbook, setWorkbook] = useState<import("exceljs").Workbook | null>(null);
  const [entries, setEntries] = useState<ZipEntry[] | null>(null);
  const [blocks, setBlocks] = useState<TextBlock[]>([]);
  const [deletedSlides, setDeletedSlides] = useState<Set<string>>(new Set());
  const [duplicateSources, setDuplicateSources] = useState<Map<string, string>>(new Map());
  const [images, setImages] = useState<ReadingImage[]>([]);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const onDirtyChangeRef = useRef(onDirtyChange);
  onDirtyChangeRef.current = onDirtyChange;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [sheetPages, setSheetPages] = useState<Record<number, { row: number; column: number }>>({});
  const [sheetZoom, setSheetZoom] = useState(100);
  const [aspectRatio, setAspectRatio] = useState<string | undefined>(undefined);
  const [activeCell, setActiveCell] = useState<{
    sheetName: string;
    address: string;
    value: string;
  } | null>(null);
  const editRevision = useRef(0);
  const [activeSheetId, setActiveSheetId] = useState<number | null>(null);
  const [showAllSheets, setShowAllSheets] = useState(false);
  const [showSheetChart, setShowSheetChart] = useState(false);
  const [showRibbon, setShowRibbon] = useState(true);
  const [sheetChartType, setSheetChartType] = useState<"bar" | "line" | "doughnut">("bar");
  const [activeRibbonTab, setActiveRibbonTab] = useState<
    "accueil" | "insertion" | "formules" | "donnees" | "telecom" | "affichage"
  >("accueil");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [canalFilter, setCanalFilter] = useState<string | null>(null);
  const [highlightStatuses, setHighlightStatuses] = useState(true);
  const [sort, setSort] = useState<{
    sheetId: number;
    column: number;
    direction: "asc" | "desc";
  } | null>(null);

  // ── Excel 1, 2, 3 (Freeze, Column Filter, Cell Style) ──
  const [freezeHeader, setFreezeHeader] = useState(true);
  const [columnFilter, setColumnFilter] = useState<{ column: number; query: string } | null>(null);

  // ── Column Selection & Statistics / Auto-fit ──
  const [selectedColumn, setSelectedColumn] = useState<number | null>(null);
  const [columnWidths, setColumnWidths] = useState<Record<number, number>>({});

  const selectedColumnStats = useMemo(() => {
    if (!selectedColumn || !workbook) return null;
    const currentSheet = workbook.worksheets.find(
      (s) => s.id === (activeSheetId ?? workbook.worksheets[0]?.id),
    );
    if (!currentSheet) return null;

    let count = 0;
    let numericCount = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    const colLetter = columnName(selectedColumn);
    const rowCount = currentSheet.rowCount;

    for (let r = 1; r <= rowCount; r++) {
      const cell = currentSheet.getRow(r).getCell(selectedColumn);
      const val = cell.value;
      if (val !== null && val !== undefined && val !== "") {
        count++;
        let numVal: number | null = null;
        if (typeof val === "number") {
          numVal = val;
        } else if (typeof val === "string" && val.trim() !== "" && !Number.isNaN(Number(val))) {
          numVal = Number(val);
        } else if (
          typeof val === "object" &&
          val != null &&
          "result" in val &&
          typeof val.result === "number"
        ) {
          numVal = val.result;
        }
        if (numVal !== null) {
          numericCount++;
          sum += numVal;
          if (numVal < min) min = numVal;
          if (numVal > max) max = numVal;
        }
      }
    }

    const avg = numericCount > 0 ? sum / numericCount : 0;
    return {
      colLetter,
      colIndex: selectedColumn,
      count,
      numericCount,
      sum: numericCount > 0 ? sum : null,
      avg: numericCount > 0 ? avg : null,
      min: numericCount > 0 && min !== Infinity ? min : null,
      max: numericCount > 0 && max !== -Infinity ? max : null,
    };
  }, [selectedColumn, workbook, activeSheetId]);

  const autoFitColumns = () => {
    if (!workbook) return;
    const currentSheet = workbook.worksheets.find(
      (s) => s.id === (activeSheetId ?? workbook.worksheets[0]?.id),
    );
    if (!currentSheet) return;

    const newWidths: Record<number, number> = {};
    const colCount = Math.max(currentSheet.columnCount, 10);
    const rowCount = Math.min(currentSheet.rowCount, 500);

    for (let c = 1; c <= colCount; c++) {
      let maxLen = columnName(c).length;
      for (let r = 1; r <= rowCount; r++) {
        const cell = currentSheet.getRow(r).getCell(c);
        const val = cellInputValue(cell);
        if (val && val.length > maxLen) {
          maxLen = val.length;
        }
      }
      newWidths[c] = Math.min(360, Math.max(72, maxLen * 9 + 28));
    }
    setColumnWidths((prev) => ({ ...prev, ...newWidths }));
  };

  // ── Cell Comments & Annotations ──
  const commentsStorageKey = `data-navigator:excel-comments:${file.path || file.name}`;
  const [cellComments, setCellComments] = useState<CellComment[]>(() => {
    try {
      const raw = localStorage.getItem(`data-navigator:excel-comments:${file.path || file.name}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showCommentsDrawer, setShowCommentsDrawer] = useState(false);
  const [newCommentText, setNewCommentText] = useState("");
  const [commentsFilter, setCommentsFilter] = useState<"all" | "active" | "resolved">("all");

  const saveComments = (updater: (prev: CellComment[]) => CellComment[]) => {
    setCellComments((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(commentsStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleAddComment = (text: string) => {
    if (!text.trim() || !activeCell) return;
    const newComment: CellComment = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sheetName: activeCell.sheetName,
      address: activeCell.address,
      author: "Utilisateur",
      text: text.trim(),
      createdAt: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      resolved: false,
    };
    saveComments((prev) => [newComment, ...prev]);
    setNewCommentText("");
  };

  const handleToggleResolveComment = (id: string) => {
    saveComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c)));
  };

  const handleDeleteComment = (id: string) => {
    saveComments((prev) => prev.filter((c) => c.id !== id));
  };

  const filteredComments = useMemo(() => {
    return cellComments.filter((c) => {
      if (commentsFilter === "active") return !c.resolved;
      if (commentsFilter === "resolved") return !!c.resolved;
      return true;
    });
  }, [cellComments, commentsFilter]);

  // ── Excel Find & Replace (Ctrl+F / Ctrl+H) ──
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [entireCell, setEntireCell] = useState(false);
  const [activeFindIndex, setActiveFindIndex] = useState(0);
  const [replaceFeedback, setReplaceFeedback] = useState<string | null>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  const findMatches = useMemo(() => {
    if (!findQuery.trim() || !workbook) return [];
    const matches: Array<{
      sheetName: string;
      sheetId: number;
      address: string;
      row: number;
      col: number;
      value: string;
    }> = [];

    const sheetsToSearch = workbook.worksheets;
    for (const s of sheetsToSearch) {
      const rowCount = s.rowCount;
      const colCount = Math.min(s.columnCount, 30);
      for (let r = 1; r <= rowCount; r++) {
        const row = s.getRow(r);
        for (let c = 1; c <= colCount; c++) {
          const cell = row.getCell(c);
          const text = cellInputValue(cell);
          if (!text) continue;
          let isMatch = false;
          if (entireCell) {
            isMatch = matchCase
              ? text === findQuery
              : text.toLowerCase() === findQuery.toLowerCase();
          } else {
            isMatch = matchCase
              ? text.includes(findQuery)
              : text.toLowerCase().includes(findQuery.toLowerCase());
          }
          if (isMatch) {
            matches.push({
              sheetName: s.name,
              sheetId: s.id,
              address: cell.address,
              row: r,
              col: c,
              value: text,
            });
          }
        }
      }
    }
    return matches;
  }, [findQuery, matchCase, entireCell, workbook, revision]);

  const navigateToMatch = (index: number) => {
    if (findMatches.length === 0) return;
    const match = findMatches[index];
    if (!match) return;
    setActiveSheetId(match.sheetId);
    setActiveCell({
      sheetName: match.sheetName,
      address: match.address,
      value: match.value,
    });
  };

  const handleNextFind = () => {
    if (findMatches.length === 0) return;
    const nextIdx = (activeFindIndex + 1) % findMatches.length;
    setActiveFindIndex(nextIdx);
    navigateToMatch(nextIdx);
  };

  const handlePrevFind = () => {
    if (findMatches.length === 0) return;
    const prevIdx = (activeFindIndex - 1 + findMatches.length) % findMatches.length;
    setActiveFindIndex(prevIdx);
    navigateToMatch(prevIdx);
  };

  const handleReplaceCell = () => {
    if (!canEdit || findMatches.length === 0 || !workbook) return;
    const match = findMatches[activeFindIndex];
    if (!match) return;

    const targetSheet = workbook.worksheets.find((s) => s.id === match.sheetId);
    if (!targetSheet) return;
    const cell = targetSheet.getCell(match.address);
    const curVal = cellInputValue(cell);

    recordExcelUndo(cell, targetSheet.name);

    let newVal: string;
    if (entireCell) {
      newVal = replaceQuery;
    } else {
      if (matchCase) {
        newVal = curVal.replaceAll(findQuery, replaceQuery);
      } else {
        const regex = new RegExp(findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
        newVal = curVal.replace(regex, replaceQuery);
      }
    }

    setCellInput(cell, newVal, true);
    markDirty();
    setReplaceFeedback(`1 remplacement effectué dans ${match.address}`);
    setTimeout(() => setReplaceFeedback(null), 3000);
  };

  const handleReplaceAllCells = () => {
    if (!canEdit || findMatches.length === 0 || !workbook) return;
    let count = 0;

    for (const match of findMatches) {
      const targetSheet = workbook.worksheets.find((s) => s.id === match.sheetId);
      if (!targetSheet) continue;
      const cell = targetSheet.getCell(match.address);
      const curVal = cellInputValue(cell);

      recordExcelUndo(cell, targetSheet.name);

      let newVal: string;
      if (entireCell) {
        newVal = replaceQuery;
      } else {
        if (matchCase) {
          newVal = curVal.replaceAll(findQuery, replaceQuery);
        } else {
          const regex = new RegExp(findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
          newVal = curVal.replace(regex, replaceQuery);
        }
      }
      setCellInput(cell, newVal, true);
      count++;
    }

    markDirty();
    setReplaceFeedback(`${count} remplacements effectués`);
    setTimeout(() => setReplaceFeedback(null), 3000);
  };

  // ── Excel Conditional Formatting (Highlight Rules, Data Bars & Color Scales) ──
  const [showConditionalFormatting, setShowConditionalFormatting] = useState(false);
  const [conditionalRules, setConditionalRules] = useState<ConditionalFormattingRule[]>([]);
  const [cfRuleType, setCfRuleType] = useState<
    "greaterThan" | "lessThan" | "equalTo" | "textContains" | "colorScale"
  >("greaterThan");
  const [cfRuleValue, setCfRuleValue] = useState("0");
  const [cfStylePreset, setCfStylePreset] = useState<"green" | "red" | "yellow" | "blue">("green");

  const CF_STYLE_PRESETS: Record<
    "green" | "red" | "yellow" | "blue",
    { bg: string; color: string; label: string }
  > = {
    green: { bg: "#dcfce7", color: "#15803d", label: "Vert clair / texte vert foncé" },
    red: { bg: "#fee2e2", color: "#b91c1c", label: "Rouge clair / texte rouge foncé" },
    yellow: { bg: "#fef9c3", color: "#a16207", label: "Jaune clair / texte jaune foncé" },
    blue: { bg: "#dbeafe", color: "#1d4ed8", label: "Bleu clair / texte bleu foncé" },
  };

  const handleAddConditionalRule = () => {
    if (!currentActiveSheet) return;
    const preset = CF_STYLE_PRESETS[cfStylePreset];
    const newRule: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sheetName: currentActiveSheet.name,
      type: cfRuleType,
      value: cfRuleType === "colorScale" ? undefined : cfRuleValue,
      bg: preset.bg,
      color: preset.color,
      label:
        cfRuleType === "greaterThan"
          ? `> ${cfRuleValue}`
          : cfRuleType === "lessThan"
            ? `< ${cfRuleValue}`
            : cfRuleType === "equalTo"
              ? `= "${cfRuleValue}"`
              : cfRuleType === "textContains"
                ? `Contient "${cfRuleValue}"`
                : "Échelle 3 couleurs",
    };
    setConditionalRules((prev) => [...prev, newRule]);
  };

  const handleDeleteConditionalRule = (id: string) => {
    setConditionalRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleApplyPresetPositiveNegative = () => {
    if (!currentActiveSheet) return;
    const sheetName = currentActiveSheet.name;
    const rulePos: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-pos`,
      sheetName,
      type: "greaterThan",
      value: "0",
      bg: "#dcfce7",
      color: "#15803d",
      label: "> 0 (Positif)",
    };
    const ruleNeg: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-neg`,
      sheetName,
      type: "lessThan",
      value: "0",
      bg: "#fee2e2",
      color: "#b91c1c",
      label: "< 0 (Négatif)",
    };
    setConditionalRules((prev) => [
      ...prev.filter((r) => r.sheetName !== sheetName),
      rulePos,
      ruleNeg,
    ]);
  };

  const handleApplyPresetErrors = () => {
    if (!currentActiveSheet) return;
    const sheetName = currentActiveSheet.name;
    const ruleErr: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-err`,
      sheetName,
      type: "textContains",
      value: "ERR",
      bg: "#fee2e2",
      color: "#b91c1c",
      label: 'Contient "ERR"',
    };
    const ruleDcl: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-dcl`,
      sheetName,
      type: "textContains",
      value: "DCL",
      bg: "#fee2e2",
      color: "#b91c1c",
      label: 'Contient "DCL"',
    };
    setConditionalRules((prev) => [
      ...prev.filter((r) => r.sheetName !== sheetName),
      ruleErr,
      ruleDcl,
    ]);
  };

  const handleApplyPresetColorScale = () => {
    if (!currentActiveSheet) return;
    const sheetName = currentActiveSheet.name;
    const ruleScale: ConditionalFormattingRule = {
      id: `rule-${Date.now()}-scale`,
      sheetName,
      type: "colorScale",
      label: "Échelle 3 couleurs (Min-Méd-Max)",
    };
    setConditionalRules((prev) => [...prev.filter((r) => r.sheetName !== sheetName), ruleScale]);
  };

  const handleClearAllConditionalRules = () => {
    if (!currentActiveSheet) return;
    setConditionalRules((prev) => prev.filter((r) => r.sheetName !== currentActiveSheet.name));
  };

  const sheetMinMax = useMemo(() => {
    if (!workbook) return {};
    const result: Record<number, { min: number; max: number }> = {};
    for (const s of workbook.worksheets) {
      let min = Infinity;
      let max = -Infinity;
      s.eachRow((row) => {
        row.eachCell((cell) => {
          const val = cell.value;
          const num = typeof val === "number" ? val : Number(cellInputValue(cell));
          if (!Number.isNaN(num) && Number.isFinite(num)) {
            if (num < min) min = num;
            if (num > max) max = num;
          }
        });
      });
      if (min !== Infinity && max !== -Infinity) {
        result[s.id] = { min, max };
      }
    }
    return result;
  }, [workbook, revision]);

  // ── Lot D: Undo / Redo Stack ──
  const [undoStack, setUndoStack] = useState<
    Array<
      | { type: "word"; blocks: TextBlock[] }
      | {
          type: "powerpoint";
          blocks: TextBlock[];
          deletedSlides: Set<string>;
          duplicateSources: Map<string, string>;
        }
      | {
          type: "excel";
          sheetName: string;
          address: string;
          prevValue: unknown;
          prevNumFmt?: string;
          prevFont?: any;
          prevAlign?: any;
          prevFill?: any;
        }
    >
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<
      | { type: "word"; blocks: TextBlock[] }
      | {
          type: "powerpoint";
          blocks: TextBlock[];
          deletedSlides: Set<string>;
          duplicateSources: Map<string, string>;
        }
      | {
          type: "excel";
          sheetName: string;
          address: string;
          newValue: unknown;
          newNumFmt?: string;
          newFont?: any;
          newAlign?: any;
          newFill?: any;
        }
    >
  >([]);

  // ── Lot D: Moudir Copilot State ──
  const [showMoudir, setShowMoudir] = useState(false);
  const [moudirChatInput, setMoudirChatInput] = useState("");
  const [moudirMessages, setMoudirMessages] = useState<
    Array<{
      role: "assistant" | "user";
      text: string;
      actionLabel?: string;
      onAction?: () => void;
    }>
  >([
    {
      role: "assistant",
      text: "Bonjour ! Je suis Moudir, votre copilote bureautique. Je peux analyser vos données, vous assister dans vos formules Excel ou résumer et enrichir vos documents Word.",
    },
  ]);

  // ── Milestone 16: Version History State ──
  const [showHistory, setShowHistory] = useState(false);
  const [checkpointLabel, setCheckpointLabel] = useState("");

  const handleRestoreVersion = (versionId: string) => {
    if (!targetFileId) return;
    const ok = restoreDesktopFileVersion(targetFileId, versionId);
    if (ok) {
      setDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setRevision((r) => r + 1);
    }
  };

  const handleCreateCheckpoint = () => {
    if (!targetFileId) return;
    addDesktopFileVersion(targetFileId, checkpointLabel.trim() || undefined);
    setCheckpointLabel("");
  };

  useEffect(() => {
    onDirtyChangeRef.current?.(dirty);
  }, [dirty]);

  useEffect(() => () => onDirtyChangeRef.current?.(false), []);

  useEffect(() => {
    let active = true;
    setWorkbook(null);
    setEntries(null);
    setBlocks([]);
    setDeletedSlides(new Set());
    setDuplicateSources(new Map());
    setUndoStack([]);
    setRedoStack([]);
    setImages([]);
    setEditing(false);
    setSheetPages({});
    setSheetZoom(100);
    setAspectRatio(undefined);
    setActiveCell(null);
    setActiveSheetId(null);
    setShowAllSheets(false);
    setShowSheetChart(false);
    setShowRibbon(true);
    setSort(null);
    setStatusFilter(null);
    setCanalFilter(null);
    setDirty(false);
    setError(null);
    void readBytes(file.path, activeDataUrl)
      .then(async (bytes) => {
        if (file.kind === "xlsx" || file.kind === "csv") {
          const excelMod = await import("exceljs");
          const ExcelJS = (excelMod as any).default || excelMod;
          const next = new ExcelJS.Workbook();
          if (file.kind === "csv") {
            const text = new TextDecoder().decode(bytes);
            const Papa = (await import("papaparse")).default;
            const parsed = Papa.parse<string[]>(text, { skipEmptyLines: false });
            const sheet = next.addWorksheet(file.name.replace(/\.csv$/i, "") || "Données");
            for (const row of parsed.data) {
              sheet.addRow(row);
            }
          } else {
            await next.xlsx.load(bytes);
          }
          if (active) {
            setWorkbook(next);
            setActiveSheetId(next.worksheets[0]?.id ?? null);
          }
        } else {
          const next = await unzip(bytes);
          if (active) {
            setEntries(next);
            setBlocks(xmlBlocks(next, file.kind));
            setImages(officeImages(next, file.kind));
            if (file.kind === "pptx") {
              const presentation = next.find((entry) => entry.name === "ppt/presentation.xml");
              if (presentation) {
                const presentationXml = new DOMParser().parseFromString(
                  new TextDecoder().decode(presentation.bytes),
                  "application/xml",
                );
                const slideSize = presentationXml.getElementsByTagName("p:sldSz")[0];
                const cx = Number(slideSize?.getAttribute("cx"));
                const cy = Number(slideSize?.getAttribute("cy"));
                if (cx && cy) {
                  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
                  const div = gcd(cx, cy);
                  const w = cx / div;
                  const h = cy / div;
                  if (w <= 32 && h <= 32) {
                    setAspectRatio(`${w} / ${h}`);
                  } else {
                    const ratio = cx / cy;
                    if (Math.abs(ratio - 4 / 3) < 0.01) setAspectRatio("4 / 3");
                    else if (Math.abs(ratio - 16 / 9) < 0.01) setAspectRatio("16 / 9");
                    else setAspectRatio(`${cx} / ${cy}`);
                  }
                }
              }
            }
          }
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Lecture impossible.");
      });
    return () => {
      active = false;
    };
  }, [file.path, activeDataUrl, file.kind, file.name]);

  useEffect(() => {
    const preventLoss = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [dirty]);

  useEffect(() => {
    const onClose = (event: Event) => {
      const close = event as CustomEvent<{ windowId: string }>;
      if (!dirty || close.detail?.windowId !== windowContext?.windowId) return;
      if (!window.confirm("Abandonner les modifications non enregistrées ?"))
        close.preventDefault();
    };
    window.addEventListener("desktop:before-close-window", onClose);
    return () => window.removeEventListener("desktop:before-close-window", onClose);
  }, [dirty, windowContext?.windowId]);

  const downloadSavedCopy = () => {
    if (!file.dataUrl) return;
    const link = document.createElement("a");
    link.href = file.dataUrl;
    link.download = file.name;
    link.click();
  };

  async function save() {
    if (!canEdit || !dirty || saving) return;
    setSaving(true);
    setError(null);
    const currentRevision = editRevision.current;
    try {
      let bytes: ArrayBuffer;
      if (file.kind === "csv" && workbook) {
        const Papa = (await import("papaparse")).default;
        const sheet = workbook.worksheets[0];
        const rows: unknown[][] = [];
        if (sheet) {
          sheet.eachRow({ includeEmpty: false }, (row) => {
            const rowVals: unknown[] = [];
            row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
              rowVals[colNumber - 1] = cell.value ?? "";
            });
            rows.push(rowVals);
          });
        }
        const csvContent = Papa.unparse(rows);
        bytes = new TextEncoder().encode(csvContent).buffer;
      } else {
        const output = workbook
          ? await workbook.xlsx.writeBuffer()
          : zip(
              updateXml(
                entries ?? [],
                blocks,
                file.kind as "docx" | "pptx",
                deletedSlides,
                duplicateSources,
              ),
            );
        bytes = output instanceof ArrayBuffer ? output : new Uint8Array(output).buffer;
      }
      if (file.path) await writeLocalFile(file.path, bytes);
      else if (file.id)
        updateDesktopFileContent(
          file.id,
          bytesToDataUrl(new Uint8Array(bytes), file.kind),
          bytes.byteLength,
        );
      if (editRevision.current === currentRevision) setDirty(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const saveOnShortcut = (event: KeyboardEvent) => {
      if (
        !isActiveWindow ||
        !canEdit ||
        !dirty ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "s"
      )
        return;
      event.preventDefault();
      void save();
    };
    window.addEventListener("keydown", saveOnShortcut);
    return () => window.removeEventListener("keydown", saveOnShortcut);
  });

  useEffect(() => {
    const handleFindReplaceShortcut = (event: KeyboardEvent) => {
      if (!isActiveWindow) return;
      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "f" || event.key.toLowerCase() === "h") &&
        (file.kind === "xlsx" || file.kind === "csv")
      ) {
        event.preventDefault();
        setShowFindReplace(true);
        setTimeout(() => findInputRef.current?.focus(), 50);
      } else if (event.key === "Escape" && showFindReplace) {
        setShowFindReplace(false);
      }
    };
    window.addEventListener("keydown", handleFindReplaceShortcut);
    return () => window.removeEventListener("keydown", handleFindReplaceShortcut);
  }, [isActiveWindow, showFindReplace, file.kind]);

  const markDirty = () => {
    editRevision.current += 1;
    setRevision((n) => n + 1);
    setDirty(true);
  };
  const recordPowerPointUndo = () => {
    setUndoStack((prev) => [
      ...prev,
      {
        type: "powerpoint",
        blocks: [...blocks],
        deletedSlides: new Set(deletedSlides),
        duplicateSources: new Map(duplicateSources),
      },
    ]);
    setRedoStack([]);
  };
  const recordExcelUndo = (cell: any, sheetName: string) => {
    setUndoStack((prev) => [
      ...prev,
      {
        type: "excel",
        sheetName,
        address: cell.address,
        prevValue: cell.value,
        prevNumFmt: cell.numFmt,
        prevFont: cell.font ? { ...cell.font } : undefined,
        prevAlign: cell.alignment ? { ...cell.alignment } : undefined,
        prevFill: cell.fill ? JSON.parse(JSON.stringify(cell.fill)) : undefined,
      },
    ]);
    setRedoStack([]);
  };

  const applyFormula = (name: "SUM" | "AVERAGE" | "COUNT" | "MAX" | "MIN") => {
    if (!canEdit || file.kind === "csv" || !activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    if (!sheet) return;
    const cell = sheet.getCell(activeCell.address);
    const row = Number(activeCell.address.match(/\d+$/)?.[0]);
    if (row <= 1) return;
    const column = activeCell.address.match(/^[A-Z]+/)?.[0];
    if (!column) return;
    recordExcelUndo(cell, sheet.name);

    // Smart auto-range: scan upwards to detect contiguous numeric cells, avoiding headers
    let startRow = row - 1;
    while (startRow > 1) {
      const prevCell = sheet.getCell(`${column}${startRow - 1}`);
      const val = prevCell.value;
      const isNumeric =
        typeof val === "number" ||
        (typeof val === "string" && val.trim() !== "" && !Number.isNaN(Number(val))) ||
        (typeof val === "object" && val != null && "formula" in val);
      if (!isNumeric) {
        break;
      }
      startRow--;
    }

    const range = `${column}${startRow}:${column}${row - 1}`;
    const formula = `${name}(${range})`;
    cell.value = { formula };
    setActiveCell({ ...activeCell, value: `=${formula}` });
    markDirty();
  };
  const formatActiveCell = (format: string) => {
    if (!canEdit || file.kind === "csv" || !activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    const cell = sheet?.getCell(activeCell.address);
    if (!cell || !sheet) return;
    recordExcelUndo(cell, sheet.name);
    cell.numFmt = format;
    markDirty();
  };

  const toggleCellFont = (property: "bold" | "italic") => {
    if (!canEdit || file.kind === "csv" || !activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    const cell = sheet?.getCell(activeCell.address);
    if (!cell || !sheet) return;
    recordExcelUndo(cell, sheet.name);
    const curFont = cell.font || {};
    cell.font = { ...curFont, [property]: !curFont[property] };
    markDirty();
  };

  const setCellAlignment = (align: "left" | "center" | "right") => {
    if (!canEdit || file.kind === "csv" || !activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    const cell = sheet?.getCell(activeCell.address);
    if (!cell || !sheet) return;
    recordExcelUndo(cell, sheet.name);
    cell.alignment = { ...cell.alignment, horizontal: align };
    markDirty();
  };

  const setCellFillColor = (argb?: string) => {
    if (!canEdit || file.kind === "csv" || !activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    const cell = sheet?.getCell(activeCell.address);
    if (!cell || !sheet) return;
    recordExcelUndo(cell, sheet.name);
    if (argb) {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
    } else {
      cell.fill = undefined as any;
    }
    markDirty();
  };

  const handleMoudirSend = (promptText?: string) => {
    const text = promptText || moudirChatInput.trim();
    if (!text) return;
    const userMsg = { role: "user" as const, text };
    setMoudirMessages((prev) => [...prev, userMsg]);
    if (!promptText) setMoudirChatInput("");

    setTimeout(() => {
      let reply = "";
      const lower = text.toLowerCase();
      if (file.kind === "xlsx" || file.kind === "csv") {
        const sheet = currentActiveSheet;
        const rowCount = sheet?.rowCount ?? 0;
        const colCount = sheet?.columnCount ?? 0;
        if (lower.includes("analys") || lower.includes("chiffre") || lower.includes("stat")) {
          reply = `📊 Analyse de la feuille "${sheet?.name || "active"}" :\n• Volume : ${rowCount} lignes et ${colCount} colonnes.\n• Recommandation : Appliquez les formats monétaires (TND) et figez l'en-tête pour faciliter la lecture.`;
        } else if (
          lower.includes("forme") ||
          lower.includes("couleur") ||
          lower.includes("style")
        ) {
          reply = `🎨 Conseil de mise en forme :\n• En-tête : Fond bleu clair (#FFBFDBFE) et texte en gras.\n• Totaux : Police en gras avec format monétaire .00 TND.`;
        } else if (lower.includes("anomalie") || lower.includes("erreur")) {
          let emptyCells = 0;
          let formulaErrors = 0;
          for (let row = 2; row <= rowCount; row++) {
            for (let column = 1; column <= colCount; column++) {
              const value = sheet?.getRow(row).getCell(column).value;
              if (value == null || (typeof value === "string" && !value.trim())) emptyCells++;
              if (value && typeof value === "object" && "error" in value) formulaErrors++;
            }
          }
          reply = `🔍 Vérification locale de « ${sheet?.name || "la feuille active"} » :\n• ${emptyCells} cellule${emptyCells > 1 ? "s" : ""} vide${emptyCells > 1 ? "s" : ""} dans les lignes de données.\n• ${formulaErrors} erreur${formulaErrors > 1 ? "s" : ""} de formule visible${formulaErrors > 1 ? "s" : ""}.\nCette vérification ne couvre pas les anomalies métier.`;
        } else {
          reply = `Je peux décrire la feuille « ${sheet?.name || "active"} » et vérifier ses cellules vides ou ses erreurs de formule. Pour trier, filtrer ou calculer, utilisez le ruban supérieur.`;
        }
      } else if (file.kind === "docx") {
        const wordsCount = blocks.reduce(
          (acc, b) => acc + (b.text ? b.text.trim().split(/\s+/).filter(Boolean).length : 0),
          0,
        );
        if (lower.includes("résum") || lower.includes("synth")) {
          const firstHeadings = blocks
            .filter((b) => b.heading)
            .map((b) => b.text)
            .slice(0, 3);
          reply =
            `📝 Synthèse du document (${wordsCount} mots) :\n` +
            (firstHeadings.length > 0 ? `• Points clés : ${firstHeadings.join(" / ")}\n` : "") +
            `• ${blocks.length} blocs de contenu visibles dans l'éditeur.`;
        } else if (lower.includes("conclu")) {
          reply = `➕ Proposition de conclusion à adapter aux faits du document :\n"En conclusion, ce rapport résume les éléments présentés et précise les prochaines étapes à valider."`;
        } else if (lower.includes("ton") || lower.includes("corr")) {
          reply = `✨ Piste de relecture : Vérifiez le ton, les chiffres et les conclusions avant partage. Les listes et tableaux peuvent rendre les données plus faciles à parcourir.`;
        } else {
          reply = `Bien reçu ! Ce document compte ${wordsCount} mots. Vous pouvez formater le texte en gras/italique, insérer des tableaux ou utiliser la recherche Ctrl+F.`;
        }
      } else {
        reply = `Je peux aider à parcourir les diapositives et ajuster leur texte. Vérifiez les messages clés avant présentation.`;
      }
      setMoudirMessages((prev) => [...prev, { role: "assistant", text: reply }]);
    }, 350);
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const lastAction = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    if (lastAction.type === "word" && lastAction.blocks) {
      setRedoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
      setBlocks(lastAction.blocks);
      markDirty();
    } else if (lastAction.type === "powerpoint") {
      setRedoStack((prev) => [
        ...prev,
        {
          type: "powerpoint",
          blocks: [...blocks],
          deletedSlides: new Set(deletedSlides),
          duplicateSources: new Map(duplicateSources),
        },
      ]);
      setBlocks(lastAction.blocks);
      setDeletedSlides(lastAction.deletedSlides);
      setDuplicateSources(lastAction.duplicateSources);
      markDirty();
    } else if (lastAction.type === "excel" && workbook) {
      const sheet = workbook.worksheets.find((s) => s.name === lastAction.sheetName);
      if (sheet) {
        const cell = sheet.getCell(lastAction.address);
        const curVal = cell.value;
        const curNumFmt = cell.numFmt;
        const curFont = cell.font;
        const curAlign = cell.alignment;
        const curFill = cell.fill;

        setRedoStack((prev) => [
          ...prev,
          {
            type: "excel",
            sheetName: lastAction.sheetName,
            address: lastAction.address,
            newValue: curVal,
            newNumFmt: curNumFmt,
            newFont: curFont,
            newAlign: curAlign,
            newFill: curFill,
          },
        ]);

        cell.value = lastAction.prevValue as any;
        if (lastAction.prevNumFmt !== undefined) cell.numFmt = lastAction.prevNumFmt;
        if (lastAction.prevFont !== undefined) cell.font = lastAction.prevFont;
        if (lastAction.prevAlign !== undefined) cell.alignment = lastAction.prevAlign;
        if (lastAction.prevFill !== undefined) cell.fill = lastAction.prevFill;
        markDirty();
      }
    }
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const lastAction = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));

    if (lastAction.type === "word" && lastAction.blocks) {
      setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
      setBlocks(lastAction.blocks);
      markDirty();
    } else if (lastAction.type === "powerpoint") {
      setUndoStack((prev) => [
        ...prev,
        {
          type: "powerpoint",
          blocks: [...blocks],
          deletedSlides: new Set(deletedSlides),
          duplicateSources: new Map(duplicateSources),
        },
      ]);
      setBlocks(lastAction.blocks);
      setDeletedSlides(lastAction.deletedSlides);
      setDuplicateSources(lastAction.duplicateSources);
      markDirty();
    } else if (lastAction.type === "excel" && workbook) {
      const sheet = workbook.worksheets.find((s) => s.name === lastAction.sheetName);
      if (sheet) {
        const cell = sheet.getCell(lastAction.address);
        const curVal = cell.value;
        const curNumFmt = cell.numFmt;
        const curFont = cell.font;
        const curAlign = cell.alignment;
        const curFill = cell.fill;

        setUndoStack((prev) => [
          ...prev,
          {
            type: "excel",
            sheetName: lastAction.sheetName,
            address: lastAction.address,
            prevValue: curVal,
            prevNumFmt: curNumFmt,
            prevFont: curFont,
            prevAlign: curAlign,
            prevFill: curFill,
          },
        ]);

        cell.value = lastAction.newValue as any;
        if (lastAction.newNumFmt !== undefined) cell.numFmt = lastAction.newNumFmt;
        if (lastAction.newFont !== undefined) cell.font = lastAction.newFont;
        if (lastAction.newAlign !== undefined) cell.alignment = lastAction.newAlign;
        if (lastAction.newFill !== undefined) cell.fill = lastAction.newFill;
        markDirty();
      }
    }
  };

  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent) => {
      if (!isActiveWindow) return;
      const isMac =
        typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const cmdOrCtrl = isMac ? event.metaKey : event.ctrlKey;
      if (cmdOrCtrl && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
      } else if (
        (cmdOrCtrl && event.key.toLowerCase() === "y") ||
        (cmdOrCtrl && event.shiftKey && event.key.toLowerCase() === "z")
      ) {
        event.preventDefault();
        handleRedo();
      } else if (cmdOrCtrl && event.key.toLowerCase() === "p") {
        event.preventDefault();
        window.print();
      }
    };
    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  });

  const sortSelectedColumn = (direction: "asc" | "desc") => {
    if (!activeCell || !workbook) return;
    const sheet = workbook.worksheets.find((item) => item.name === activeCell.sheetName);
    if (!sheet) return;
    const cell = sheet.getCell(activeCell.address);
    setSort({ sheetId: sheet.id, column: columnIndex(cell.address), direction });
    setSheetPage(sheet.id, "row", 0);
  };
  const setSheetPage = (sheetId: number, axis: "row" | "column", page: number) => {
    setSheetPages((current) => ({
      ...current,
      [sheetId]: {
        row: current[sheetId]?.row ?? 0,
        column: current[sheetId]?.column ?? 0,
        [axis]: page,
      },
    }));
  };

  const currentActiveSheet = useMemo(() => {
    if (!workbook?.worksheets.length) return null;
    return workbook.worksheets.find((s) => s.id === activeSheetId) ?? workbook.worksheets[0];
  }, [workbook, activeSheetId]);
  const activeDomainColumns = currentActiveSheet
    ? domainColumns(currentActiveSheet)
    : { status: null, canal: null };
  const hasDomainColumns =
    activeDomainColumns.status !== null || activeDomainColumns.canal !== null;
  // Cell edits mutate the workbook in place; revision invalidates this derived list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: revision tracks in-place worksheet edits.
  const activeDomainValues = useMemo(() => {
    const statuses = new Set<string>();
    const canals = new Set<string>();
    if (currentActiveSheet) {
      const columns = domainColumns(currentActiveSheet);
      for (let row = 2; row <= currentActiveSheet.rowCount; row++) {
        if (columns.status !== null) {
          const value = cellInputValue(
            currentActiveSheet.getRow(row).getCell(columns.status),
          ).trim();
          if (value) statuses.add(value);
        }
        if (columns.canal !== null) {
          const value = cellInputValue(
            currentActiveSheet.getRow(row).getCell(columns.canal),
          ).trim();
          if (value) canals.add(value);
        }
      }
    }
    const compare = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });
    return { statuses: [...statuses].sort(compare), canals: [...canals].sort(compare) };
  }, [currentActiveSheet, revision]);

  useEffect(() => {
    if (!hasDomainColumns && activeRibbonTab === "telecom") setActiveRibbonTab("accueil");
  }, [hasDomainColumns, activeRibbonTab]);
  // Reset filters when selecting another sheet, even if its derived columns match.
  // biome-ignore lint/correctness/useExhaustiveDependencies: activeSheetId is the sheet selection trigger.
  useEffect(() => {
    setStatusFilter(null);
    setCanalFilter(null);
  }, [activeSheetId]);

  const displayedSheets = useMemo(() => {
    if (!workbook) return [];
    if (showAllSheets) return workbook.worksheets;
    return currentActiveSheet ? [currentActiveSheet] : [];
  }, [workbook, showAllSheets, currentActiveSheet]);

  // Raw filtered + sorted grid of the opened sheet (shared by chart and KPIs).
  const activeSheetGrid = useMemo(() => {
    // Workbook cells are mutable; revision signals an in-place edit.
    void revision;
    if (!currentActiveSheet) return null;
    const sheet = currentActiveSheet;
    const maxCols = Math.min(sheet.columnCount, 8);
    if (sheet.rowCount < 2 || maxCols < 2) return null;

    // Same filter + sort as the grid above (all matching rows, not just the
    // visible page), so the chart always describes the opened worksheet.
    const columns = domainColumns(sheet);
    let dataRowNumbers = Array.from({ length: sheet.rowCount - 1 }, (_, index) => index + 2);
    dataRowNumbers = dataRowNumbers.filter((rowNumber) => {
      const statusValue =
        columns.status === null
          ? ""
          : cellInputValue(sheet.getRow(rowNumber).getCell(columns.status)).toLowerCase();
      const canalValue =
        columns.canal === null
          ? ""
          : cellInputValue(sheet.getRow(rowNumber).getCell(columns.canal)).toLowerCase();
      return (
        (!statusFilter || columns.status === null || statusValue === statusFilter.toLowerCase()) &&
        (!canalFilter || columns.canal === null || canalValue === canalFilter.toLowerCase())
      );
    });
    if (sort?.sheetId === sheet.id) {
      dataRowNumbers.sort((a, b) => {
        const left = sheet.getRow(a).getCell(sort.column).value;
        const right = sheet.getRow(b).getCell(sort.column).value;
        const aValue =
          typeof left === "number" ? left : cellInputValue(sheet.getRow(a).getCell(sort.column));
        const bValue =
          typeof right === "number" ? right : cellInputValue(sheet.getRow(b).getCell(sort.column));
        const order =
          typeof aValue === "number" && typeof bValue === "number"
            ? aValue - bValue
            : String(aValue).localeCompare(String(bValue), "fr", { numeric: true });
        return (sort.direction === "asc" ? order : -order) || a - b;
      });
    }

    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    for (let c = 1; c <= maxCols; c++) {
      const val = headerRow.getCell(c).value;
      headers.push(val == null ? `Col ${c}` : String(val));
    }

    const rows: string[][] = [];
    for (const r of dataRowNumbers.slice(0, 14)) {
      const row = sheet.getRow(r);
      const rowVals: string[] = [];
      for (let c = 1; c <= maxCols; c++) {
        const val = row.getCell(c).value;
        rowVals.push(val == null ? "" : String(val));
      }
      if (rowVals.some((v) => v.trim().length > 0)) {
        rows.push(rowVals);
      }
    }
    if (rows.length === 0) return null;
    return { headers, rows };
  }, [currentActiveSheet, revision, statusFilter, canalFilter, sort]);

  // Metric (KPI) sheets render as scorecards, never as a bar series.
  const activeSheetKpiRows: SheetKpi[] | null = useMemo(() => {
    if (!activeSheetGrid || !isMetricSheet(activeSheetGrid.headers, activeSheetGrid.rows)) {
      return null;
    }
    return activeSheetGrid.rows.map(([rawLabel, rawValue]) => {
      const label = (rawLabel ?? "").trim() || "—";
      const value = (rawValue ?? "").trim();
      return { label, value: kpiDisplayValue(label, value), tone: classifyKpiTone(label, value) };
    });
  }, [activeSheetGrid]);

  const activeSheetChartData = useMemo(() => {
    if (!activeSheetGrid || isMetricSheet(activeSheetGrid.headers, activeSheetGrid.rows)) {
      return null;
    }
    const chart = tableToChartData(
      { headers: activeSheetGrid.headers, rows: activeSheetGrid.rows },
      `Visualisation : ${currentActiveSheet?.name}`,
    );
    if (chart && sheetChartType) {
      return { ...chart, type: sheetChartType };
    }
    return chart;
  }, [activeSheetGrid, currentActiveSheet?.name, sheetChartType]);

  if (!error && entries && !editing) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground overflow-hidden">
        <OfficeReadingView
          kind={file.kind as "docx" | "pptx"}
          blocks={blocks}
          images={images}
          aspectRatio={aspectRatio}
          fileName={file.name}
          pageCount={
            file.kind === "pptx"
              ? entries.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name)).length
              : undefined
          }
          onSwitchToEdit={canEdit ? () => setEditing(true) : undefined}
          onSwitchToParams={hasSourceParams ? onSwitchToParams : undefined}
          onDownload={!file.path && file.dataUrl ? downloadSavedCopy : undefined}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 flex-col border-b border-border/70 bg-background">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white ${file.kind === "docx" ? "bg-blue-700" : file.kind === "pptx" ? "bg-orange-700" : "bg-emerald-700"}`}
            >
              {file.kind === "xlsx" || file.kind === "csv" ? (
                <FileSpreadsheet className="size-4" />
              ) : file.kind === "docx" ? (
                <FileText className="size-4" />
              ) : (
                <Presentation className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                  {file.name}
                </h1>
                <span className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {file.kind.toUpperCase()}
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${dirty ? "bg-amber-500" : canEdit ? "bg-emerald-600" : "bg-muted-foreground"}`}
                />
                {dirty
                  ? "Modifications non enregistrées"
                  : canEdit
                    ? file.path
                      ? "Fichier local à jour"
                      : "Copie du bureau à jour"
                    : "Lecture seule"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {hasSourceParams && onSwitchToParams && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
                onClick={onSwitchToParams}
              >
                <SlidersHorizontal className="mr-1.5 size-3.5" />
                Paramètres du rapport
              </Button>
            )}
            {entries && canEdit && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-xs"
                disabled={dirty}
                title={
                  dirty ? "Enregistrez vos modifications avant de revenir à la lecture" : undefined
                }
                onClick={() => setEditing((value) => !value)}
                aria-label={
                  editing
                    ? file.kind === "pptx"
                      ? "Voir les diapositives"
                      : "Voir le document"
                    : "Modifier le texte"
                }
              >
                {editing ? <Eye className="size-3.5" /> : <FilePenLine className="size-3.5" />}
                {editing
                  ? file.kind === "pptx"
                    ? "Voir les diapositives"
                    : "Voir le document"
                  : file.kind === "pptx"
                    ? "Modifier les diapositives"
                    : "Modifier le document"}
              </Button>
            )}
            {/* ── Undo / Redo (Lot D) ── */}
            <div className="ml-1 flex items-center gap-0.5 border-l border-border/70 pl-2">
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                disabled={!undoStack.length}
                title="Annuler (Ctrl+Z)"
                aria-label="Annuler la dernière modification"
                onClick={handleUndo}
              >
                <Undo2 className="size-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                disabled={!redoStack.length}
                title="Rétablir (Ctrl+Y)"
                aria-label="Rétablir la dernière modification"
                onClick={handleRedo}
              >
                <Redo2 className="size-4" />
              </Button>
            </div>

            {/* ── Print / PDF (Lot D) ── */}
            <Button
              size="icon"
              variant="ghost"
              className="size-8 text-muted-foreground hover:text-foreground"
              title="Imprimer / Exporter PDF (Ctrl+P)"
              aria-label="Imprimer ou enregistrer en PDF"
              onClick={() => window.print()}
            >
              <Printer className="size-4" />
            </Button>

            {/* ── Moudir Copilot (Lot D) ── */}
            <Button
              size="sm"
              variant={showMoudir ? "default" : "outline"}
              className={`h-8 gap-1.5 text-xs ${showMoudir ? "" : "text-muted-foreground"}`}
              title="Assistant local Moudir"
              onClick={() => setShowMoudir((v) => !v)}
            >
              <Sparkles className="size-3.5" />
              Moudir
            </Button>

            {/* ── Milestone 16: Version History ── */}
            <Button
              size="sm"
              variant={showHistory ? "default" : "outline"}
              className={`h-8 gap-1.5 text-xs ${showHistory ? "" : "text-muted-foreground"}`}
              title="Historique des versions et restaurations"
              aria-label="Historique des versions"
              data-testid="file-version-history-btn"
              onClick={() => setShowHistory((v) => !v)}
            >
              <History className="size-3.5" />
              Historique
              {versions.length > 0 && (
                <span className="ml-0.5 rounded-full bg-primary/20 px-1.5 py-0.2 text-[10px] font-semibold">
                  {versions.length}
                </span>
              )}
            </Button>

            {canEdit && (
              <Button
                size="sm"
                disabled={!dirty || saving}
                onClick={() => void save()}
                className={`h-8 text-xs font-medium ${dirty ? `text-white ${file.kind === "docx" ? "bg-blue-700 hover:bg-blue-800" : file.kind === "pptx" ? "bg-orange-700 hover:bg-orange-800" : "bg-emerald-700 hover:bg-emerald-800"}` : "bg-muted text-muted-foreground"}`}
              >
                <Save className="mr-1.5 size-3.5" />
                {saving
                  ? "Enregistrement…"
                  : file.path
                    ? "Enregistrer"
                    : "Enregistrer sur le bureau"}
              </Button>
            )}
            {!file.path && file.dataUrl && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={dirty || saving}
                title={dirty ? "Enregistrez d’abord vos modifications" : undefined}
                onClick={downloadSavedCopy}
              >
                <Download className="mr-1.5 size-3.5" />
                Télécharger
              </Button>
            )}
          </div>
        </div>
      </header>
      {error && (
        <p role="alert" className="m-5 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {workbook && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-revision={revision}>
              {!canEdit && (
                <div className="px-4 pt-2.5">
                  <p className="rounded-md border bg-muted/30 p-2 text-xs text-muted-foreground">
                    Cette copie est en lecture seule. Ajoutez un fichier local pour modifier et
                    enregistrer son contenu.
                  </p>
                </div>
              )}

              {/* ── Fixed Top Controls (Ribbon, Formula Bar, Chart) ── */}
              <div className="relative z-20 shrink-0 border-b border-border bg-background">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-emerald-50/40 px-3 py-1.5 dark:bg-emerald-950/10">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-800 dark:text-emerald-300">
                    Feuille de calcul
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={showSheetChart ? "secondary" : "ghost"}
                      className="h-7 gap-1.5 px-2 text-xs"
                      aria-expanded={showSheetChart}
                      aria-controls="sheet-visualization"
                      onClick={() => setShowSheetChart((value) => !value)}
                    >
                      <BarChart3 className="size-3.5" />
                      {showSheetChart ? "Masquer le graphique" : "Afficher le graphique"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={freezeHeader ? "secondary" : "ghost"}
                      className="h-7 gap-1.5 px-2 text-xs"
                      aria-pressed={freezeHeader}
                      title="Garder la première ligne d'en-tête figée"
                      onClick={() => setFreezeHeader((value) => !value)}
                    >
                      <Snowflake className="size-3.5" />
                      {freezeHeader ? "En-tête figé" : "Figer l'en-tête"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1.5 px-2 text-[11px] text-muted-foreground"
                      onClick={() => setShowRibbon((value) => !value)}
                      aria-expanded={showRibbon}
                      aria-controls="workbook-ribbon"
                    >
                      {showRibbon ? (
                        <ChevronUp className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )}
                      {showRibbon ? "Masquer les outils" : "Afficher les outils"}
                    </Button>
                  </div>
                </div>
                {/* ── Ribbon Tabs & Actions Bar ── */}
                <div
                  id="workbook-ribbon"
                  hidden={!showRibbon}
                  className="overflow-hidden bg-background"
                >
                  <div className="flex flex-wrap items-center justify-between border-b border-border/60 px-3 text-xs">
                    <div className="flex items-center gap-1 font-medium">
                      <button
                        type="button"
                        onClick={() => setActiveRibbonTab("accueil")}
                        className={`border-b-2 px-3 py-2 transition-colors ${
                          activeRibbonTab === "accueil"
                            ? "border-emerald-700 text-foreground font-semibold"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Accueil
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRibbonTab("insertion")}
                        className={`flex items-center gap-1 border-b-2 px-3 py-2 transition-colors ${
                          activeRibbonTab === "insertion"
                            ? "border-emerald-700 text-foreground font-semibold"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <BarChart3 className="size-3" />
                        Insertion
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRibbonTab("formules")}
                        className={`border-b-2 px-3 py-2 transition-colors ${
                          activeRibbonTab === "formules"
                            ? "border-emerald-700 text-foreground font-semibold"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Formules
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRibbonTab("donnees")}
                        className={`border-b-2 px-3 py-2 transition-colors ${
                          activeRibbonTab === "donnees"
                            ? "border-emerald-700 text-foreground font-semibold"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Données
                      </button>
                      {hasDomainColumns && (
                        <button
                          type="button"
                          onClick={() => setActiveRibbonTab("telecom")}
                          className={`flex items-center gap-1.5 border-b-2 px-3 py-2 transition-colors ${
                            activeRibbonTab === "telecom"
                              ? "border-emerald-700 text-foreground font-semibold"
                              : "border-transparent text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <BarChart3 className="size-3.5" />
                          Filtres du tableau
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveRibbonTab("affichage")}
                        className={`border-b-2 px-3 py-2 transition-colors ${
                          activeRibbonTab === "affichage"
                            ? "border-emerald-700 text-foreground font-semibold"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Affichage
                      </button>
                    </div>
                  </div>

                  {/* Active Ribbon Actions Sub-bar */}
                  <div className="flex min-h-10 flex-wrap items-center gap-2 px-4 py-1 text-xs">
                    {activeRibbonTab === "accueil" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Typography & Alignment (Excel Lot 1) */}
                        <div className="flex items-center gap-0.5 border-r border-border/70 pr-2 mr-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="size-6 p-0 font-bold"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            title="Gras (Bold)"
                            onClick={() => toggleCellFont("bold")}
                          >
                            <Bold className="size-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="size-6 p-0 italic"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            title="Italique"
                            onClick={() => toggleCellFont("italic")}
                          >
                            <Italic className="size-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="size-6 p-0"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            title="Aligner à gauche"
                            onClick={() => setCellAlignment("left")}
                          >
                            <AlignLeft className="size-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="size-6 p-0"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            title="Centrer"
                            onClick={() => setCellAlignment("center")}
                          >
                            <AlignCenter className="size-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="size-6 p-0"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            title="Aligner à droite"
                            onClick={() => setCellAlignment("right")}
                          >
                            <AlignRight className="size-3" />
                          </Button>
                        </div>

                        {/* Cell Fill Colors (Excel Lot 1) */}
                        <div className="flex items-center gap-1 border-r border-border/70 pr-2 mr-1">
                          <span className="text-[10px] text-muted-foreground">Fond :</span>
                          <button
                            type="button"
                            className="size-4 rounded border border-border bg-[#fef08a] hover:scale-110"
                            title="Jaune"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => setCellFillColor("FFFFF08A")}
                          />
                          <button
                            type="button"
                            className="size-4 rounded border border-border bg-[#bbf7d0] hover:scale-110"
                            title="Vert clair"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => setCellFillColor("FFBBF7D0")}
                          />
                          <button
                            type="button"
                            className="size-4 rounded border border-border bg-[#fecdd3] hover:scale-110"
                            title="Rouge clair"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => setCellFillColor("FFFECDD3")}
                          />
                          <button
                            type="button"
                            className="size-4 rounded border border-border bg-[#bfdbfe] hover:scale-110"
                            title="Bleu clair"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => setCellFillColor("FFBFDBFE")}
                          />
                          <button
                            type="button"
                            className="size-4 rounded border border-border bg-white text-[9px] hover:scale-110 flex items-center justify-center font-bold text-slate-500"
                            title="Sans fond"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => setCellFillColor(undefined)}
                          >
                            ✕
                          </button>
                        </div>

                        {/* Number Formats (Excel Lot 1) */}
                        <div className="flex items-center gap-1 border-r border-border/70 pr-2 mr-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell('#,##0.000 "TND"')}
                            title="Format Monétaire Dinars Tunisiens (TND)"
                          >
                            TND
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell('#,##0.00 "€"')}
                            title="Format Monétaire Euros (€)"
                          >
                            EUR €
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell('"$"#,##0.00')}
                            title="Format Monétaire Dollars ($)"
                          >
                            USD $
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell("0.0%")}
                            title="Pourcentage"
                          >
                            %
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell("#,##0")}
                            title="Nombre entier"
                          >
                            123
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell("#,##0.00")}
                            title="Nombre décimal (2 décimales)"
                          >
                            .00
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell("yyyy-mm-dd")}
                            title="Format Date ISO"
                          >
                            Date
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 px-1.5 text-[11px]"
                            disabled={!canEdit || file.kind === "csv" || !activeCell}
                            onClick={() => formatActiveCell("@")}
                            title="Format Texte brut"
                          >
                            Texte
                          </Button>
                        </div>

                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 gap-1 px-2 text-xs font-mono"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula("SUM")}
                            title="Somme automatique de la colonne"
                          >
                            <Sigma className="size-3" />∑ Somme
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 gap-1 px-2 text-xs font-mono"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula("AVERAGE")}
                            title="Moyenne automatique de la colonne"
                          >
                            x̄ Moyenne
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 gap-1 px-1.5 text-xs font-mono"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula("MAX")}
                            title="Maximum de la colonne"
                          >
                            Max
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 gap-1 px-1.5 text-xs font-mono"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula("MIN")}
                            title="Minimum de la colonne"
                          >
                            Min
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 gap-1 px-1.5 text-xs font-mono"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula("COUNT")}
                            title="Compte des valeurs de la colonne"
                          >
                            Nb
                          </Button>
                        </div>

                        <div className="h-4 w-px bg-border mx-1" />
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            data-testid="autofit-columns-btn"
                            className="h-6 gap-1 px-2 text-xs"
                            onClick={autoFitColumns}
                            title="Ajuster automatiquement la largeur des colonnes au contenu"
                          >
                            <ArrowLeftRight className="size-3" />
                            Ajuster colonnes
                          </Button>
                        </div>

                        <div className="h-4 w-px bg-border mx-1" />
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant={showCommentsDrawer ? "default" : "outline"}
                            data-testid="toggle-comments-drawer-btn"
                            className="h-6 gap-1 px-2 text-xs"
                            onClick={() => setShowCommentsDrawer((v) => !v)}
                            title="Afficher/masquer le volet de commentaires de cellules"
                          >
                            <MessageSquare className="size-3 text-amber-500" />
                            Commentaires
                            {cellComments.length > 0 && (
                              <span className="ml-1 rounded-full bg-amber-500/20 px-1 py-0.2 text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                                {cellComments.filter((c) => !c.resolved).length}
                              </span>
                            )}
                          </Button>
                        </div>

                        <div className="h-4 w-px bg-border mx-1" />
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant={showFindReplace ? "default" : "outline"}
                            data-testid="open-find-replace-btn"
                            className="h-6 gap-1 px-2 text-xs"
                            onClick={() => {
                              setShowFindReplace((v) => !v);
                              setTimeout(() => findInputRef.current?.focus(), 50);
                            }}
                            title="Rechercher & Remplacer dans la feuille (Ctrl+F)"
                          >
                            <Search className="size-3 text-emerald-600 dark:text-emerald-400" />
                            Rechercher (Ctrl+F)
                          </Button>
                        </div>

                        <div className="h-4 w-px bg-border mx-1" />
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant={showConditionalFormatting ? "default" : "outline"}
                            data-testid="open-conditional-formatting-btn"
                            className="h-6 gap-1 px-2 text-xs"
                            onClick={() => setShowConditionalFormatting((v) => !v)}
                            title="Mise en forme conditionnelle (règles de surbrillance, nuances)"
                          >
                            <SlidersHorizontal className="size-3 text-emerald-600 dark:text-emerald-400" />
                            Format conditionnel
                            {conditionalRules.filter(
                              (r) => r.sheetName === currentActiveSheet?.name,
                            ).length > 0 && (
                              <span
                                data-testid="cf-active-rules-badge"
                                className="ml-1 rounded-full bg-emerald-500/20 px-1 py-0.2 text-[10px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                              >
                                {
                                  conditionalRules.filter(
                                    (r) => r.sheetName === currentActiveSheet?.name,
                                  ).length
                                }
                              </span>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {activeRibbonTab === "insertion" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">
                          Graphiques :
                        </span>
                        <Button
                          size="sm"
                          variant={
                            showSheetChart && sheetChartType === "bar" ? "default" : "outline"
                          }
                          className="h-6 gap-1 px-2 text-xs"
                          onClick={() => {
                            setShowSheetChart(true);
                            setSheetChartType("bar");
                          }}
                        >
                          <BarChart3 className="size-3" />
                          Histogramme
                        </Button>
                        <Button
                          size="sm"
                          variant={
                            showSheetChart && sheetChartType === "line" ? "default" : "outline"
                          }
                          className="h-6 gap-1 px-2 text-xs"
                          onClick={() => {
                            setShowSheetChart(true);
                            setSheetChartType("line");
                          }}
                        >
                          <LineChart className="size-3" />
                          Courbe
                        </Button>
                        <Button
                          size="sm"
                          variant={
                            showSheetChart && sheetChartType === "doughnut" ? "default" : "outline"
                          }
                          className="h-6 gap-1 px-2 text-xs"
                          onClick={() => {
                            setShowSheetChart(true);
                            setSheetChartType("doughnut");
                          }}
                        >
                          <PieChart className="size-3" />
                          Anneau / Secteur
                        </Button>
                        {showSheetChart && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => setShowSheetChart(false)}
                          >
                            Masquer graphique
                          </Button>
                        )}

                        <div className="h-4 w-px bg-border/60 mx-1" />
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">
                          Annotations :
                        </span>
                        <Button
                          size="sm"
                          variant={showCommentsDrawer ? "default" : "outline"}
                          className="h-6 gap-1 px-2 text-xs"
                          data-testid="add-cell-comment-btn"
                          disabled={!activeCell}
                          onClick={() => {
                            setShowCommentsDrawer(true);
                          }}
                        >
                          <MessageSquare className="size-3 text-amber-500" />
                          Commenter ({activeCell ? activeCell.address : "Sélectionner"})
                        </Button>
                      </div>
                    )}

                    {activeRibbonTab === "formules" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">
                          Fonctions :
                        </span>
                        {(
                          [
                            ["SUM", "Somme"],
                            ["AVERAGE", "Moyenne"],
                            ["COUNT", "Nombre"],
                            ["MAX", "Maximum"],
                            ["MIN", "Minimum"],
                          ] as const
                        ).map(([fx, label]) => (
                          <Button
                            key={fx}
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[11px] font-mono text-emerald-700 dark:text-emerald-400"
                            disabled={
                              !canEdit ||
                              file.kind === "csv" ||
                              !activeCell ||
                              Number(activeCell.address.match(/\d+$/)?.[0]) <= 1
                            }
                            onClick={() => applyFormula(fx)}
                          >
                            {label}
                          </Button>
                        ))}
                      </div>
                    )}

                    {activeRibbonTab === "donnees" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">
                          Tri & Filtres :
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs"
                          disabled={!activeCell}
                          onClick={() => sortSelectedColumn("asc")}
                        >
                          <ArrowUpDown className="size-3" />
                          Trier l’affichage A → Z
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs"
                          disabled={!activeCell}
                          onClick={() => sortSelectedColumn("desc")}
                        >
                          <ArrowUpDown className="size-3" />
                          Trier l’affichage Z → A
                        </Button>
                        {sort && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs"
                            onClick={() => setSort(null)}
                          >
                            Annuler le tri
                          </Button>
                        )}
                        <span className="h-4 w-px bg-border mx-1" />
                        <div className="flex items-center gap-1">
                          <Filter className="size-3 text-muted-foreground" />
                          <input
                            type="text"
                            placeholder={
                              activeCell
                                ? `Filtrer col. ${activeCell.address.replace(/\d+$/, "")}…`
                                : "Filtrer colonne…"
                            }
                            value={columnFilter?.query ?? ""}
                            onChange={(e) => {
                              if (!currentActiveSheet || !activeCell) return;
                              const colIdx = columnIndex(activeCell.address);
                              if (e.target.value.trim() === "") {
                                setColumnFilter(null);
                              } else {
                                setColumnFilter({
                                  column: colIdx,
                                  query: e.target.value,
                                });
                              }
                            }}
                            className="h-6 w-36 rounded border border-input bg-background px-2 text-xs placeholder:text-muted-foreground focus:border-emerald-700 outline-none"
                          />
                          {columnFilter && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
                              onClick={() => setColumnFilter(null)}
                              title="Effacer le filtre"
                            >
                              ✕
                            </Button>
                          )}
                        </div>
                        <span className="h-4 w-px bg-border mx-1" />
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs"
                          disabled={!canEdit || !activeCell}
                          onClick={() => {
                            if (!currentActiveSheet || !activeCell) return;
                            const rowNum = Number(activeCell.address.match(/\d+$/)?.[0]) || 2;
                            currentActiveSheet.insertRow(rowNum, []);
                            markDirty();
                          }}
                        >
                          <Plus className="size-3" /> + Ligne
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs text-red-600 dark:text-red-400"
                          disabled={
                            !canEdit || !activeCell || (currentActiveSheet?.rowCount ?? 0) <= 1
                          }
                          onClick={() => {
                            if (!currentActiveSheet || !activeCell) return;
                            const rowNum = Number(activeCell.address.match(/\d+$/)?.[0]);
                            if (rowNum && rowNum >= 1 && (currentActiveSheet.rowCount ?? 0) > 1) {
                              currentActiveSheet.spliceRows(rowNum, 1);
                              markDirty();
                            }
                          }}
                        >
                          Suppr. Ligne
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs"
                          disabled={!canEdit || !activeCell}
                          onClick={() => {
                            if (!currentActiveSheet || !activeCell) return;
                            const colIdx = columnIndex(activeCell.address);
                            if (colIdx >= 1) {
                              currentActiveSheet.spliceColumns(colIdx, 0, []);
                              markDirty();
                            }
                          }}
                        >
                          <Plus className="size-3" /> + Colonne
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 gap-1 px-2 text-xs text-red-600 dark:text-red-400"
                          disabled={
                            !canEdit || !activeCell || (currentActiveSheet?.columnCount ?? 0) <= 1
                          }
                          onClick={() => {
                            if (!currentActiveSheet || !activeCell) return;
                            const colIdx = columnIndex(activeCell.address);
                            if (colIdx >= 1 && (currentActiveSheet.columnCount ?? 0) > 1) {
                              currentActiveSheet.spliceColumns(colIdx, 1);
                              markDirty();
                            }
                          }}
                        >
                          Suppr. Col.
                        </Button>
                        {(statusFilter || canalFilter) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => {
                              setStatusFilter(null);
                              setCanalFilter(null);
                            }}
                          >
                            Réinitialiser les filtres
                          </Button>
                        )}
                      </div>
                    )}

                    {activeRibbonTab === "telecom" && hasDomainColumns && (
                      <div className="flex flex-wrap items-center gap-3 w-full">
                        {activeDomainColumns.status !== null && (
                          <label className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-muted-foreground">Statut</span>
                            <select
                              aria-label="Filtrer par statut"
                              className="h-7 max-w-48 rounded-md border border-input bg-background px-2 text-xs"
                              value={statusFilter ?? ""}
                              onChange={(event) => setStatusFilter(event.target.value || null)}
                            >
                              <option value="">Tous les statuts</option>
                              {activeDomainValues.statuses.map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}

                        {activeDomainColumns.canal !== null && (
                          <label className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-muted-foreground">Canal</span>
                            <select
                              aria-label="Filtrer par canal"
                              className="h-7 max-w-48 rounded-md border border-input bg-background px-2 text-xs"
                              value={canalFilter ?? ""}
                              onChange={(event) => setCanalFilter(event.target.value || null)}
                            >
                              <option value="">Tous les canaux</option>
                              {activeDomainValues.canals.map((canal) => (
                                <option key={canal} value={canal}>
                                  {canal}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    )}

                    {activeRibbonTab === "affichage" && (
                      <div className="flex flex-wrap items-center gap-4">
                        {hasDomainColumns && activeDomainColumns.status !== null && (
                          <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={highlightStatuses}
                              onChange={(e) => setHighlightStatuses(e.target.checked)}
                              className="rounded border-input text-emerald-600 focus:ring-emerald-500"
                            />
                            Mettre en évidence les statuts reconnus
                          </label>
                        )}
                        <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={showAllSheets}
                            onChange={(e) => setShowAllSheets(e.target.checked)}
                            className="rounded border-input text-emerald-600 focus:ring-emerald-500"
                          />
                          Afficher toutes les feuilles simultanément
                        </label>
                      </div>
                    )}
                  </div>
                </div>

                {/* ── Excel Formula Bar (fx) ── */}
                <div className="flex items-center gap-2 border-t border-border/60 px-3 py-1.5 text-xs">
                  <div className="flex min-w-16 items-center justify-center border-r border-border px-2.5 py-1 font-mono font-semibold text-foreground">
                    {activeCell?.address || "A1"}
                  </div>
                  <span className="font-serif italic font-bold text-muted-foreground px-1.5 select-none text-sm">
                    fx
                  </span>
                  <input
                    type="text"
                    placeholder="Valeur ou formule de la cellule sélectionnée…"
                    value={activeCell?.value ?? ""}
                    readOnly={!canEdit}
                    onChange={(e) => {
                      if (!canEdit || !activeCell) return;
                      const nextVal = e.target.value;
                      setActiveCell((prev) => (prev ? { ...prev, value: nextVal } : null));
                      const targetSheet = workbook.worksheets.find(
                        (s) => s.name === activeCell.sheetName,
                      );
                      if (targetSheet) {
                        setCellInput(
                          targetSheet.getCell(activeCell.address),
                          nextVal,
                          file.kind !== "csv",
                        );
                        markDirty();
                      }
                    }}
                    className="min-w-0 flex-1 rounded-sm border border-transparent bg-muted/45 px-2.5 py-1 font-mono text-xs text-foreground outline-none focus:border-emerald-700 focus:bg-background"
                  />
                  <div className="flex items-center gap-1 text-sm border-l pl-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label="Zoom arrière"
                      disabled={sheetZoom <= 50}
                      onClick={() => setSheetZoom((value) => Math.max(50, value - 25))}
                      className="h-7 w-7 p-0"
                    >
                      −
                    </Button>
                    <span className="min-w-10 text-center font-mono text-xs tabular-nums">
                      {sheetZoom} %
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label="Zoom avant"
                      disabled={sheetZoom >= 200}
                      onClick={() => setSheetZoom((value) => Math.min(200, value + 25))}
                      className="h-7 w-7 p-0"
                    >
                      +
                    </Button>
                  </div>
                </div>
              </div>
              {showSheetChart && (
                <section
                  id="sheet-visualization"
                  aria-label={`Visualisation de ${currentActiveSheet?.name ?? "la feuille"}`}
                  className="shrink-0 border-b border-emerald-900/10 bg-emerald-50/50 px-4 py-3 dark:bg-emerald-950/15"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 items-center justify-center rounded-md bg-emerald-700 text-white">
                        <BarChart3 className="size-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold">
                          Graphique · {currentActiveSheet?.name}
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                          Données de la feuille active
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {activeSheetChartData && !activeSheetKpiRows && (
                        <div
                          aria-label="Type de graphique"
                          className="flex items-center rounded-md border bg-background p-0.5 text-xs"
                        >
                          {(
                            [
                              ["bar", "Barres"],
                              ["line", "Courbe"],
                              ["doughnut", "Anneau"],
                            ] as const
                          ).map(([type, label]) => (
                            <button
                              key={type}
                              type="button"
                              aria-pressed={sheetChartType === type}
                              onClick={() => setSheetChartType(type)}
                              className={`rounded px-2 py-1 transition-colors ${sheetChartType === type ? "bg-emerald-700 font-semibold text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={() => setShowSheetChart(false)}
                      >
                        Fermer
                      </Button>
                    </div>
                  </div>
                  {activeSheetKpiRows ? (
                    <ul className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
                      {activeSheetKpiRows.map((kpi, index) => {
                        const tone = KPI_TONES[kpi.tone];
                        const Icon = tone.icon;
                        return (
                          <li
                            key={`${kpi.label}-${index}`}
                            className="min-w-0 rounded-md border border-border/70 bg-background p-3"
                          >
                            <div className="flex items-center gap-2">
                              <Icon className="size-3.5 shrink-0" style={{ color: tone.color }} />
                              <span className="truncate text-[11px] text-muted-foreground">
                                {kpi.label}
                              </span>
                            </div>
                            <div className="mt-1.5 truncate text-base font-semibold tabular-nums">
                              {kpi.value}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : activeSheetChartData ? (
                    <div className="h-52 w-full rounded-md border border-border/70 bg-background p-2">
                      <SvgSlideChart chart={activeSheetChartData} />
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed border-emerald-900/20 bg-background/80 px-4 py-5">
                      <p className="text-sm font-medium">
                        Cette feuille ne contient pas de données à représenter
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Ajoutez une colonne de catégories et une colonne de valeurs numériques pour
                        créer un graphique.
                      </p>
                    </div>
                  )}
                </section>
              )}
              <div className="flex-1 min-h-0 flex overflow-hidden relative">
                {showFindReplace && (
                  <div
                    data-testid="spreadsheet-find-replace-modal"
                    className="absolute top-4 right-4 z-40 w-80 rounded-xl border border-border/80 bg-background/95 p-3.5 shadow-xl backdrop-blur-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                        <Search className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Rechercher & Remplacer</span>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        data-testid="close-find-replace-btn"
                        onClick={() => setShowFindReplace(false)}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                          Rechercher :
                        </span>
                        <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
                          <Search className="size-3 text-muted-foreground" />
                          <input
                            ref={findInputRef}
                            data-testid="find-cell-input"
                            value={findQuery}
                            onChange={(e) => {
                              setFindQuery(e.target.value);
                              setActiveFindIndex(0);
                            }}
                            placeholder="Texte ou valeur à trouver…"
                            className="w-full bg-transparent text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                          Remplacer par :
                        </span>
                        <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
                          <Replace className="size-3 text-muted-foreground" />
                          <input
                            data-testid="replace-cell-input"
                            value={replaceQuery}
                            onChange={(e) => setReplaceQuery(e.target.value)}
                            placeholder="Nouvelle valeur…"
                            className="w-full bg-transparent text-xs outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px]">
                        <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground">
                          <input
                            type="checkbox"
                            data-testid="match-case-toggle"
                            checked={matchCase}
                            onChange={(e) => setMatchCase(e.target.checked)}
                            className="rounded border-input text-primary"
                          />
                          <span>Casse exacte</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground">
                          <input
                            type="checkbox"
                            data-testid="entire-cell-toggle"
                            checked={entireCell}
                            onChange={(e) => setEntireCell(e.target.checked)}
                            className="rounded border-input text-primary"
                          />
                          <span>Cellule entière</span>
                        </label>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-border/40">
                        <span
                          data-testid="find-matches-counter"
                          className="text-[10px] font-mono text-muted-foreground"
                        >
                          {findMatches.length > 0
                            ? `${activeFindIndex + 1} sur ${findMatches.length}`
                            : findQuery
                              ? "0 résultat"
                              : "—"}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-6"
                            data-testid="find-prev-btn"
                            disabled={!findMatches.length}
                            onClick={handlePrevFind}
                            title="Précédent"
                          >
                            <ChevronUp className="size-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-6"
                            data-testid="find-next-btn"
                            disabled={!findMatches.length}
                            onClick={handleNextFind}
                            title="Suivant"
                          >
                            <ChevronDown className="size-3" />
                          </Button>
                        </div>
                      </div>

                      {canEdit && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            data-testid="replace-cell-btn"
                            disabled={!findMatches.length}
                            onClick={handleReplaceCell}
                          >
                            Remplacer
                          </Button>
                          <Button
                            size="sm"
                            variant="default"
                            className="h-7 text-xs"
                            data-testid="replace-all-cells-btn"
                            disabled={!findMatches.length}
                            onClick={handleReplaceAllCells}
                          >
                            Tout remplacer
                          </Button>
                        </div>
                      )}

                      {replaceFeedback && (
                        <div
                          data-testid="replace-feedback-banner"
                          className="rounded bg-emerald-500/10 px-2 py-1 text-center text-[10px] font-medium text-emerald-600 dark:text-emerald-400"
                        >
                          {replaceFeedback}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {showConditionalFormatting && (
                  <div
                    data-testid="conditional-formatting-modal"
                    className="absolute top-4 right-4 z-40 w-96 rounded-xl border border-border/80 bg-background/95 p-3.5 shadow-xl backdrop-blur-xs space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                        <SlidersHorizontal className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Mise en forme conditionnelle</span>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        data-testid="close-conditional-formatting-btn"
                        onClick={() => setShowConditionalFormatting(false)}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      {/* Quick Presets */}
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                          Règles rapides :
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] justify-start px-2 font-normal truncate"
                            data-testid="cf-preset-positive-negative"
                            onClick={handleApplyPresetPositiveNegative}
                          >
                            <span className="size-2 rounded-full bg-emerald-500 mr-1 shrink-0" />
                            Positif & Négatif
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] justify-start px-2 font-normal truncate"
                            data-testid="cf-preset-errors"
                            onClick={handleApplyPresetErrors}
                          >
                            <span className="size-2 rounded-full bg-rose-500 mr-1 shrink-0" />
                            Erreurs & Échecs
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] justify-start px-2 font-normal truncate col-span-2"
                            data-testid="cf-preset-color-scale"
                            onClick={handleApplyPresetColorScale}
                          >
                            <span className="size-2 rounded-full bg-amber-500 mr-1 shrink-0" />
                            Échelle 3 couleurs (Min-Méd-Max)
                          </Button>
                        </div>
                      </div>

                      {/* Custom Rule Builder */}
                      <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5 space-y-2">
                        <div className="text-[10px] uppercase font-semibold text-muted-foreground">
                          Ajouter une règle personnalisée :
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-16 shrink-0 text-[11px] text-muted-foreground">
                              Type :
                            </span>
                            <select
                              data-testid="cf-rule-type-select"
                              value={cfRuleType}
                              onChange={(e) => setCfRuleType(e.target.value as any)}
                              className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs outline-none"
                            >
                              <option value="greaterThan">Supérieur à (&gt;)</option>
                              <option value="lessThan">Inférieur à (&lt;)</option>
                              <option value="equalTo">Égal à (=)</option>
                              <option value="textContains">Le texte contient</option>
                              <option value="colorScale">Échelle 3 couleurs</option>
                            </select>
                          </div>

                          {cfRuleType !== "colorScale" && (
                            <div className="flex items-center gap-2">
                              <span className="w-16 shrink-0 text-[11px] text-muted-foreground">
                                Valeur :
                              </span>
                              <input
                                data-testid="cf-rule-value-input"
                                value={cfRuleValue}
                                onChange={(e) => setCfRuleValue(e.target.value)}
                                placeholder="Valeur ou texte…"
                                className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs outline-none"
                              />
                            </div>
                          )}

                          {cfRuleType !== "colorScale" && (
                            <div className="flex items-center gap-2">
                              <span className="w-16 shrink-0 text-[11px] text-muted-foreground">
                                Style :
                              </span>
                              <select
                                data-testid="cf-style-preset-select"
                                value={cfStylePreset}
                                onChange={(e) => setCfStylePreset(e.target.value as any)}
                                className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs outline-none"
                              >
                                <option value="green">Vert clair / texte vert foncé</option>
                                <option value="red">Rouge clair / texte rouge foncé</option>
                                <option value="yellow">Jaune clair / texte jaune foncé</option>
                                <option value="blue">Bleu clair / texte bleu foncé</option>
                              </select>
                            </div>
                          )}

                          <Button
                            size="sm"
                            className="w-full h-7 text-xs gap-1 mt-1"
                            data-testid="cf-add-rule-btn"
                            onClick={handleAddConditionalRule}
                          >
                            <Plus className="size-3" />
                            Appliquer la règle
                          </Button>
                        </div>
                      </div>

                      {/* Active Rules List */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                            Règles actives (
                            {
                              conditionalRules.filter(
                                (r) => r.sheetName === currentActiveSheet?.name,
                              ).length
                            }
                            ) :
                          </span>
                          {conditionalRules.some(
                            (r) => r.sheetName === currentActiveSheet?.name,
                          ) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-5 text-[10px] text-destructive hover:text-destructive px-1"
                              data-testid="cf-clear-all-rules-btn"
                              onClick={handleClearAllConditionalRules}
                            >
                              Effacer tout
                            </Button>
                          )}
                        </div>

                        <div
                          data-testid="cf-active-rules-list"
                          className="max-h-36 overflow-y-auto space-y-1 rounded-md border border-border/40 p-1"
                        >
                          {conditionalRules.filter((r) => r.sheetName === currentActiveSheet?.name)
                            .length === 0 ? (
                            <div className="py-2 text-center text-[11px] text-muted-foreground">
                              Aucune règle sur cette feuille
                            </div>
                          ) : (
                            conditionalRules
                              .filter((r) => r.sheetName === currentActiveSheet?.name)
                              .map((rule) => (
                                <div
                                  key={rule.id}
                                  data-testid={`cf-rule-item-${rule.id}`}
                                  className="flex items-center justify-between rounded bg-muted/40 px-2 py-1 text-[11px]"
                                >
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span
                                      className="size-2.5 rounded-xs shrink-0 border border-black/10"
                                      style={{ backgroundColor: rule.bg ?? "#e2e8f0" }}
                                    />
                                    <span className="font-medium truncate">{rule.label}</span>
                                  </div>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="size-5 text-muted-foreground hover:text-destructive shrink-0"
                                    data-testid={`cf-delete-rule-btn-${rule.id}`}
                                    onClick={() => handleDeleteConditionalRule(rule.id)}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                </div>
                              ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <div
                  className={`min-h-0 flex-1 bg-muted/20 p-3 ${showAllSheets ? "space-y-4 overflow-auto" : "overflow-hidden"}`}
                >
                  {displayedSheets.map((sheet) => {
                    const page = sheetPages[sheet.id] ?? { row: 0, column: 0 };
                    const rowCount = Math.max(sheet.rowCount, 1);
                    const columnCount = Math.max(sheet.columnCount, 1);
                    const rowStart = page.row * ROWS_PER_PAGE;
                    const columnStart = page.column * COLUMNS_PER_PAGE;
                    const columns = domainColumns(sheet);
                    const filterThisSheet = sheet.id === currentActiveSheet?.id;
                    const rowNumbers = Array.from({ length: rowCount }, (_, index) => index + 1);
                    const dataRows = rowNumbers.slice(1).filter((rowNumber) => {
                      if (!filterThisSheet) return true;
                      if (columnFilter && columnFilter.query.trim()) {
                        const cellVal = cellInputValue(
                          sheet.getRow(rowNumber).getCell(columnFilter.column),
                        ).toLowerCase();
                        if (!cellVal.includes(columnFilter.query.toLowerCase())) return false;
                      }
                      const statusValue =
                        columns.status === null
                          ? ""
                          : cellInputValue(
                              sheet.getRow(rowNumber).getCell(columns.status),
                            ).toLowerCase();
                      const canalValue =
                        columns.canal === null
                          ? ""
                          : cellInputValue(
                              sheet.getRow(rowNumber).getCell(columns.canal),
                            ).toLowerCase();
                      return (
                        (!statusFilter ||
                          columns.status === null ||
                          statusValue === statusFilter.toLowerCase()) &&
                        (!canalFilter ||
                          columns.canal === null ||
                          canalValue === canalFilter.toLowerCase())
                      );
                    });
                    if (sort?.sheetId === sheet.id) {
                      dataRows.sort((a, b) => {
                        const left = sheet.getRow(a).getCell(sort.column).value;
                        const right = sheet.getRow(b).getCell(sort.column).value;
                        const aValue =
                          typeof left === "number"
                            ? left
                            : cellInputValue(sheet.getRow(a).getCell(sort.column));
                        const bValue =
                          typeof right === "number"
                            ? right
                            : cellInputValue(sheet.getRow(b).getCell(sort.column));
                        const order =
                          typeof aValue === "number" && typeof bValue === "number"
                            ? aValue - bValue
                            : String(aValue).localeCompare(String(bValue), "fr", { numeric: true });
                        return (sort.direction === "asc" ? order : -order) || a - b;
                      });
                    }
                    const viewRows = [1, ...dataRows];
                    const viewRowCount = viewRows.length;
                    const visibleRows = viewRows.slice(rowStart, rowStart + ROWS_PER_PAGE);
                    if (freezeHeader && rowStart > 0) visibleRows.unshift(1);
                    const frozenRowTop = `${Math.round(sheetZoom * 0.14 + 13)}px`;
                    return (
                      <section
                        key={sheet.id}
                        aria-label={sheet.name}
                        className={
                          showAllSheets ? "space-y-2" : "flex h-full min-h-0 flex-col gap-2"
                        }
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm font-semibold">{sheet.name}</h2>
                            <span className="text-[11px] tabular-nums text-muted-foreground">
                              {sheet.rowCount} lig. × {sheet.columnCount} col.
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 gap-1.5 text-xs text-emerald-700 dark:text-emerald-400"
                            onClick={() => {
                              if (showSheetChart && sheet.id === currentActiveSheet?.id) {
                                setShowSheetChart(false);
                              } else {
                                setActiveSheetId(sheet.id);
                                setShowSheetChart(true);
                              }
                            }}
                          >
                            <BarChart3 className="size-3.5" />
                            {showSheetChart && sheet.id === currentActiveSheet?.id
                              ? "Masquer le graphique"
                              : "Visualiser la feuille"}
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-0.5 text-[11px] text-muted-foreground">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            aria-label={`Lignes précédentes ${sheet.name}`}
                            disabled={page.row === 0}
                            onClick={() => setSheetPage(sheet.id, "row", page.row - 1)}
                          >
                            ← Lignes
                          </Button>
                          <span className="min-w-28 text-center tabular-nums">
                            Lignes {rowStart + 1}–{Math.min(rowStart + ROWS_PER_PAGE, viewRowCount)}{" "}
                            sur {viewRowCount}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            aria-label={`Lignes suivantes ${sheet.name}`}
                            disabled={rowStart + ROWS_PER_PAGE >= viewRowCount}
                            onClick={() => setSheetPage(sheet.id, "row", page.row + 1)}
                          >
                            Lignes →
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            aria-label={`Colonnes précédentes ${sheet.name}`}
                            disabled={page.column === 0}
                            onClick={() => setSheetPage(sheet.id, "column", page.column - 1)}
                          >
                            ← Colonnes
                          </Button>
                          <span className="min-w-28 text-center tabular-nums">
                            Colonnes {columnStart + 1}–
                            {Math.min(columnStart + COLUMNS_PER_PAGE, columnCount)} sur{" "}
                            {columnCount}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            aria-label={`Colonnes suivantes ${sheet.name}`}
                            disabled={columnStart + COLUMNS_PER_PAGE >= columnCount}
                            onClick={() => setSheetPage(sheet.id, "column", page.column + 1)}
                          >
                            Colonnes →
                          </Button>
                        </div>
                        <div
                          key={`${page.row}-${page.column}`}
                          role="region"
                          aria-label={`Grille de ${sheet.name}`}
                          className={`${showAllSheets ? "min-h-64" : "min-h-0 flex-1"} overflow-auto border border-border bg-background`}
                          style={{ maxHeight: "min(60vh, 36rem)" }}
                        >
                          <table
                            className="w-max min-w-full border-collapse"
                            style={{ fontSize: `${sheetZoom * 0.14}px` }}
                          >
                            <thead>
                              <tr>
                                <th
                                  aria-label="Numéro de ligne"
                                  className="sticky left-0 top-0 z-20 min-w-12 border border-border bg-muted/80 px-2 py-1.5"
                                />
                                {Array.from(
                                  { length: Math.min(columnCount - columnStart, COLUMNS_PER_PAGE) },
                                  (_, col) => {
                                    const colIdx = columnStart + col + 1;
                                    const colName = columnName(colIdx);
                                    const isColSelected = selectedColumn === colIdx;
                                    const colWidth = columnWidths[colIdx];
                                    return (
                                      <th
                                        key={col}
                                        scope="col"
                                        data-testid={`column-header-${colName}`}
                                        aria-selected={isColSelected}
                                        onClick={() =>
                                          setSelectedColumn(isColSelected ? null : colIdx)
                                        }
                                        onDoubleClick={autoFitColumns}
                                        style={
                                          colWidth
                                            ? { width: `${colWidth}px`, minWidth: `${colWidth}px` }
                                            : undefined
                                        }
                                        className={`sticky top-0 border border-border px-2 py-1.5 font-medium text-center select-none cursor-pointer transition-colors ${
                                          isColSelected
                                            ? "bg-emerald-100 text-emerald-900 border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200"
                                            : "bg-muted/80 hover:bg-muted text-foreground"
                                        }`}
                                        title={`Colonne ${colName} (Cliquer pour voir les statistiques, double-cliquer pour ajuster)`}
                                      >
                                        {colName}
                                      </th>
                                    );
                                  },
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {visibleRows.map((rowNumber) => {
                                const isFreezeRow = rowNumber === 1 && freezeHeader;
                                return (
                                  <tr
                                    key={rowNumber}
                                    className={
                                      isFreezeRow ? "bg-muted/95 font-semibold shadow-xs" : ""
                                    }
                                  >
                                    <th
                                      scope="row"
                                      className={`sticky left-0 border border-border px-2 py-1 text-right font-medium tabular-nums select-none ${
                                        isFreezeRow ? "top-7 z-20 bg-muted" : "bg-muted/80"
                                      }`}
                                      style={isFreezeRow ? { top: frozenRowTop } : undefined}
                                    >
                                      {rowNumber}
                                    </th>
                                    {Array.from(
                                      {
                                        length: Math.min(
                                          columnCount - columnStart,
                                          COLUMNS_PER_PAGE,
                                        ),
                                      },
                                      (_, col) => {
                                        const colIdx = columnStart + col + 1;
                                        const isColSelected = selectedColumn === colIdx;
                                        const colWidth = columnWidths[colIdx];
                                        const cell = sheet.getRow(rowNumber).getCell(colIdx);
                                        const address = `${sheet.name} ${cell.address}`;
                                        const cellVal = cellInputValue(cell);
                                        const isSelected =
                                          activeCell?.address === cell.address &&
                                          activeCell?.sheetName === sheet.name;
                                        const isStatus =
                                          highlightStatuses && columns.status === colIdx
                                            ? getStatusBadge(cellVal)
                                            : null;
                                        const customStyle = getCellStyle(cell);

                                        // ── Conditional Formatting evaluation ──
                                        const applicableRules = conditionalRules.filter(
                                          (r) => r.sheetName === sheet.name,
                                        );
                                        let cfBg: string | undefined;
                                        let cfColor: string | undefined;
                                        let matchedRuleId: string | undefined;

                                        if (applicableRules.length > 0) {
                                          const rawNum =
                                            typeof cell.value === "number"
                                              ? cell.value
                                              : Number(cellVal.trim());
                                          const isNumeric =
                                            !Number.isNaN(rawNum) && cellVal.trim() !== "";

                                          for (const rule of applicableRules) {
                                            if (
                                              rule.type === "greaterThan" &&
                                              isNumeric &&
                                              rule.value !== undefined
                                            ) {
                                              const threshold = Number(rule.value);
                                              if (!Number.isNaN(threshold) && rawNum > threshold) {
                                                cfBg = rule.bg;
                                                cfColor = rule.color;
                                                matchedRuleId = rule.id;
                                                break;
                                              }
                                            } else if (
                                              rule.type === "lessThan" &&
                                              isNumeric &&
                                              rule.value !== undefined
                                            ) {
                                              const threshold = Number(rule.value);
                                              if (!Number.isNaN(threshold) && rawNum < threshold) {
                                                cfBg = rule.bg;
                                                cfColor = rule.color;
                                                matchedRuleId = rule.id;
                                                break;
                                              }
                                            } else if (
                                              rule.type === "equalTo" &&
                                              rule.value !== undefined
                                            ) {
                                              if (
                                                cellVal.trim().toLowerCase() ===
                                                String(rule.value).trim().toLowerCase()
                                              ) {
                                                cfBg = rule.bg;
                                                cfColor = rule.color;
                                                matchedRuleId = rule.id;
                                                break;
                                              }
                                            } else if (rule.type === "textContains" && rule.value) {
                                              if (
                                                cellVal
                                                  .toLowerCase()
                                                  .includes(String(rule.value).toLowerCase())
                                              ) {
                                                cfBg = rule.bg;
                                                cfColor = rule.color;
                                                matchedRuleId = rule.id;
                                                break;
                                              }
                                            } else if (rule.type === "colorScale" && isNumeric) {
                                              const minVal = sheetMinMax[sheet.id]?.min ?? 0;
                                              const maxVal = sheetMinMax[sheet.id]?.max ?? 100;
                                              if (maxVal > minVal) {
                                                const ratio = Math.max(
                                                  0,
                                                  Math.min(
                                                    1,
                                                    (rawNum - minVal) / (maxVal - minVal),
                                                  ),
                                                );
                                                if (ratio <= 0.5) {
                                                  const t = ratio * 2;
                                                  const r = 254;
                                                  const g = Math.round(226 + (249 - 226) * t);
                                                  const b = Math.round(226 + (195 - 226) * t);
                                                  cfBg = `rgb(${r}, ${g}, ${b})`;
                                                } else {
                                                  const t = (ratio - 0.5) * 2;
                                                  const r = Math.round(254 + (220 - 254) * t);
                                                  const g = Math.round(249 + (252 - 249) * t);
                                                  const b = Math.round(195 + (231 - 195) * t);
                                                  cfBg = `rgb(${r}, ${g}, ${b})`;
                                                }
                                                cfColor = "#0f172a";
                                                matchedRuleId = rule.id;
                                                break;
                                              }
                                            }
                                          }
                                        }

                                        const cellCommentsForThis = cellComments.filter(
                                          (c) =>
                                            c.sheetName === sheet.name &&
                                            c.address === cell.address,
                                        );
                                        const hasActiveComment = cellCommentsForThis.some(
                                          (c) => !c.resolved,
                                        );

                                        return (
                                          <td
                                            key={col}
                                            data-testid={`cell-td-${cell.address}`}
                                            data-cf-matched={matchedRuleId}
                                            className={`border border-border/70 p-0 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 ${
                                              isFreezeRow ? "sticky z-10 bg-muted/95" : "relative"
                                            } ${
                                              isSelected
                                                ? "z-10 ring-2 ring-emerald-700 ring-inset"
                                                : isColSelected
                                                  ? "bg-emerald-50/20 dark:bg-emerald-950/10"
                                                  : ""
                                            } ${isStatus ? isStatus.bg : ""}`}
                                            style={{
                                              backgroundColor:
                                                cfBg ??
                                                (isColSelected && !customStyle.backgroundColor
                                                  ? "rgba(16, 185, 129, 0.05)"
                                                  : customStyle.backgroundColor),
                                              top: isFreezeRow ? frozenRowTop : undefined,
                                              width: colWidth ? `${colWidth}px` : undefined,
                                              minWidth: colWidth ? `${colWidth}px` : undefined,
                                            }}
                                          >
                                            <div className="relative flex items-center">
                                              {cellCommentsForThis.length > 0 && (
                                                <span
                                                  data-testid={`cell-comment-indicator-${cell.address}`}
                                                  title={`${cellCommentsForThis.length} commentaire(s)${hasActiveComment ? " (non résolu)" : " (résolu)"}`}
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActiveCell({
                                                      sheetName: sheet.name,
                                                      address: cell.address,
                                                      value: cellVal,
                                                    });
                                                    setShowCommentsDrawer(true);
                                                  }}
                                                  className={`absolute top-0 right-0 size-0 border-t-[8px] border-l-[8px] border-l-transparent cursor-pointer z-20 ${
                                                    hasActiveComment
                                                      ? "border-t-amber-500"
                                                      : "border-t-emerald-500"
                                                  }`}
                                                />
                                              )}
                                              {isStatus && (
                                                <span
                                                  title={isStatus.label}
                                                  className={`ml-1 size-1.5 shrink-0 rounded-full ${isStatus.dot}`}
                                                />
                                              )}
                                              <input
                                                aria-label={address}
                                                className={`min-w-28 bg-transparent px-2 py-1.5 outline-none ${
                                                  isStatus ? `${isStatus.text} font-medium` : ""
                                                }`}
                                                style={{
                                                  fontSize: "inherit",
                                                  minWidth: colWidth
                                                    ? `${colWidth - 16}px`
                                                    : `${(7 * sheetZoom) / 100}rem`,
                                                  fontWeight: customStyle.fontWeight,
                                                  fontStyle: customStyle.fontStyle,
                                                  textAlign: customStyle.textAlign,
                                                  color: cfColor ?? customStyle.color,
                                                }}
                                                value={cellVal}
                                                readOnly={!canEdit}
                                                onFocus={() => {
                                                  setActiveCell({
                                                    sheetName: sheet.name,
                                                    address: cell.address,
                                                    value: cellVal,
                                                  });
                                                }}
                                                onChange={(event) => {
                                                  if (!canEdit) return;
                                                  const prevVal = cellVal;
                                                  const curFont = cell.font
                                                    ? { ...cell.font }
                                                    : undefined;
                                                  const curAlign = cell.alignment
                                                    ? { ...cell.alignment }
                                                    : undefined;
                                                  const curFill = cell.fill
                                                    ? JSON.parse(JSON.stringify(cell.fill))
                                                    : undefined;
                                                  setUndoStack((prev) => [
                                                    ...prev,
                                                    {
                                                      type: "excel",
                                                      sheetName: sheet.name,
                                                      address: cell.address,
                                                      prevValue: prevVal,
                                                      prevNumFmt: cell.numFmt,
                                                      prevFont: curFont,
                                                      prevAlign: curAlign,
                                                      prevFill: curFill,
                                                    },
                                                  ]);
                                                  setRedoStack([]);
                                                  setCellInput(
                                                    cell,
                                                    event.target.value,
                                                    file.kind !== "csv",
                                                  );
                                                  setActiveCell({
                                                    sheetName: sheet.name,
                                                    address: cell.address,
                                                    value: event.target.value,
                                                  });
                                                  markDirty();
                                                }}
                                              />
                                            </div>
                                          </td>
                                        );
                                      },
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    );
                  })}
                </div>

                {showCommentsDrawer && (
                  <aside
                    data-testid="spreadsheet-comments-drawer"
                    className="w-80 border-l border-border bg-card flex flex-col shrink-0 overflow-hidden shadow-xs"
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-border p-3">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="size-4 text-amber-500" />
                        <span className="text-xs font-semibold text-foreground">
                          Commentaires & Notes
                        </span>
                        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                          {cellComments.length}
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                        data-testid="comments-drawer-close-btn"
                        onClick={() => setShowCommentsDrawer(false)}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>

                    {/* Filter tabs */}
                    <div className="flex items-center gap-1 border-b border-border/60 bg-muted/30 px-3 py-1.5 text-[11px]">
                      <button
                        type="button"
                        data-testid="comments-filter-all"
                        onClick={() => setCommentsFilter("all")}
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          commentsFilter === "all"
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Tous ({cellComments.length})
                      </button>
                      <button
                        type="button"
                        data-testid="comments-filter-active"
                        onClick={() => setCommentsFilter("active")}
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          commentsFilter === "active"
                            ? "bg-background text-amber-600 dark:text-amber-400 shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Actifs ({cellComments.filter((c) => !c.resolved).length})
                      </button>
                      <button
                        type="button"
                        data-testid="comments-filter-resolved"
                        onClick={() => setCommentsFilter("resolved")}
                        className={`rounded px-2 py-0.5 font-medium transition-colors ${
                          commentsFilter === "resolved"
                            ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Résolus ({cellComments.filter((c) => c.resolved).length})
                      </button>
                    </div>

                    {/* Add Comment Input */}
                    <div className="border-b border-border/80 bg-background p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-muted-foreground">
                          {activeCell
                            ? `${activeCell.sheetName} · Cellule ${activeCell.address}`
                            : "Sélectionnez une cellule"}
                        </span>
                        {activeCell && (
                          <span className="rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground">
                            {activeCell.value || "(vide)"}
                          </span>
                        )}
                      </div>
                      <textarea
                        data-testid="new-cell-comment-input"
                        rows={2}
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        placeholder={
                          activeCell
                            ? `Ajouter une remarque pour ${activeCell.address}…`
                            : "Cliquez d'abord sur une cellule…"
                        }
                        disabled={!activeCell}
                        className="w-full resize-none rounded border border-border/80 bg-background p-2 text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                      />
                      <Button
                        size="sm"
                        data-testid="submit-cell-comment-btn"
                        disabled={!activeCell || !newCommentText.trim()}
                        onClick={() => handleAddComment(newCommentText)}
                        className="w-full h-7 text-xs gap-1.5"
                      >
                        <Plus className="size-3.5" />
                        <span>Ajouter le commentaire</span>
                      </Button>
                    </div>

                    {/* Comments list */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                      {filteredComments.length === 0 ? (
                        <div className="py-8 text-center text-xs text-muted-foreground">
                          <MessageSquare className="mx-auto mb-2 size-6 text-muted-foreground/40" />
                          <p>Aucun commentaire dans cette vue.</p>
                          <p className="mt-1 text-[11px] text-muted-foreground/70">
                            Sélectionnez une cellule pour lui associer une note d'équipe.
                          </p>
                        </div>
                      ) : (
                        filteredComments.map((comment) => (
                          <div
                            key={comment.id}
                            data-testid={`cell-comment-item-${comment.id}`}
                            className={`rounded-lg border p-2.5 text-xs transition-colors space-y-1.5 ${
                              comment.resolved
                                ? "border-border/50 bg-muted/20 opacity-75"
                                : "border-border/80 bg-card shadow-2xs"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => {
                                  const targetSheet = workbook.worksheets.find(
                                    (s) => s.name === comment.sheetName,
                                  );
                                  if (targetSheet) {
                                    setActiveSheetId(targetSheet.id);
                                    const cell = targetSheet.getCell(comment.address);
                                    setActiveCell({
                                      sheetName: comment.sheetName,
                                      address: comment.address,
                                      value: cellInputValue(cell),
                                    });
                                  }
                                }}
                                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                              >
                                <span className="font-mono bg-emerald-500/10 px-1 py-0.5 rounded text-[10px]">
                                  {comment.sheetName}!{comment.address}
                                </span>
                              </button>
                              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <span>{comment.author}</span>
                                <span>·</span>
                                <span>{comment.createdAt}</span>
                              </div>
                            </div>

                            <p className="text-foreground whitespace-pre-wrap leading-relaxed text-xs">
                              {comment.text}
                            </p>

                            <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px]">
                              <button
                                type="button"
                                data-testid={`toggle-resolve-comment-${comment.id}`}
                                onClick={() => handleToggleResolveComment(comment.id)}
                                className={`flex items-center gap-1 font-medium ${
                                  comment.resolved
                                    ? "text-muted-foreground hover:text-foreground"
                                    : "text-emerald-600 dark:text-emerald-400 hover:text-emerald-700"
                                }`}
                              >
                                <CheckCircle2 className="size-3" />
                                {comment.resolved ? "Rouvrir" : "Résoudre"}
                              </button>

                              <button
                                type="button"
                                data-testid={`delete-comment-${comment.id}`}
                                onClick={() => handleDeleteComment(comment.id)}
                                className="text-muted-foreground hover:text-rose-600 p-0.5 rounded transition-colors"
                                title="Supprimer le commentaire"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </aside>
                )}
              </div>

              {/* ── Sheet Tabs Strip & Status Bar ── */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-3 text-xs">
                <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
                  {workbook.worksheets.map((s) => {
                    const isActive = (activeSheetId ?? workbook.worksheets[0]?.id) === s.id;
                    return (
                      <div key={s.id} className="group relative flex items-center">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSheetId(s.id);
                            setShowAllSheets(false);
                          }}
                          onDoubleClick={() => {
                            if (!canEdit || file.kind === "csv") return;
                            const newName = window.prompt("Nom de la feuille :", s.name);
                            if (newName && newName.trim() && newName.trim() !== s.name) {
                              s.name = newName.trim();
                              markDirty();
                            }
                          }}
                          title="Double-cliquer pour renommer"
                          className={`flex items-center gap-1.5 border-b-2 px-3 py-2 font-medium transition-colors ${
                            isActive && !showAllSheets
                              ? "border-emerald-700 bg-emerald-50/60 font-semibold text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300"
                              : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                          }`}
                        >
                          <span className="truncate max-w-[120px]">{s.name}</span>
                        </button>
                        {canEdit && file.kind !== "csv" && workbook.worksheets.length > 1 && (
                          <button
                            type="button"
                            className="hidden group-hover:flex items-center justify-center h-4 w-4 rounded-full text-muted-foreground hover:text-red-600 hover:bg-red-50 -ml-1 mr-1"
                            title={`Supprimer ${s.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(`Supprimer la feuille "${s.name}" ?`)) {
                                workbook.removeWorksheet(s.id);
                                const remaining = workbook.worksheets[0];
                                if (remaining) setActiveSheetId(remaining.id);
                                markDirty();
                              }
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {workbook.worksheets.length > 1 && (
                    <Button
                      size="sm"
                      variant={showAllSheets ? "default" : "ghost"}
                      className="ml-1 h-7 px-2 text-[11px]"
                      onClick={() => setShowAllSheets((v) => !v)}
                    >
                      {showAllSheets ? "✓ Toutes" : "Toutes"}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                    aria-label="Ajouter une feuille"
                    title="Ajouter une feuille"
                    disabled={!canEdit || file.kind === "csv"}
                    onClick={() => {
                      const newIndex = workbook.worksheets.length + 1;
                      const newSheet = workbook.addWorksheet(`Feuille ${newIndex}`);
                      setActiveSheetId(newSheet.id);
                      setShowAllSheets(false);
                      markDirty();
                    }}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>

                {/* Status info & active cell coordinates */}
                <div className="flex items-center gap-3 py-2 text-[11px] text-muted-foreground">
                  {selectedColumnStats && (
                    <div
                      data-testid="spreadsheet-column-stats-bar"
                      className="flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-emerald-800 dark:text-emerald-300 font-mono text-[10px]"
                    >
                      <span className="font-bold">Col {selectedColumnStats.colLetter}</span>
                      <span>·</span>
                      <span>Nb : {selectedColumnStats.count}</span>
                      {selectedColumnStats.numericCount > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            Somme :{" "}
                            {selectedColumnStats.sum?.toLocaleString("fr-FR", {
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span>·</span>
                          <span>
                            Moy :{" "}
                            {selectedColumnStats.avg?.toLocaleString("fr-FR", {
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span>·</span>
                          <span>
                            Min :{" "}
                            {selectedColumnStats.min?.toLocaleString("fr-FR", {
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span>·</span>
                          <span>
                            Max :{" "}
                            {selectedColumnStats.max?.toLocaleString("fr-FR", {
                              maximumFractionDigits: 2,
                            })}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedColumn(null)}
                        className="ml-1 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Fermer les statistiques de colonne"
                      >
                        ×
                      </button>
                    </div>
                  )}
                  {activeCell && (
                    <span className="font-mono">
                      Sélection : <strong className="text-foreground">{activeCell.address}</strong>
                    </span>
                  )}
                  {currentActiveSheet && (
                    <span>
                      {currentActiveSheet.rowCount} lig. · {currentActiveSheet.columnCount} col.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {entries && editing && (
            <div className="min-h-0 flex-1 overflow-auto bg-muted/25 p-4 sm:p-6">
              {file.kind === "docx" ? (
                <WordEditingWorkspace
                  blocks={blocks}
                  readOnly={!canEdit}
                  onChange={(index, text) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, position) =>
                        position === index ? { ...item, text } : item,
                      ),
                    );
                    markDirty();
                  }}
                  onAddBlock={(page, heading) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) => [
                      ...current,
                      {
                        file: "word/document.xml",
                        index: current.length,
                        label: heading
                          ? `Titre ${current.length + 1}`
                          : `Paragraphe ${current.length + 1}`,
                        text: heading ? "Nouveau titre" : "Nouveau paragraphe...",
                        page,
                        heading,
                        align: "left",
                      },
                    ]);
                    markDirty();
                  }}
                  onRemoveBlock={(index) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) => current.filter((_, i) => i !== index));
                    markDirty();
                  }}
                  onToggleHeading={(index) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, heading: !item.heading } : item,
                      ),
                    );
                    markDirty();
                  }}
                  onChangeAlign={(index, align) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) => (i === index ? { ...item, align } : item)),
                    );
                    markDirty();
                  }}
                  onToggleStyle={(index, style) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, [style]: !item[style] } : item,
                      ),
                    );
                    markDirty();
                  }}
                  onSetColor={(index, color, fill) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) => (i === index ? { ...item, color, fill } : item)),
                    );
                    markDirty();
                  }}
                  onToggleList={(index, listType) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) =>
                        i === index
                          ? {
                              ...item,
                              listType: item.listType === listType ? undefined : listType,
                            }
                          : item,
                      ),
                    );
                    markDirty();
                  }}
                  onAddTable={(page) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) => [
                      ...current,
                      {
                        file: "word/document.xml",
                        index: current.length,
                        label: `Tableau ${current.length + 1}`,
                        text: "",
                        page,
                        table: {
                          headers: ["Colonne 1", "Colonne 2", "Colonne 3"],
                          rows: [
                            ["Donnée 1", "Donnée 2", "Donnée 3"],
                            ["Donnée 4", "Donnée 5", "Donnée 6"],
                          ],
                        },
                      },
                    ]);
                    markDirty();
                  }}
                  onUpdateTable={(index, table) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) =>
                      current.map((item, i) => (i === index ? { ...item, table } : item)),
                    );
                    markDirty();
                  }}
                  onRemoveTable={(index) => {
                    setUndoStack((prev) => [...prev, { type: "word", blocks: [...blocks] }]);
                    setRedoStack([]);
                    setBlocks((current) => current.filter((_, i) => i !== index));
                    markDirty();
                  }}
                />
              ) : (
                <PowerPointEditingWorkspace
                  blocks={blocks}
                  images={images}
                  fileName={file.name}
                  pageCount={
                    entries.filter(
                      (entry) =>
                        /^ppt\/slides\/slide\d+\.xml$/.test(entry.name) &&
                        !deletedSlides.has(entry.name),
                    ).length
                  }
                  readOnly={!canEdit}
                  onChange={(index, text) => {
                    recordPowerPointUndo();
                    setBlocks((current) =>
                      current.map((item, position) =>
                        position === index ? { ...item, text } : item,
                      ),
                    );
                    markDirty();
                  }}
                  onAddSlide={() => {
                    recordPowerPointUndo();
                    const currentSlides = entries.filter((entry) =>
                      /^ppt\/slides\/slide\d+\.xml$/.test(entry.name),
                    ).length;
                    const newSlideNum =
                      Math.max(
                        currentSlides,
                        blocks.reduce((max, b) => Math.max(max, b.page), 0),
                      ) + 1;
                    setBlocks((current) => [
                      ...current,
                      {
                        file: `ppt/slides/slide${newSlideNum}.xml`,
                        index: 0,
                        label: `Diapositive ${newSlideNum} · Titre`,
                        text: `Diapositive ${newSlideNum}`,
                        page: newSlideNum,
                        heading: true,
                        box: { left: 10, top: 12, width: 80, height: 16 },
                      },
                      {
                        file: `ppt/slides/slide${newSlideNum}.xml`,
                        index: 1,
                        label: `Diapositive ${newSlideNum} · Zone 1`,
                        text: "Contenu de la diapositive...",
                        page: newSlideNum,
                        heading: false,
                        box: { left: 10, top: 34, width: 80, height: 40 },
                      },
                    ]);
                    markDirty();
                  }}
                  onDuplicateSlide={(page) => {
                    recordPowerPointUndo();
                    const currentMax = Math.max(
                      entries.filter((entry) => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name))
                        .length,
                      blocks.reduce((max, b) => Math.max(max, b.page), 0),
                    );
                    const newPage = currentMax + 1;
                    const pageBlocks = blocks.filter((b) => b.page === page);
                    const duplicated = pageBlocks.map((b, i) => ({
                      ...b,
                      file: `ppt/slides/slide${newPage}.xml`,
                      page: newPage,
                      index: i,
                      label: b.label.replace(`Diapositive ${page}`, `Diapositive ${newPage}`),
                    }));
                    const sourceName = pageBlocks[0]?.file ?? `ppt/slides/slide${page}.xml`;
                    setDuplicateSources((current) =>
                      new Map(current).set(`ppt/slides/slide${newPage}.xml`, sourceName),
                    );
                    setBlocks((current) => [...current, ...duplicated]);
                    markDirty();
                  }}
                  onDeleteSlide={(page) => {
                    recordPowerPointUndo();
                    const slideNames = entries
                      .filter(
                        (entry) =>
                          /^ppt\/slides\/slide\d+\.xml$/.test(entry.name) &&
                          !deletedSlides.has(entry.name),
                      )
                      .map((entry) => entry.name);
                    const name =
                      blocks.find((block) => block.page === page)?.file ?? slideNames[page - 1];
                    if (name && entries.some((entry) => entry.name === name))
                      setDeletedSlides((current) => new Set([...current, name]));
                    setBlocks((current) =>
                      current
                        .filter((b) => b.page !== page)
                        .map((b) => (b.page > page ? { ...b, page: b.page - 1 } : b)),
                    );
                    markDirty();
                  }}
                  onMoveSlide={(page, direction) => {
                    recordPowerPointUndo();
                    const sortedPages = Array.from(new Set(blocks.map((b) => b.page))).sort(
                      (a, b) => a - b,
                    );
                    const idx = sortedPages.indexOf(page);
                    if (idx === -1) return;
                    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
                    if (targetIdx < 0 || targetIdx >= sortedPages.length) return;
                    const targetPage = sortedPages[targetIdx];
                    setBlocks((current) =>
                      current.map((b) => {
                        if (b.page === page) {
                          return {
                            ...b,
                            page: targetPage,
                            label: b.label.replace(
                              `Diapositive ${page}`,
                              `Diapositive ${targetPage}`,
                            ),
                          };
                        }
                        if (b.page === targetPage) {
                          return {
                            ...b,
                            page,
                            label: b.label.replace(
                              `Diapositive ${targetPage}`,
                              `Diapositive ${page}`,
                            ),
                          };
                        }
                        return b;
                      }),
                    );
                    markDirty();
                  }}
                  onAddTextBlock={(page, heading) => {
                    recordPowerPointUndo();
                    const pageBlocks = blocks.filter((b) => b.page === page);
                    const newIndex = pageBlocks.length;
                    setBlocks((current) => [
                      ...current,
                      {
                        file: `ppt/slides/slide${page}.xml`,
                        index: newIndex,
                        label: `Diapositive ${page} · ${heading ? "Titre" : `Zone ${newIndex + 1}`}`,
                        text: heading ? "Titre de section" : "Zone de texte additionnelle...",
                        page,
                        heading,
                        box: heading
                          ? { left: 10, top: 10, width: 80, height: 14 }
                          : {
                              left: 10,
                              top: Math.min(75, 25 + newIndex * 15),
                              width: 80,
                              height: 14,
                            },
                      },
                    ]);
                    markDirty();
                  }}
                  onDeleteBlock={(index) => {
                    recordPowerPointUndo();
                    setBlocks((current) => current.filter((_, i) => i !== index));
                    markDirty();
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* ── Lot D: Moudir Copilot Side Drawer ── */}
        {showMoudir && (
          <aside className="w-80 shrink-0 border-l border-border bg-card flex flex-col shadow-lg z-30 print:hidden">
            <div className="flex items-center justify-between border-b border-border/80 px-3 py-2.5 bg-muted/30">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-lg bg-purple-600 text-white shadow-xs">
                  <Sparkles className="size-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-foreground">Copilote Moudir</h3>
                  <p className="text-[10px] text-muted-foreground">
                    Outils basés sur le fichier ouvert
                  </p>
                </div>
              </div>
              <Button
                size="icon-xs"
                variant="ghost"
                className="size-6 text-muted-foreground hover:text-foreground"
                onClick={() => setShowMoudir(false)}
                title="Fermer le copilote"
              >
                <X className="size-3.5" />
              </Button>
            </div>

            {/* Quick action chips */}
            <div className="border-b border-border/60 p-2.5 bg-background">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Actions rapides :
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {file.kind === "xlsx" || file.kind === "csv" ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Analyser les chiffres de la feuille")}
                    >
                      📊 Analyser les chiffres
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Conseils de mise en forme")}
                    >
                      🎨 Mettre en forme
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Vérifier les anomalies")}
                    >
                      🔍 Détecter anomalies
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Résumer le document")}
                    >
                      📝 Résumer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Corriger et améliorer le ton")}
                    >
                      ✨ Améliorer le style
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[11px] px-2 border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950"
                      onClick={() => handleMoudirSend("Générer une conclusion")}
                    >
                      ➕ Conclure
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              {moudirMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                      <Bot className="size-3.5" />
                    </div>
                  )}
                  <div
                    className={`rounded-lg p-2.5 text-xs whitespace-pre-wrap leading-relaxed max-w-[85%] ${
                      msg.role === "user"
                        ? "bg-purple-600 text-white rounded-br-xs"
                        : "bg-muted/70 text-foreground border border-border/60 rounded-bl-xs"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>

            {/* Chat input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleMoudirSend();
              }}
              className="p-2.5 border-t border-border bg-background flex items-center gap-1.5"
            >
              <input
                type="text"
                placeholder="Demandez à Moudir…"
                value={moudirChatInput}
                onChange={(e) => setMoudirChatInput(e.target.value)}
                className="flex-1 h-8 rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:border-purple-600"
              />
              <Button
                type="submit"
                size="icon-xs"
                disabled={!moudirChatInput.trim()}
                className="size-8 bg-purple-600 hover:bg-purple-700 text-white"
                title="Envoyer"
              >
                <Send className="size-3.5" />
              </Button>
            </form>
          </aside>
        )}

        {/* ── Milestone 16: Version History Drawer ── */}
        {showHistory && (
          <aside
            data-testid="file-version-history-drawer"
            className="w-84 shrink-0 border-l border-border bg-card flex flex-col shadow-lg z-30 print:hidden"
          >
            <div className="flex items-center justify-between border-b border-border/80 px-3 py-2.5 bg-muted/30">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                  <History className="size-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-foreground">Historique des versions</h3>
                  <p className="text-[10px] text-muted-foreground truncate max-w-[170px]">
                    {file.name}
                  </p>
                </div>
              </div>
              <Button
                size="icon-xs"
                variant="ghost"
                className="size-6 text-muted-foreground hover:text-foreground"
                onClick={() => setShowHistory(false)}
                title="Fermer l'historique"
              >
                <X className="size-3.5" />
              </Button>
            </div>

            {/* Manual Checkpoint creation form */}
            <div className="p-3 border-b border-border/60 bg-muted/20 space-y-2">
              <label
                htmlFor="checkpoint-label-input"
                className="text-[11px] font-medium text-foreground block"
              >
                Créer un point de sauvegarde
              </label>
              <div className="flex gap-1.5">
                <input
                  id="checkpoint-label-input"
                  type="text"
                  placeholder="Nom de la version (optionnel)…"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleCreateCheckpoint();
                    }
                  }}
                  className="flex-1 h-7 rounded-md border border-input bg-background px-2 text-xs outline-none focus:border-blue-600"
                />
                <Button
                  size="sm"
                  variant="outline"
                  data-testid="create-checkpoint-btn"
                  className="h-7 text-xs px-2.5 bg-background hover:bg-muted font-medium"
                  onClick={handleCreateCheckpoint}
                  disabled={!targetFileId}
                >
                  Sauvegarder
                </Button>
              </div>
            </div>

            {/* Version items list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
              {versions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center text-muted-foreground">
                  <Clock className="size-8 stroke-[1.5] text-muted-foreground/50 mb-2" />
                  <p className="text-xs font-medium text-foreground">Aucune version archivée</p>
                  <p className="text-[11px] mt-1 max-w-[200px] text-muted-foreground">
                    Une version est automatiquement archivée à chaque enregistrement de ce document.
                  </p>
                </div>
              ) : (
                versions.map((ver, idx) => (
                  <div
                    key={ver.id}
                    className="p-2.5 rounded-lg border border-border/70 bg-background hover:border-border transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-foreground text-xs block truncate">
                          {ver.label || `Version #${versions.length - idx}`}
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          {new Date(ver.timestamp).toLocaleString("fr-FR", {
                            dateStyle: "short",
                            timeStyle: "medium",
                          })}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground shrink-0 rounded bg-muted/60 px-1 py-0.5 font-mono">
                        {(ver.size / 1024).toFixed(1)} Ko
                      </span>
                    </div>
                    <div className="pt-1 flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        data-testid={`restore-version-${ver.id}`}
                        className="h-6 text-[11px] gap-1 px-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        onClick={() => handleRestoreVersion(ver.id)}
                      >
                        <RotateCcw className="size-3" />
                        Restaurer
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
