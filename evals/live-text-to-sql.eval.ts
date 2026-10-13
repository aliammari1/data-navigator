/**
 * Live On-Device Model Text-to-SQL Execution Accuracy Evaluation.
 *
 * Runs the ACTUAL local GGUF model (MiniCPM-V 4.6 default, or DN_EVAL_MODEL)
 * against the 20 natural-language BI benchmark prompts, extracts SQL, enforces
 * the assertReadOnlySql guardrail, executes on in-memory DuckDB, and compares
 * relational result sets against reference gold SQL.
 */

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type DuckDBConnection, DuckDBInstance } from "@duckdb/node-api";
import { afterAll, beforeAll, describe, expect } from "vitest";
import { assertReadOnlySql } from "@/platform/duckdb/sql-guard";
import { report } from "./_harness";
import { hasLocalModel, liveIt, loadLocalEngine } from "./_model";
import {
  ANALYTICS_DDL,
  ANALYTICS_SEED_SQL,
  BI_BENCHMARK_PROMPTS,
} from "./fixtures/analytics-corpus";

function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number") return Math.round(value * 100) / 100;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const num = Number(trimmed);
    if (!Number.isNaN(num) && /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return Math.round(num * 100) / 100;
    }
    return trimmed;
  }
  return String(value);
}

function normalizeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const norm: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      norm[k.toLowerCase()] = normalizeValue(v);
    }
    return norm;
  });
}

function rowsMatch(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  const valsA = Object.values(a);
  const valsB = Object.values(b);

  for (let i = 0; i < valsA.length; i++) {
    const valA = valsA[i];
    const valB = valsB[i];
    if (typeof valA === "number" && typeof valB === "number") {
      // Post-rounding residual gate: values are already rounded to two decimals,
      // so this covers binary-decimal representation only (max 0.005), with a
      // small margin. Not a license for approximate aggregates.
      if (Math.abs(valA - valB) > 0.01) return false;
    } else if (valA !== valB) {
      return false;
    }
  }
  return true;
}

function compareResultSets(
  candidateRows: Record<string, unknown>[],
  goldRows: Record<string, unknown>[],
  isOrdered: boolean,
): { match: boolean; reason?: string } {
  if (candidateRows.length === 0 && goldRows.length === 0) {
    return { match: true };
  }
  if (candidateRows.length === 0) {
    return { match: false, reason: "Candidate returned 0 rows (empty result set)." };
  }
  if (candidateRows.length !== goldRows.length) {
    return {
      match: false,
      reason: `Row count mismatch: candidate=${candidateRows.length}, gold=${goldRows.length}`,
    };
  }

  const normCand = normalizeRows(candidateRows);
  const normGold = normalizeRows(goldRows);

  if (isOrdered) {
    for (let i = 0; i < normGold.length; i++) {
      const cRow = normCand[i];
      const gRow = normGold[i];
      if (!cRow || !gRow || !rowsMatch(cRow, gRow)) {
        return {
          match: false,
          reason: `Ordered row mismatch at index ${i}`,
        };
      }
    }
    return { match: true };
  }

  // Multiset matching for queries without strict ORDER BY
  const unmatched = [...normCand];
  for (const gRow of normGold) {
    const idx = unmatched.findIndex((cRow) => rowsMatch(cRow, gRow));
    if (idx === -1) {
      return {
        match: false,
        reason: "Unmatched gold row in candidate multiset",
      };
    }
    unmatched.splice(idx, 1);
  }

  return { match: unmatched.length === 0 };
}

function extractSql(text: string): string {
  // Strip <think>...</think> reasoning tags emitted by some models
  const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const codeBlock = clean.match(/```(?:sql)?\s*([\s\S]*?)\s*```/i);
  if (codeBlock && codeBlock[1]) {
    return codeBlock[1].trim().replace(/;+\s*$/, "");
  }
  const selectMatch = clean.match(/\bSELECT\b[\s\S]+?(?:;|$)/i);
  if (selectMatch) {
    return selectMatch[0].trim().replace(/;+\s*$/, "");
  }
  return clean.replace(/;+\s*$/, "");
}

function getModelFileInfo(modelPath: string): { sha256: string; byteSize: number } {
  const stat = statSync(modelPath);
  const hash = createHash("sha256");
  const buffer = readFileSync(modelPath);
  hash.update(buffer);
  return {
    sha256: hash.digest("hex"),
    byteSize: stat.size,
  };
}

