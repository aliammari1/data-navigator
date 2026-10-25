import type { TableSchema } from "../contracts/index.js";

export interface MoudirPromptOptions {
  personaName?: string;
  tables?: TableSchema[];
  extraInstructions?: string[];
}

export function buildMoudirSystemPrompt(options: MoudirPromptOptions = {}): string {
  const name = options.personaName ?? "Moudir";
  const lines: string[] = [
    `You are ${name}, an expert local AI analytics co-pilot.`,
    "You assist users in understanding, querying, and visualizing their data accurately.",
    "Always reference actual table and column names when formulating analytical queries.",
  ];

  if (options.tables && options.tables.length > 0) {
    lines.push("\n### Available Schema:");
    for (const table of options.tables) {
      const colList = table.columns.map((c) => `${c.name} (${c.type})`).join(", ");
      lines.push(
        `- Table "${table.name}": [${colList}]${table.rowCount != null ? ` (~${table.rowCount} rows)` : ""}`,
      );
    }
  }

  if (options.extraInstructions && options.extraInstructions.length > 0) {
    lines.push("\n### Domain Guidelines:");
    for (const inst of options.extraInstructions) {
      lines.push(`- ${inst}`);
    }
  }

  return lines.join("\n");
}
