/**
 * PFE-aligned DailyTransactions CSV generator (pipe-delimited, 51 columns).
 *
 * Usage:
 *   node scripts/generate-telecom-canal-coverage-csv.mjs
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000 --out /path/file.csv
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000 --seed 42   # reproducible skew
 *
 * Modes:
 *   coverage — one row per PFE channel (default when --rows omitted or ≤ channel count)
 *   random   — weighted random channel + amounts/dates/status (default for large --rows)
 */
import { createWriteStream, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const engineSrc = readFileSync(join(root, "src/features/telecom/lib/report-engine.ts"), "utf8");

const HEADER = [
  "ACCOUNT_ID",
  "ACCOUNT_NAME",
  "ACCOUNT_MSISDN",
  "ACCOUNT_GROUP_ID",
  "ACCOUNT_LAYER_ID",
  "CUSTOMER_MSISDN",
  "CUSTOMER_NAME",
  "CUSTOMER_GROUP_NAME",
  "BRAND_D",
  "BRAND_NAME",
  "BRAND_CATEGORY_ID",
  "BRAND_CATEGORY_NAME",
  "SERVICE_CLASS_ID",
  "SERVICE_CLASS_NAME",
  "TRANSACTION_ID",
  "TRANSACTION_DATE",
  "ORIGINAL_AMOUNT",
  "SOURCE_FEE_1_AMOUNT",
  "SOURCE_FEE_2_AMOUNT",
  "SOURCE_FEE_3_AMOUNT",
  "SOURCE_TAX_AMOUNT",
  "NET_DEBIT_AMOUNT_SOURCE",
  "DEST_COMM1_AMOUNT",
  "DEST_COMM2_AMOUNT",
  "DEST_COMM3_AMOUNT",
  "NET_CREDIT_AMOUNT",
  "REQUEST_ID",
  "EXTERNAL_REFERENCE",
  "REMARK",
  "TRANSACTION_STATUS",
  "REQUESTER_ID",
  "APPROVER_ID",
  "REQUEST_DATE",
  "APPROVE_DATE",
  "CHANNEL",
  "BALANCE_BEFORE",
  "BALANCE_AFTER",
  "REFERENCE_ID",
  "CONFIRMATION_ID",
  "SALES_PERSON",
  "ACCOUNT_NUMBER",
  "GENERATION_TRANSACTION_ID",
  "GENERATION_ACCOUNT_NAME",
  "GENERATION_ACCOUNT_MOBILE_NUMBER",
  "VOUCHER_CODE",
  "SERIAL_NUMBER",
  "EXTRA_INFO1",
  "EXTRA_INFO2",
  "EXTRA_INFO3",
  "EXTRA_INFO4",
  "EXTRA_INFO5",
];

const DATE_START_MS = Date.UTC(2025, 3, 30); // 2025-04-30
const DATE_SPAN_DAYS = 366; // through ~2026-04-30

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function parseArgs() {
  const argv = process.argv.slice(2);
  let rows = 0;
  let outPath = "";
  let mode = "";
  let seed = 0;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--rows" && argv[i + 1]) {
      rows = Number(argv[++i]);
    } else if (argv[i] === "--out" && argv[i + 1]) {
      outPath = argv[++i];
    } else if (argv[i] === "--mode" && argv[i + 1]) {
      mode = argv[++i];
    } else if (argv[i] === "--seed" && argv[i + 1]) {
      seed = Number(argv[++i]);
    } else if (!argv[i].startsWith("-") && !outPath) {
      outPath = argv[i];
    }
  }
  if (!rows) rows = 86;
  if (!seed) seed = 20250430;
  if (!outPath) {
    const home = process.env.HOME ?? "/tmp";
    outPath =
      rows >= 1_000_000
        ? join(home, "Documents/DailyTransactions_synthetic_canal_full_1M_20250430_20260430.csv")
        : join(home, "Documents/DailyTransactions_canal_ui_coverage_20250430.csv");
  }
  return { rows, outPath, mode, seed };
}