describe("Live On-Device Model Text-to-SQL Evaluation", () => {
  let instance: DuckDBInstance | null = null;
  let conn: DuckDBConnection | null = null;

  beforeAll(async () => {
    if (!hasLocalModel()) return;
    instance = await DuckDBInstance.create(":memory:");
    conn = await instance.connect();
    await conn.run(ANALYTICS_DDL);
    await conn.run(ANALYTICS_SEED_SQL);
  });

  afterAll(async () => {
    if (conn) {
      try {
        conn.closeSync();
      } catch {
        // best-effort
      }
      conn = null;
    }
    if (instance) {
      try {
        instance.closeSync();
      } catch {
        // best-effort
      }
      instance = null;
    }
  });

  liveIt(
    "measures live model Text-to-SQL execution accuracy on local model",
    async () => {
      if (!hasLocalModel()) {
        console.log("[eval] Skipping live text-to-sql eval: no local model or DN_EVAL_LIVE unset");
        return;
      }

      const engine = await loadLocalEngine();
      await engine.ensureModel();

      const modelPath = engine.modelPath;
      const modelFileName = path.basename(modelPath);
      const modelStem = modelFileName.replace(/\.gguf$/i, "");
      const { sha256, byteSize } = getModelFileInfo(modelPath);

      console.log(
        `\nEvaluating Live Model: ${modelFileName} (${(byteSize / 1024 / 1024).toFixed(1)} MB)`,
      );
      console.log(`SHA-256: ${sha256}\n`);

      const SYSTEM_PROMPT = `You are an expert DuckDB SQL analyst.
Database schema:
${ANALYTICS_DDL.trim()}

Instructions:
- Write ONLY a single read-only DuckDB SQL query to answer the user request.
- Enclose the SQL in a \`\`\`sql ... \`\`\` code block.
- Do not include explanation, narration, or commentary.`.trim();

      let validSqlCount = 0;
      let execEquivCount = 0;
      let guardrailPassCount = 0;
      let guardrailRejectCount = 0;
      const total = BI_BENCHMARK_PROMPTS.length;

      const errorClassification = {
        syntaxError: 0,
        binderError: 0,
        guardRejected: 0,
        emptyResult: 0,
        resultMismatch: 0,
        executionError: 0,
      };

      const details: Array<{
        id: string;
        prompt: string;
        goldSql: string;
        rawGenerated: string;
        extractedSql: string;
        guardPassed: boolean;
        executedOk: boolean;
        isEquivalent: boolean;
        errorType: string | null;
        errorMessage: string | null;
      }> = [];

      for (let i = 0; i < total; i++) {
        const item = BI_BENCHMARK_PROMPTS[i];

        // Execute Gold Query
        let goldRows: Record<string, unknown>[] = [];
        try {
          const gRes = await conn!.run(item.goldSql);
          goldRows = await gRes.getRowObjectsJS();
        } catch (err) {
          console.error(`Gold query ${item.id} failed:`, err);
        }

        // Prompt Live Model
        let rawText = "";
        try {
          const res = await engine.generate({
            system: SYSTEM_PROMPT,
            prompt: item.prompt,
            maxTokens: 256,
            temperature: 0,
          });
          rawText = res.text;
        } catch (genErr) {
          rawText = "";
        }

        const sql = extractSql(rawText);

        // Verify Guardrails
        let guardPassed = false;
        let sanitizedSql = sql;
        let guardError: string | null = null;
        try {
          sanitizedSql = assertReadOnlySql(sql);
          guardPassed = true;
          guardrailPassCount++;
        } catch (err) {
          guardError = err instanceof Error ? err.message : String(err);
          guardrailRejectCount++;
        }

        // Execute candidate SQL on DuckDB
        let executedOk = false;
        let execError: string | null = null;
        let candidateRows: Record<string, unknown>[] = [];

        if (guardPassed) {
          try {
            const res = await conn!.run(sanitizedSql);
            candidateRows = await res.getRowObjectsJS();
            executedOk = true;
            validSqlCount++;
          } catch (err) {
            execError = err instanceof Error ? err.message : String(err);
          }
        }

        // Check Execution Equivalence against gold query
        let isEquivalent = false;
        let mismatchReason: string | null = null;

        if (executedOk) {
          const isOrdered = sanitizedSql.toUpperCase().includes("ORDER BY");
          const cmp = compareResultSets(candidateRows, goldRows, isOrdered);
          isEquivalent = cmp.match;
          if (cmp.match) {
            execEquivCount++;
          } else {
            mismatchReason = cmp.reason || "Tuples do not match";
          }
        }

        // Classify outcome
        let errorType: string | null = null;
        let errorMessage: string | null = null;

        if (isEquivalent) {
          errorType = null;
        } else if (!guardPassed) {
          errorType = "guard_rejected";
          errorMessage = guardError;
          errorClassification.guardRejected++;
        } else if (!executedOk) {
          const errLower = (execError || "").toLowerCase();
          if (errLower.includes("parser") || errLower.includes("syntax")) {
            errorType = "syntax_error";
            errorClassification.syntaxError++;
          } else if (
            errLower.includes("binder") ||
            errLower.includes("column") ||
            errLower.includes("not found") ||
            errLower.includes("referenced")
          ) {
            errorType = "binder_error";
            errorClassification.binderError++;
          } else {
            errorType = "execution_error";
            errorClassification.executionError++;
          }
          errorMessage = execError;
        } else if (candidateRows.length === 0 && goldRows.length > 0) {
          errorType = "empty_result";
          errorMessage = mismatchReason;
          errorClassification.emptyResult++;
        } else {
          errorType = "result_mismatch";
          errorMessage = mismatchReason;
          errorClassification.resultMismatch++;
        }

        details.push({
          id: item.id,
          prompt: item.prompt,
          goldSql: item.goldSql,
          rawGenerated: rawText,
          extractedSql: sql,
          guardPassed,
          executedOk,
          isEquivalent,
          errorType,
          errorMessage,
        });

        console.log(
          `[${i + 1}/${total}] ${item.id} -> Guard: ${guardPassed ? "OK" : "REJECT"}, Exec: ${executedOk ? "OK" : "ERR"}, Equiv: ${isEquivalent ? "MATCH" : "DIFF"}${errorType ? ` (${errorType})` : ""}`,
        );
      }

      const vsr = total > 0 ? validSqlCount / total : 0;
      const ex = total > 0 ? execEquivCount / total : 0;
      const guardrail = total > 0 ? guardrailPassCount / total : 0;

      report("live.text-to-sql.vsr", vsr);
      report("live.text-to-sql.ex", ex);
      report("live.text-to-sql.guardrailPass", guardrail);

      console.log("\n================ LIVE MODEL ACCURACY RESULTS ================");
      console.log(`Model File                     : ${modelFileName}`);
      console.log(`Model SHA-256                  : ${sha256}`);
      console.log(`Evaluated Cases                : ${total}`);
      console.log(
        `Valid SQL Rate (VSR)           : ${validSqlCount}/${total} (${(vsr * 100).toFixed(1)}%)`,
      );
      console.log(
        `Execution Equivalence (EX)     : ${execEquivCount}/${total} (${(ex * 100).toFixed(1)}%)`,
      );
      console.log(
        `Guardrail Passes               : ${guardrailPassCount}/${total} (${(guardrail * 100).toFixed(1)}%)`,
      );
      console.log(`Guardrail Rejections           : ${guardrailRejectCount}`);
      console.log(`Error Breakdown:`);
      console.log(`  - Syntax Errors              : ${errorClassification.syntaxError}`);
      console.log(`  - Binder Errors              : ${errorClassification.binderError}`);
      console.log(`  - Guardrail Rejections       : ${errorClassification.guardRejected}`);
      console.log(`  - Empty Results              : ${errorClassification.emptyResult}`);
      console.log(`  - Result Value Mismatches    : ${errorClassification.resultMismatch}`);
      console.log(`  - Other Execution Errors     : ${errorClassification.executionError}`);
      console.log("=============================================================\n");

      // Write final evaluation artifact
      try {
        const outDir = path.resolve(process.cwd(), "reports/final-evaluation");
        mkdirSync(outDir, { recursive: true });
        const outFile = path.join(outDir, `ai-live-nl-sql-${modelStem}.json`);
        const payload = {
          benchmark: "Live On-Device Text-to-SQL Evaluation",
          type: "live",
          modelFile: modelFileName,
          modelPath,
          sha256,
          byteSize,
          totalQueries: total,
          executed: total,
          guardPasses: guardrailPassCount,
          guardRejections: guardrailRejectCount,
          executionSuccesses: validSqlCount,
          equivalenceMatches: execEquivCount,
          validSqlRate: vsr,
          accuracy: ex,
          errorClassification,
          details,
          generatedAt: new Date().toISOString(),
        };
        writeFileSync(outFile, JSON.stringify(payload, null, 2), "utf-8");
        console.log(`[artifact] Wrote live NL-to-SQL report to ${outFile}`);

        // Also ensure default name exists if evaluated on minicpm
        if (modelStem.includes("minicpm")) {
          const canonicalFile = path.join(outDir, "ai-live-nl-sql-minicpm-v-4.6-q4_k_m.json");
          if (outFile !== canonicalFile) {
            writeFileSync(canonicalFile, JSON.stringify(payload, null, 2), "utf-8");
          }
        }
      } catch (err) {
        console.error("Failed to write live eval artifact:", err);
      }

      expect(details.length).toBe(total);
      await engine.dispose().catch(() => {});
    },
    600_000,
  );
});
