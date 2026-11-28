/**
 * Spec-aligned DailyTransactions CSV generator (pipe-delimited, 51 columns).
 * Loads channel definitions, columns, and delimiter directly from
 * `telecom-spec.config.yaml` via `c12`.
 *
 * Usage:
 *   node scripts/generate-telecom-canal-coverage-csv.mjs
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000 --out /path/file.csv
 *   node scripts/generate-telecom-canal-coverage-csv.mjs --rows 1000000 --seed 42   # reproducible skew
 *
 * Modes:
 *   coverage — one row per spec channel (default when --rows omitted or <= channel count)
 *   random   — weighted random channel + amounts/dates/status (default for large --rows)
 */
import { createWriteStream } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "c12";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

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

function pad(n, len, ch = "9") {
  return String(n).padStart(len, ch).slice(-len);
}

function flattenSpecChannels(spec) {
  const { categories } = spec;
  const list = [];
  const voucherFormats = [
    categories.voucherForRechargeManagement.evoucherOnDemand.voucherFormat[0],
    categories.recharge.legacyVoucherFormat[0],
    categories.recharge.legacyVoucherFormat[1],
    categories.voucherForRechargeManagement.tbtConvergent.voucherFormat[0],
  ];

  list.push(...categories.billPayment.channels);
  list.push(...categories.creditTransfer.services);
  for (const ch of [
    categories.voucherForPayment.generation,
    ...categories.voucherForPayment.redemption,
  ]) {
    list.push({ ...ch, voucherFormat: categories.voucherForPayment.voucherFormat[0] });
  }
  const { evoucherOnDemand, tbtConvergent } = categories.voucherForRechargeManagement;
  for (const ch of [...evoucherOnDemand.voix, ...evoucherOnDemand.data]) {
    list.push({ ...ch, voucherFormat: evoucherOnDemand.voucherFormat[0] });
  }
  for (const ch of [tbtConvergent.generation, tbtConvergent.activation, tbtConvergent.refund]) {
    list.push({ ...ch, voucherFormat: tbtConvergent.voucherFormat[0] });
  }
  list.push(
    ...categories.recharge.voix.fixed.ttcash,
    ...categories.recharge.voix.mobile.ttcash,
    ...categories.recharge.data.internetSabba,
    ...categories.recharge.data.evoucherData,
  );
  for (const ch of [
    ...categories.recharge.voix.fixed.voucher,
    ...categories.recharge.voix.mobile.voucher,
  ]) {
    for (const fmt of voucherFormats) {
      list.push({ ...ch, voucherFormat: fmt });
    }
  }
  return list;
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

function buildStatusPool(statuses) {
  return [
    ...statuses.success,
    ...statuses.declined.slice(0, 5),
    ...statuses.refund.slice(0, 2),
    ...statuses.hold.slice(0, 3),
    ...statuses.doubt.slice(0, 1),
    ...statuses.submitted,
  ];
}

function pickStatus(rand, statusPool) {
  const r = rand();
  if (r < 0.88) return "PST";
  return statusPool[Math.floor(rand() * statusPool.length)];
}

function randomAmount(rand) {
  const roll = rand();
  if (roll < 0.15) return (rand() * 5 + 0.5).toFixed(2);
  if (roll < 0.7) return (rand() * 80 + 5).toFixed(2);
  return (rand() * 4000 + 20).toFixed(2);
}

function buildChannelTemplate(ch, channelIndex) {
  const brand = String(ch.brandD[0] ?? 61);
  const voucher = ch.voucherFormat
    ? {
        VOUCHER_CODE: pad(1, ch.voucherFormat.codeLength),
        SERIAL_NUMBER: pad(2, ch.voucherFormat.serialLength[0]),
      }
    : { VOUCHER_CODE: "", SERIAL_NUMBER: "" };
  const safeName = ch.name.replace(/\W+/g, "_").slice(0, 24);
  return {
    fields: {
      ACCOUNT_NAME: `ACC_${safeName}`,
      ACCOUNT_MSISDN: ch.accountMsisdn ?? "21690000001",
      ACCOUNT_GROUP_ID: ch.accountGroupId !== undefined ? String(ch.accountGroupId) : "152",
      ACCOUNT_LAYER_ID: ch.accountLayerId !== undefined ? String(ch.accountLayerId) : "6",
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

function serializeFromTemplate(tpl, seq, rand, statusPool, delimiter) {
  const txDate = formatTransactionDate(rand);
  const status = pickStatus(rand, statusPool);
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
  return `${parts.join(delimiter)}\n`;
}

async function writeChunk(stream, chunk) {
  if (!stream.write(chunk)) {
    await new Promise((resolve) => stream.once("drain", resolve));
  }
}

async function writeCsv({ rows, outPath, channels, mode, seed, spec }) {
  const delimiter = spec.dailyReport.delimiter;
  const header = spec.dailyReport.columns;
  const statusPool = buildStatusPool(spec.dailyReport.statuses);
  const templates = channels.map((ch, i) => buildChannelTemplate(ch, i));
  const channelCount = templates.length;
  const rand = mulberry32(seed);
  const pickTemplate =
    mode === "coverage"
      ? (seq) => templates[(seq - 1) % channelCount]
      : buildWeightPicker(templates, rand);

  const stream = createWriteStream(outPath, { encoding: "utf8" });
  const finished = new Promise((resolve, reject) => {
    stream.on("error", reject);
    stream.on("finish", resolve);
  });

  await writeChunk(stream, `${header.join(delimiter)}\n`);
  const batchSize = 20_000;
  let buf = "";
  for (let seq = 1; seq <= rows; seq++) {
    const tpl = pickTemplate(seq);
    buf += serializeFromTemplate(tpl, seq, rand, statusPool, delimiter);
    if (seq % batchSize === 0) {
      await writeChunk(stream, buf);
      buf = "";
      if (seq % 200_000 === 0) {
        process.stdout.write(`… ${seq.toLocaleString()} / ${rows.toLocaleString()} rows\n`);
      }
    }
  }
  if (buf) await writeChunk(stream, buf);
  stream.end();
  await finished;
}

const { config: spec } = await loadConfig({
  name: "telecom-spec",
  cwd: root,
  configFile: "telecom-spec.config",
  dotenv: false,
  packageJson: false,
  rcFile: false,
  globalRc: false,
});

const channels = flattenSpecChannels(spec);
const { rows: rowsArg, outPath, mode: modeArg, seed } = parseArgs();
const rows = rowsArg || channels.length;
const mode = modeArg || (rows <= channels.length ? "coverage" : "random");

if (channels.length === 0) {
  console.error("No channel definitions loaded from telecom-spec.config.yaml");
  process.exit(1);
}

console.log(
  `Generating ${rows.toLocaleString()} rows (${mode}, seed=${seed}) from ${channels.length} spec channel defs (v${spec.version}) → ${outPath}`,
);
const t0 = Date.now();
await writeCsv({ rows, outPath, channels, mode, seed, spec });
const sec = ((Date.now() - t0) / 1000).toFixed(1);
const tail =
  mode === "coverage"
    ? `one row per channel (${channels.length}).`
    : "weighted-random channel mix, amounts, dates, and statuses.";
console.log(`Done in ${sec}s — ${tail}`);