/** Skew toward high-volume prod families (bill + mobile voice); long tail stays rare but present. */
function channelWeight(tpl) {
  const brand = Number(tpl.fields.BRAND_D);
  if (brand === 39) return 28;
  if (brand === 61 || brand === 9) return 14;
  if (brand === 108 || brand === 109 || brand === 121 || brand === 135) return 10;
  if (brand === 56 || brand === 57 || brand === 58 || brand === 59) return 8;
  if (brand >= 98 && brand <= 100) return 6;
  if (brand === 88 || brand === 89 || brand === 111 || brand === 159) return 4;
  if (brand === 107 || brand === 115 || brand === 119 || brand === 120) return 3;
  return 2;
}

function buildWeightPicker(templates, rand) {
  const weights = templates.map((t) => channelWeight(t));
  const total = weights.reduce((a, b) => a + b, 0);
  const cumulative = [];
  let run = 0;
  for (const w of weights) {
    run += w;
    cumulative.push(run / total);
  }
  return () => {
    const r = rand();
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (r <= cumulative[mid]) hi = mid;
      else lo = mid + 1;
    }
    return templates[lo];
  };
}

function extractChannelDefs(source) {
  const channels = [];
  const re = /name:\s*"([^"]+)"[\s\S]*?condition:\s*\n?\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    channels.push({ name: m[1], condition: m[2] });
  }
  const seen = new Set();
  return channels.filter((ch) => {
    const key = `${ch.name}::${ch.condition}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function pad(n, len, ch = "9") {
  return String(n).padStart(len, ch).slice(-len);
}

function parseBrand(condition) {
  const single = condition.match(/BRAND_D AS INT\)\s*=\s*(\d+)/);
  if (single) return single[1];
  const multi = condition.match(/BRAND_D AS INT\)\s*IN\s*\(([^)]+)\)/);
  if (multi) return multi[1].split(",")[0].trim();
  return "61";
}

function parseMsisdn(condition) {
  const m = condition.match(/'(216\d+)'/);
  return m ? m[1] : "21690000001";
}

function parseLayer(condition) {
  const m = condition.match(/ACCOUNT_LAYER_ID AS INT\)\s*=\s*(\d+)/);
  return m ? m[1] : "6";
}

function parseGroup(condition) {
  const m = condition.match(/ACCOUNT_GROUP_ID AS INT\)\s*=\s*(\d+)/);
  return m ? m[1] : "152";
}

function channelDefaultStatus(condition) {
  if (/REFUND|PCN/i.test(condition) && /TRANSACTION_STATUS/i.test(condition)) {
    return "PCN";
  }
  if (/SPEC_STATUS_CODES\.success/i.test(condition)) return "PST";
  return null;
}

function voucherFields(condition) {
  if (
    condition.includes("= 12") &&
    condition.includes("= 15") &&
    condition.includes("VOUCHER_CODE")
  ) {
    return { VOUCHER_CODE: pad(1, 12), SERIAL_NUMBER: pad(2, 15) };
  }
  if (
    condition.includes("= 14") &&
    condition.includes("= 11") &&
    condition.includes("VOUCHER_CODE")
  ) {
    return { VOUCHER_CODE: pad(1, 14), SERIAL_NUMBER: pad(2, 11) };
  }
  if (condition.includes("= 13") && condition.includes("IN (8, 9, 10, 11, 12)")) {
    return { VOUCHER_CODE: pad(1, 13), SERIAL_NUMBER: pad(2, 10) };
  }
  if (
    condition.includes("= 15") &&
    condition.includes("SERIAL_NUMBER") &&
    condition.includes("= 13")
  ) {
    return { VOUCHER_CODE: pad(1, 15), SERIAL_NUMBER: pad(2, 13) };
  }
  if (
    condition.includes("= 16") &&
    condition.includes("= 14") &&
    condition.includes("VOUCHER_CODE")
  ) {
    return { VOUCHER_CODE: pad(1, 16), SERIAL_NUMBER: pad(2, 14) };
  }
  return { VOUCHER_CODE: "", SERIAL_NUMBER: "" };
}

function formatTransactionDate(rand) {
  const dayOffset = Math.floor(rand() * DATE_SPAN_DAYS);
  const ms = DATE_START_MS + dayOffset * 86_400_000;
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const hh = String(Math.floor(rand() * 24)).padStart(2, "0");
  const mi = String(Math.floor(rand() * 60)).padStart(2, "0");
  const ss = String(Math.floor(rand() * 60)).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
}

const SPEC_STATUS_POOL = [
  ...["PST", "PST1", "PST2", "PST7", "PST8"],
  ...["DCL", "DCT", "DCA", "SDL1", "SDL2"],
  ...["RFD", "RFD3"],
  ...["HLD", "DBT", "TPP", "PRF"],
  ...["SBM"],
  ...["PCN", "PEC", "PIN", "PSB", "PSU"],
];

function pickStatus(rand, channelForced) {
  if (channelForced) return channelForced;
  const r = rand();
  if (r < 0.88) return "PST";
  return SPEC_STATUS_POOL[Math.floor(rand() * SPEC_STATUS_POOL.length)];
}

function randomAmount(rand) {
  const roll = rand();
  if (roll < 0.15) return (rand() * 5 + 0.5).toFixed(2);
  if (roll < 0.7) return (rand() * 80 + 5).toFixed(2);
  return (rand() * 4000 + 20).toFixed(2);
}

function buildChannelTemplate(ch, channelIndex) {
  const brand = parseBrand(ch.condition);
  const voucher = voucherFields(ch.condition);
  const forcedStatus = channelDefaultStatus(ch.condition);
  const safeName = ch.name.replace(/\W+/g, "_").slice(0, 24);
  return {
    forcedStatus,
    fields: {
      ACCOUNT_NAME: `ACC_${safeName}`,
      ACCOUNT_MSISDN: parseMsisdn(ch.condition),
      ACCOUNT_GROUP_ID: parseGroup(ch.condition),
      ACCOUNT_LAYER_ID: parseLayer(ch.condition),
      CUSTOMER_MSISDN: "21690000000",
      CUSTOMER_NAME: "CUSTOMER_UI_TEST",
      CUSTOMER_GROUP_NAME: "GROUP_TEST",
      BRAND_D: brand,
      BRAND_NAME: `Brand_${brand}`,
      BRAND_CATEGORY_ID: "7",
      BRAND_CATEGORY_NAME: "Test",
      SERVICE_CLASS_ID: "39",
      SERVICE_CLASS_NAME: "Test_Service",
      SOURCE_FEE_1_AMOUNT: "0",
      SOURCE_FEE_2_AMOUNT: "0",
      SOURCE_FEE_3_AMOUNT: "0",
      SOURCE_TAX_AMOUNT: "0",
      NET_DEBIT_AMOUNT_SOURCE: "1",
      DEST_COMM1_AMOUNT: "0",
      DEST_COMM2_AMOUNT: "0",
      DEST_COMM3_AMOUNT: "0",
      NET_CREDIT_AMOUNT: "1",
      EXTERNAL_REFERENCE: "",
      REMARK: `fixture:${ch.name}`,
      REQUESTER_ID: "",
      APPROVER_ID: "",
      CHANNEL: "USSD",
      BALANCE_BEFORE: "1000.00",
      BALANCE_AFTER: "999.00",
      REFERENCE_ID: "",
      CONFIRMATION_ID: "",
      SALES_PERSON: "",
      ACCOUNT_NUMBER: "",
      GENERATION_TRANSACTION_ID: "",
      GENERATION_ACCOUNT_NAME: "",
      GENERATION_ACCOUNT_MOBILE_NUMBER: "",
      EXTRA_INFO1: "",
      EXTRA_INFO2: "",
      EXTRA_INFO3: "",
      EXTRA_INFO4: "",
      EXTRA_INFO5: "",
      ...voucher,
    },
    channelIndex,
  };
}

function serializeFromTemplate(tpl, seq, rand) {
  const txDate = formatTransactionDate(rand);
  const status = pickStatus(rand, tpl.forcedStatus);
  const amount = randomAmount(rand);
  const before = (Number(amount) + rand() * 500).toFixed(2);
  const after = (Number(before) - Number(amount) * 0.02).toFixed(2);
  const parts = [
    String(1_000_000 + seq),
    tpl.fields.ACCOUNT_NAME,
    tpl.fields.ACCOUNT_MSISDN,
    tpl.fields.ACCOUNT_GROUP_ID,
    tpl.fields.ACCOUNT_LAYER_ID,
    tpl.fields.CUSTOMER_MSISDN,
    tpl.fields.CUSTOMER_NAME,
    tpl.fields.CUSTOMER_GROUP_NAME,
    tpl.fields.BRAND_D,
    tpl.fields.BRAND_NAME,
    tpl.fields.BRAND_CATEGORY_ID,
    tpl.fields.BRAND_CATEGORY_NAME,
    tpl.fields.SERVICE_CLASS_ID,
    tpl.fields.SERVICE_CLASS_NAME,
    String(2_000_000 + seq),
    txDate,
    amount,
    tpl.fields.SOURCE_FEE_1_AMOUNT,
    tpl.fields.SOURCE_FEE_2_AMOUNT,
    tpl.fields.SOURCE_FEE_3_AMOUNT,
    tpl.fields.SOURCE_TAX_AMOUNT,
    tpl.fields.NET_DEBIT_AMOUNT_SOURCE,
    tpl.fields.DEST_COMM1_AMOUNT,
    tpl.fields.DEST_COMM2_AMOUNT,
    tpl.fields.DEST_COMM3_AMOUNT,
    tpl.fields.NET_CREDIT_AMOUNT,
    String(seq),
    tpl.fields.EXTERNAL_REFERENCE,
    tpl.fields.REMARK,
    status,
    tpl.fields.REQUESTER_ID,
    tpl.fields.APPROVER_ID,
    txDate,
    txDate.replace(/:\d{2}$/, ":09"),
    tpl.fields.CHANNEL,
    before,
    after,
    tpl.fields.REFERENCE_ID,
    tpl.fields.CONFIRMATION_ID,
    tpl.fields.SALES_PERSON,
    tpl.fields.ACCOUNT_NUMBER,
    tpl.fields.GENERATION_TRANSACTION_ID,
    tpl.fields.GENERATION_ACCOUNT_NAME,
    tpl.fields.GENERATION_ACCOUNT_MOBILE_NUMBER,
    tpl.fields.VOUCHER_CODE,
    tpl.fields.SERIAL_NUMBER,
    tpl.fields.EXTRA_INFO1,
    tpl.fields.EXTRA_INFO2,
    tpl.fields.EXTRA_INFO3,
    tpl.fields.EXTRA_INFO4,
    tpl.fields.EXTRA_INFO5,
  ];
  return `${parts.join("|")}\n`;
}

async function writeCsv({ rows, outPath, channels, mode, seed }) {
  const templates = channels.map((ch, i) => buildChannelTemplate(ch, i));
  const channelCount = templates.length;
  const rand = mulberry32(seed);
  const pickTemplate =
    mode === "coverage"
      ? (seq) => templates[(seq - 1) % channelCount]
      : buildWeightPicker(templates, rand);
  const stream = createWriteStream(outPath, { encoding: "utf8" });
  await new Promise((resolve, reject) => {
    stream.on("error", reject);
    stream.on("finish", resolve);
    stream.write(`${HEADER.join("|")}\n`);
    const batchSize = 20_000;
    let buf = "";
    for (let seq = 1; seq <= rows; seq++) {
      const tpl = pickTemplate(seq);
      buf += serializeFromTemplate(tpl, seq, rand);
      if (seq % batchSize === 0) {
        stream.write(buf);
        buf = "";
        if (seq % 200_000 === 0) {
          process.stdout.write(`… ${seq.toLocaleString()} / ${rows.toLocaleString()} rows\n`);
        }
      }
    }
    if (buf) stream.write(buf);
    stream.end();
  });
}

const channels = extractChannelDefs(engineSrc);
const { rows, outPath, mode: modeArg, seed } = parseArgs();
const mode = modeArg || (rows <= channels.length ? "coverage" : "random");

if (channels.length === 0) {
  console.error("No channel definitions parsed from report-engine.ts");
  process.exit(1);
}

console.log(
  `Generating ${rows.toLocaleString()} rows (${mode}, seed=${seed}) from ${channels.length} PFE channel defs → ${outPath}`,
);
const t0 = Date.now();
await writeCsv({ rows, outPath, channels, mode, seed });
const sec = ((Date.now() - t0) / 1000).toFixed(1);
const tail =
  mode === "coverage"
    ? `one row per channel (${channels.length}).`
    : "weighted-random channel mix, amounts, dates, and statuses.";
console.log(`Done in ${sec}s — ${tail}`);
