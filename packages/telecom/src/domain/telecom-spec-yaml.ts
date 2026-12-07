import type { TelecomSpec } from "./telecom-spec-schema";

type YamlValue = string | number | boolean | null | undefined | YamlValue[] | YamlRecord;
interface YamlRecord {
  [key: string]: YamlValue;
}

const RESERVED_PLAIN = /^(?:y|n|yes|no|true|false|on|off|null|~)$/i;
/** Longer scalar lists are written one item per line. */
const MAX_FLOW_WIDTH = 100;
const SAFE_PLAIN = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 _./()&+-]*$/;

function scalar(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value !== "string") {
    return String(value);
  }
  // Digit-only strings such as MSISDNs must stay strings, so they are always quoted.
  if (SAFE_PLAIN.test(value) && !value.endsWith(" ") && !RESERVED_PLAIN.test(value)) {
    return value;
  }
  return JSON.stringify(value);
}

function isRecord(value: YamlValue): value is YamlRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isScalarList(value: YamlValue[]): boolean {
  return value.every((item) => !isRecord(item) && !Array.isArray(item));
}

function emitRecord(record: YamlRecord, indent: string): string[] {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined) {
      continue;
    }
    if (Array.isArray(value)) {
      const flow = `${indent}${key}: [${value.map((item) => scalar(item as string)).join(", ")}]`;
      if (value.length === 0 || (isScalarList(value) && flow.length <= MAX_FLOW_WIDTH)) {
        lines.push(flow);
      } else {
        lines.push(`${indent}${key}:`);
        for (const item of value) {
          lines.push(...emitListItem(item, `${indent}  `));
        }
      }
    } else if (isRecord(value)) {
      lines.push(`${indent}${key}:`);
      lines.push(...emitRecord(value, `${indent}  `));
    } else {
      lines.push(`${indent}${key}: ${scalar(value)}`);
    }
  }
  return lines;
}

function emitListItem(item: YamlValue, indent: string): string[] {
  if (!isRecord(item)) {
    return [`${indent}- ${scalar(item as string)}`];
  }
  const [first, ...rest] = emitRecord(item, `${indent}  `);
  if (first === undefined) {
    return [`${indent}- {}`];
  }
  return [`${indent}- ${first.trimStart()}`, ...rest];
}

/**
 * Serializes a complete telecom spec as readable YAML, in spec order. The file
 * written from the configuration tabs is the whole spec, so it is the single
 * source of truth for statuses, channels and revenue flags.
 */
export function toSpecYaml(spec: TelecomSpec): string {
  const header = [
    `# Spécification Recharge — version ${spec.version} du ${spec.specDate}`,
    "# Source unique des statuts, canaux et types de recharge du rapport.",
    "# Modifiable ici ou depuis les onglets de configuration.",
    "",
  ];
  return `${[...header, ...emitRecord(spec as unknown as YamlRecord, "")].join("\n")}\n`;
}
