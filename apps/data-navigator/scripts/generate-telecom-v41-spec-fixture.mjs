/**
 * PFE V4.1 spec-faithful DailyTransactions fixture generator.
 *
 * Differences vs `generate-telecom-canal-coverage-csv.mjs`:
 * - Rows are generated PER CANAL (~86 spec canals matching report-engine.ts conditions),
 *   not per brand — ACCOUNT_MSISDN / ACCOUNT_LAYER_ID / ACCOUNT_GROUP_ID conditions classify.
 * - Volumes follow a realistic pyramid (USSD recharge dominates, Bill Payment ~0.5%),
 *   with Bill Payment INTERNAL ratios mirroring the spec's sample day
 *   (IZIPAY 531, ENDATAO 354, SMT 10, KASHY 7, ATB 1).
 * - Success rates vary per canal (92%–99.7%) with seeded jitter → families Диver.
 * - Full V4.1 pool incl. quirks: brand 98 rows carry RFD (annulation suite génération),
 *   brand 100 rows carry SUCCESS (annulation suite redemption), brand 167 ops are
 *   mostly SUCCESS so §5.2.3 tables populate.
 * - Discrete unit amounts (5/10/20/30/50/100) for §5.2 unit-amount tables.
 * - Voucher-length subtypes on voucher canals: on-demand 12/15, legacy 14/11,
 *   TBT 15/13, code-13 13/8-12; payment 16/14 on VFP brands 98/99/100.
 * - Hour-of-day seasonality, month-end bill spikes, weekend effects,
 *   one outage day (offset 151) and one promo day (offset 311).
 * - A small unmatched-canal slice (brand/layer/group combos no condition matches).
 *
 * Usage:
 *   bun scripts/generate-telecom-v41-spec-fixture.mjs
 *   bun scripts/generate-telecom-v41-spec-fixture.mjs --rows 1000000 --seed 42
 *   bun scripts/generate-telecom-v41-spec-fixture.mjs --rows 1000 --out /tmp/opencode/small.csv
 */
import { createWriteStream } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// ─── CLI ──────────────────────────────────────────────────────────────────────

function parseArgs() {
  const argv = process.argv.slice(2);
  let rows = 0;
  let seed = 0;
  let outPath = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--rows" && argv[i + 1]) rows = Number(argv[++i]);
    else if (argv[i] === "--seed" && argv[i + 1]) seed = Number(argv[++i]);
    else if (argv[i] === "--out" && argv[i + 1]) outPath = argv[++i];
    else if (!argv[i].startsWith("-") && !outPath) outPath = argv[i];
  }
  if (!rows) rows = 1_000_000;
  if (!seed) seed = 42;
  if (!outPath) {
    outPath =
      rows >= 1_000_000
        ? join(homedir(), "Documents/DailyTransactions_v41_spec_1M_20250430_20260430.csv")
        : join(homedir(), "Documents/DailyTransactions_v41_spec_cov.csv");
  }
  return { rows, seed, outPath };
}

// ─── Deterministic RNG ────────────────────────────────────────────────────────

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

// ─── V4.1 status pool (mirrors status-definitions.ts) ─────────────────────────

const SUCCESS_CODES = [
  ["PST", 0.7],
  ["PST1", 0.1],
  ["PST2", 0.08],
  ["PST7", 0.05],
  ["PST8", 0.045],
  ["PST9", 0.025],
];
const REFUND_CODES = [
  ["RFD", 0.6],
  ["RFD3", 0.3],
  ["RFD4", 0.1],
];
const DECLINED_CODES = [
  ["DCL", 0.44],
  ["DCT", 0.1],
  ["DCA", 0.09],
  ["DCR", 0.03],
  ["DCB", 0.01],
  ["RDCL", 0.12],
  ["RDCT", 0.05],
  ["RDCA", 0.03],
  ["RDCR", 0.01],
  ["SDL1", 0.05],
  ["SDL2", 0.03],
  ["SDL3", 0.02],
  ["SDL4", 0.01],
  ["SDL7", 0.005],
  ["PDL", 0.003],
  ["PDL1", 0.002],
];
const HOLD_CODES = [
  ["HLD", 0.3],
  ["TPP", 0.1],
  ["TTO", 0.06],
  ["PRF", 0.06],
  ["RHL", 0.06],
  ["RTO", 0.08],
  ["STO", 0.05],
  ["STP", 0.05],
  ["SRV", 0.06],
  ["SRV1", 0.04],
  ["SRTO", 0.03],
  ["RHD", 0.04],
  ["RHD3", 0.04],
  ["RHD4", 0.03],
];
const DOUBT_CODES = [
  ["DBT", 0.4],
  ["DBA", 0.25],
  ["RDBT", 0.12],
  ["RDBA", 0.12],
  ["SDT", 0.06],
  ["SRDT", 0.05],
];

function pickWeighted(rand, table) {
  const r = rand();
  let acc = 0;
  for (const [value, w] of table) {
    acc += w;
    if (r <= acc) return value;
  }
  return table[table.length - 1][0];
}

// ─── Amount profiles ──────────────────────────────────────────────────────────

const DENOM_RECHARGE = [
  [5, 0.35],
  [10, 0.3],
  [20, 0.15],
  [30, 0.08],
  [50, 0.08],
  [100, 0.04],
];
const DENOM_DATA = [
  [2.5, 0.3],
  [5, 0.24],
  [10, 0.18],
  [15, 0.08],
  [20, 0.08],
  [30, 0.05],
  [40, 0.04],
  [50, 0.03],
];
const DENOM_CREDIT = [
  [1, 0.2],
  [2, 0.18],
  [5, 0.22],
  [10, 0.2],
  [20, 0.1],
  [50, 0.06],
  [100, 0.03],
  [500, 0.01],
];
const DENOM_BONUS = [
  [1, 0.25],
  [2, 0.25],
  [3, 0.2],
  [5, 0.2],
  [10, 0.1],
];

function drawAmount(rand, profile) {
  if (profile === "bill")
    return Math.round(Math.exp(Math.log(5) + rand() * (Math.log(2000) - Math.log(5))) * 100) / 100;
  if (profile === "transfer")
    return Math.round(Math.exp(Math.log(1) + rand() * (Math.log(500) - Math.log(1))) * 100) / 100;
  const table =
    profile === "data"
      ? DENOM_DATA
      : profile === "credit"
        ? DENOM_CREDIT
        : profile === "bonus"
          ? DENOM_BONUS
          : DENOM_RECHARGE;
  return pickWeighted(rand, table);
}

// ─── Voucher length subtypes (V4.1 p.14 / VOUCHER_LEN_CONDITIONS) ─────────────

const VOUCHER_TYPES = {
  pay: { codeLen: 16, serialLen: 14 },
  od: { codeLen: 12, serialLen: 15 },
  leg: { codeLen: 14, serialLen: 11 },
  tbt: { codeLen: 15, serialLen: 13 },
  c13: { codeLen: 13, serialLen: 8 }, // serial 8..12 drawn per row
};
const VOUCHER_SUBTYPE_PICK = [
  ["od", 0.42],
  ["leg", 0.24],
  ["tbt", 0.22],
  ["c13", 0.12],
];

function digits(rand, n) {
  let s = "";
  for (let i = 0; i < n; i++) s += String(Math.floor(rand() * 10));
  return s;
}

// ─── Canal table — mirrors report-engine.ts conditions exactly ───────────────
// w: weight in ‰ of total; r: base success %; res: {hold,doubt,sbm,refund} in ‰;
// amt: amount profile; vt: voucher subtype (undefined = no voucher); b/msd/l/g = canal key.

const CANALS = [
  // ── I. Bill Payment (internal ratios mirror the spec sample: IZIPAY 531, ENDATAO 354, SMT 10, KASHY 7, ATB 1)
  {
    fam: "bill_payment",
    id: "b:izipay",
    name: "IZIPAY",
    w: 5.31,
    r: 99.4,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 2 },
    amt: "bill",
    b: [39],
    msd: "21619444555",
    tw: "IZP",
  },
  {
    fam: "bill_payment",
    id: "b:smt",
    name: "SMT",
    w: 0.1,
    r: 99.2,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 2 },
    amt: "bill",
    b: [39],
    msd: "21619777888",
    tw: "SMTB",
  },
  {
    fam: "bill_payment",
    id: "b:endatao",
    name: "ENDATAO",
    w: 3.54,
    r: 99.1,
    res: { hold: 1.2, doubt: 0.5, sbm: 1.4, refund: 2.5 },
    amt: "bill",
    b: [39],
    msd: "21692507919",
    tw: "ENDB",
  },
  {
    fam: "bill_payment",
    id: "b:atb",
    name: "ATB",
    w: 0.01,
    r: 99.0,
    res: { hold: 1.5, doubt: 0.6, sbm: 2, refund: 2 },
    amt: "bill",
    b: [35],
    l: 14,
    g: 152,
    tw: "ATBB",
  },
  {
    fam: "bill_payment",
    id: "b:kashy",
    name: "KASHY",
    w: 0.07,
    r: 99.3,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 2 },
    amt: "bill",
    b: [39],
    msd: "2160000111222",
    tw: "KSH",
  },

  // ── II. Credit Transfer
  {
    fam: "credit_transfer",
    id: "ct:tt",
    name: "Credit Transfer",
    w: 8,
    r: 97.2,
    res: { hold: 6, doubt: 2, sbm: 3, refund: 1.5 },
    amt: "credit",
    b: [88],
    tw: "CTT",
  },
  {
    fam: "credit_transfer",
    id: "ct:bonus",
    name: "Credit Transfer Bonus",
    w: 2.5,
    r: 96.8,
    res: { hold: 7, doubt: 2.5, sbm: 3, refund: 2 },
    amt: "credit",
    b: [89],
    tw: "CTB",
  },
  {
    fam: "credit_transfer",
    id: "ct:cashout",
    name: "CreditTransfer_CashOut",
    w: 5,
    r: 96.4,
    res: { hold: 8, doubt: 3, sbm: 3, refund: 2 },
    amt: "credit",
    b: [111],
    tw: "CTC",
  },
  {
    fam: "credit_transfer",
    id: "ct:elec",
    name: "Credit_Elec_Personnel_TT",
    w: 2.5,
    r: 97.8,
    res: { hold: 5, doubt: 2, sbm: 3, refund: 1.5 },
    amt: "credit",
    b: [159],
    tw: "CTE",
  },

  // ── IV. Voucher For Payment (98 gen / 99 redeem / 100 refund-of-redeemed stored SUCCESS)
  {
    fam: "voucher_for_payment",
    id: "vfp:gen",
    name: "Voucher For Payment GENERATION",
    w: 19,
    r: 99.4,
    res: { hold: 1.2, doubt: 0.6, sbm: 1.6, refund: 4.5 },
    amt: "denom",
    vt: "pay",
    b: [98],
    tw: "VPG",
  },
  {
    fam: "voucher_for_payment",
    id: "vfp:red",
    name: "Voucher For Payment REDEMPTION",
    w: 12,
    r: 97.5,
    res: { hold: 3, doubt: 1.5, sbm: 2.5, refund: 2.5 },
    amt: "denom",
    vt: "pay",
    b: [99],
    genRef: "98",
    tw: "VPR",
  },
  {
    fam: "voucher_for_payment",
    id: "vfp:ref",
    name: "REFUND OF VOUCHER REDEEMED",
    w: 3,
    r: 98.6,
    res: { hold: 3, doubt: 1.8, sbm: 3, refund: 6 },
    amt: "denom",
    vt: "pay",
    b: [100],
    genRef: "98",
    tw: "VPRF",
  },

  // ── VI. Voucher Convergent Management — Evoucher On Demand (génération)
  {
    fam: "voucher_convergent",
    id: "ec:mytt",
    name: "MyTT",
    w: 9,
    r: 98.3,
    res: { hold: 2.5, doubt: 1, sbm: 2.5, refund: 1 },
    amt: "denom",
    vt: "od",
    b: [119, 120],
    tw: "EMT",
  },
  {
    fam: "voucher_convergent",
    id: "ec:portail",
    name: "PortailTT",
    w: 5.5,
    r: 98.0,
    res: { hold: 3, doubt: 1.2, sbm: 3, refund: 1 },
    amt: "denom",
    vt: "od",
    b: [133, 134],
    tw: "EPT",
  },
  {
    fam: "voucher_convergent",
    id: "ec:po9",
    name: "PO9",
    w: 6,
    r: 97.7,
    res: { hold: 3.5, doubt: 1.4, sbm: 3, refund: 1.2 },
    amt: "denom",
    vt: "od",
    b: [150, 151],
    tw: "EP9",
  },
  {
    fam: "voucher_convergent",
    id: "ec:aziza",
    name: "AZIZA",
    w: 5,
    r: 97.9,
    res: { hold: 3.2, doubt: 1.3, sbm: 3, refund: 1.1 },
    amt: "denom",
    vt: "od",
    b: [160],
    tw: "EAZ",
  },
  {
    fam: "voucher_convergent",
    id: "ec:runpay",
    name: "RUNPAY",
    w: 3.5,
    r: 99.1,
    res: { hold: 1.5, doubt: 0.7, sbm: 2, refund: 0.6 },
    amt: "denom",
    vt: "od",
    b: [107, 115],
    msd: "21693033354",
    tw: "ERP",
  },
  {
    fam: "voucher_convergent",
    id: "ec:edc",
    name: "EDC",
    w: 3,
    r: 99.0,
    res: { hold: 1.6, doubt: 0.7, sbm: 2, refund: 0.6 },
    amt: "denom",
    vt: "od",
    b: [107, 115],
    msd: "21698276912",
    tw: "EED",
  },
  {
    fam: "voucher_convergent",
    id: "ec:paypos",
    name: "PAYPOS",
    w: 3,
    r: 98.9,
    res: { hold: 1.7, doubt: 0.7, sbm: 2, refund: 0.6 },
    amt: "denom",
    vt: "od",
    b: [107, 115],
    msd: "21692836704",
    tw: "EPP",
  },
  {
    fam: "voucher_convergent",
    id: "ec:ussd170",
    name: "USSD 170",
    w: 32,
    r: 96.2,
    res: { hold: 6, doubt: 2.2, sbm: 3, refund: 1.2 },
    amt: "denom",
    vt: "od",
    b: [107, 115],
    l: 6,
    tw: "EUS",
  },
  {
    fam: "voucher_convergent",
    id: "ec:azdata",
    name: "AZIZA DATA",
    w: 9,
    r: 94.6,
    res: { hold: 4, doubt: 1.6, sbm: 3, refund: 1.4 },
    amt: "data",
    vt: "od",
    b: [157],
    tw: "EAD",
  },

  // ── VI. Voucher Convergent Management — Carte & Ticket (TBT)
  {
    fam: "voucher_convergent",
    id: "vc:gen",
    name: "TBT_Carte_Convergante_Batch_Generation",
    w: 22,
    r: 99.7,
    res: { hold: 0.5, doubt: 0.2, sbm: 1, refund: 1.4 },
    amt: "denom",
    vt: "tbt",
    b: [166],
    delay: "batch",
    tw: "VCG",
  },
  {
    fam: "voucher_convergent",
    id: "vc:act",
    name: "Activation des cartes de recharge convergente",
    w: 32,
    r: 98.4,
    res: { hold: 2.2, doubt: 1, sbm: 2, refund: 3 },
    amt: "denom",
    vt: "tbt",
    b: [163],
    genRef: "166",
    tw: "VCA",
  },
  {
    fam: "voucher_convergent",
    id: "vc:ref",
    name: "Annulation de l'activation des cartes de recharge",
    w: 7,
    r: 70,
    res: { hold: 30, doubt: 12, sbm: 6, refund: 40 },
    amt: "denom",
    vt: "tbt",
    b: [167],
    genRef: "166",
    tw: "VCR",
  },

  // ── II. Recharge Voix — Lignes Fixes — TTCASH
  {
    fam: "recharge",
    id: "rft:espaces",
    name: "Espaces TT",
    w: 30,
    r: 97.8,
    res: { hold: 3, doubt: 1.2, sbm: 2.5, refund: 0.8 },
    amt: "denom",
    b: [61],
    l: 12,
    tw: "RET",
  },
  {
    fam: "recharge",
    id: "rft:ussd136",
    name: "USSD 136",
    w: 14,
    r: 96.8,
    res: { hold: 5, doubt: 1.8, sbm: 3, refund: 0.8 },
    amt: "denom",
    b: [61],
    l: 9,
    tw: "R36",
  },
  {
    fam: "recharge",
    id: "rft:ussd170",
    name: "USSD 170",
    w: 42,
    r: 96.4,
    res: { hold: 5.5, doubt: 2, sbm: 3, refund: 0.9 },
    amt: "denom",
    b: [61],
    l: 6,
    tw: "RU7",
  },
  {
    fam: "recharge",
    id: "rft:atb",
    name: "ATB",
    w: 8,
    r: 99.0,
    res: { hold: 1.5, doubt: 0.6, sbm: 2, refund: 0.5 },
    amt: "denom",
    b: [9],
    l: 14,
    g: 152,
    tw: "RAB",
  },
  {
    fam: "recharge",
    id: "rft:stb",
    name: "STB",
    w: 6.5,
    r: 98.9,
    res: { hold: 1.6, doubt: 0.6, sbm: 2, refund: 0.5 },
    amt: "denom",
    b: [9],
    l: 14,
    g: 162,
    tw: "RSB",
  },
  {
    fam: "recharge",
    id: "rft:smt",
    name: "SMT",
    w: 2.2,
    r: 99.3,
    res: { hold: 1, doubt: 0.4, sbm: 1.5, refund: 0.5 },
    amt: "denom",
    b: [9],
    msd: "21619111222",
    tw: "RSM",
  },
  {
    fam: "recharge",
    id: "rft:izipay",
    name: "IZIPAY",
    w: 3.5,
    r: 99.4,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 0.5 },
    amt: "denom",
    b: [61],
    msd: "21699270724",
    tw: "RIZ",
  },
  {
    fam: "recharge",
    id: "rft:endatao",
    name: "ENDATAO",
    w: 3.2,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.5, refund: 0.5 },
    amt: "denom",
    b: [61],
    msd: "21692509273",
    tw: "REN",
  },
  {
    fam: "recharge",
    id: "rft:runpay",
    name: "RUNPAY",
    w: 2.2,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.6, refund: 0.6 },
    amt: "denom",
    b: [61, 147],
    msd: "21693033354",
    tw: "RRP",
  },
  {
    fam: "recharge",
    id: "rft:edc",
    name: "EDC",
    w: 1.8,
    r: 99.1,
    res: { hold: 1.2, doubt: 0.5, sbm: 1.6, refund: 0.5 },
    amt: "denom",
    b: [61],
    msd: "21698276912",
    tw: "RED",
  },
  {
    fam: "recharge",
    id: "rft:paypos",
    name: "PAYPOS",
    w: 2.4,
    r: 99.0,
    res: { hold: 1.3, doubt: 0.5, sbm: 1.6, refund: 0.6 },
    amt: "denom",
    b: [61],
    msd: "21692836704",
    tw: "RPP",
  },
  {
    fam: "recharge",
    id: "rft:mytt",
    name: "MyTT",
    w: 10,
    r: 98.4,
    res: { hold: 2.5, doubt: 1, sbm: 2.8, refund: 1 },
    amt: "denom",
    b: [118],
    tw: "RMT1",
  },
  {
    fam: "recharge",
    id: "rft:portail",
    name: "PORTAILTT",
    w: 6,
    r: 98.1,
    res: { hold: 2.8, doubt: 1.2, sbm: 3, refund: 1 },
    amt: "denom",
    b: [132],
    tw: "RPT1",
  },
  {
    fam: "recharge",
    id: "rft:po9",
    name: "PO9",
    w: 5,
    r: 97.8,
    res: { hold: 3.2, doubt: 1.3, sbm: 3.2, refund: 1.1 },
    amt: "denom",
    b: [149],
    tw: "RP9",
  },
  {
    fam: "recharge",
    id: "rft:eshop",
    name: "Eshop",
    w: 5.5,
    r: 98.7,
    res: { hold: 2.2, doubt: 0.9, sbm: 2.6, refund: 0.9 },
    amt: "denom",
    b: [156],
    tw: "RES",
  },
  {
    fam: "recharge",
    id: "rft:callcenter",
    name: "Callcenter/XV",
    w: 1.2,
    r: 96.5,
    res: { hold: 4.5, doubt: 2, sbm: 4, refund: 1 },
    amt: "denom",
    b: [38],
    msd: "21692885461",
    tw: "RCC",
  },
  {
    fam: "recharge",
    id: "rft:taraji",
    name: "TARAJI MOBILE",
    w: 9,
    r: 95.0,
    res: { hold: 5, doubt: 2.2, sbm: 3.5, refund: 1.2 },
    amt: "denom",
    b: [61],
    l: 17,
    tw: "RTA",
  },

  // ── II. Recharge Voix — Lignes Fixes — Voucher (mixed voucher-length subtypes)
  {
    fam: "recharge",
    id: "rvf:ussd123",
    name: "USSD 123",
    w: 22,
    r: 94.6,
    res: { hold: 6.5, doubt: 2.4, sbm: 3.5, refund: 2.5 },
    amt: "denom",
    vt: "voucher",
    b: [108],
    msd: "2160123456789",
    tw: "RV3",
  },
  {
    fam: "recharge",
    id: "rvf:ussd170",
    name: "USSD 170",
    w: 30,
    r: 95.2,
    res: { hold: 5.8, doubt: 2.2, sbm: 3.5, refund: 2.2 },
    amt: "denom",
    vt: "voucher",
    b: [108],
    l: 6,
    tw: "RVU",
  },
  {
    fam: "recharge",
    id: "rvf:mytt",
    name: "MyTT",
    w: 8,
    r: 97.6,
    res: { hold: 3.5, doubt: 1.4, sbm: 3.5, refund: 1.8 },
    amt: "denom",
    vt: "voucher",
    b: [122],
    tw: "RVM",
  },
  {
    fam: "recharge",
    id: "rvf:portail",
    name: "PortailTT",
    w: 6,
    r: 97.3,
    res: { hold: 3.8, doubt: 1.5, sbm: 3.6, refund: 2 },
    amt: "denom",
    vt: "voucher",
    b: [136],
    tw: "RVP",
  },
  {
    fam: "recharge",
    id: "rvf:callcenter",
    name: "CallCenter/XV",
    w: 3,
    r: 95.8,
    res: { hold: 5, doubt: 2.2, sbm: 4, refund: 2.4 },
    amt: "denom",
    vt: "voucher",
    b: [162],
    tw: "RVC",
  },
  {
    fam: "recharge",
    id: "rvf:po9",
    name: "PO9",
    w: 5,
    r: 96.8,
    res: { hold: 4.2, doubt: 1.7, sbm: 3.6, refund: 2.1 },
    amt: "denom",
    vt: "voucher",
    b: [153],
    tw: "RV9",
  },

  // ── II. Recharge Voix — Lignes Mobiles — TTCASH
  {
    fam: "recharge",
    id: "rmt:espaces",
    name: "Espaces TT",
    w: 84,
    r: 97.9,
    res: { hold: 3, doubt: 1.2, sbm: 2.5, refund: 0.8 },
    amt: "denom",
    b: [56, 57, 58, 59],
    l: 12,
    tw: "MET",
  },
  {
    fam: "recharge",
    id: "rmt:ussd136",
    name: "USSD 136",
    w: 52,
    r: 96.9,
    res: { hold: 5, doubt: 1.8, sbm: 3, refund: 0.9 },
    amt: "denom",
    b: [56, 57, 58, 59],
    l: 9,
    tw: "M36",
  },
  {
    fam: "recharge",
    id: "rmt:ussd170",
    name: "USSD 170",
    w: 116,
    r: 96.5,
    res: { hold: 5.5, doubt: 2, sbm: 3, refund: 1 },
    amt: "denom",
    b: [56, 57, 58, 59],
    l: 6,
    tw: "MU7",
  },
  {
    fam: "recharge",
    id: "rmt:atb",
    name: "ATB",
    w: 12,
    r: 99.0,
    res: { hold: 1.5, doubt: 0.6, sbm: 2, refund: 0.5 },
    amt: "denom",
    b: [8, 31],
    l: 14,
    g: 152,
    tw: "MAB",
  },
  {
    fam: "recharge",
    id: "rmt:stb",
    name: "STB",
    w: 9.5,
    r: 98.9,
    res: { hold: 1.6, doubt: 0.6, sbm: 2, refund: 0.5 },
    amt: "denom",
    b: [8, 31],
    l: 14,
    g: 162,
    tw: "MSB",
  },
  {
    fam: "recharge",
    id: "rmt:smt",
    name: "SMT",
    w: 5,
    r: 99.3,
    res: { hold: 1, doubt: 0.4, sbm: 1.5, refund: 0.5 },
    amt: "denom",
    b: [56, 57, 58, 59],
    msd: "21619111222",
    tw: "MSM",
  },
  {
    fam: "recharge",
    id: "rmt:izipay",
    name: "IZIPAY",
    w: 5.5,
    r: 99.4,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 0.5 },
    amt: "denom",
    b: [56, 57, 58, 59],
    msd: "21699270724",
    tw: "MIZ",
  },
  {
    fam: "recharge",
    id: "rmt:endatao",
    name: "ENDATAO",
    w: 5,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.5, refund: 0.6 },
    amt: "denom",
    b: [56, 57, 58, 59],
    msd: "21692509273",
    tw: "MEN",
  },
  {
    fam: "recharge",
    id: "rmt:runpay",
    name: "RUNPAY",
    w: 3.5,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.6, refund: 0.5 },
    amt: "denom",
    b: [56, 57, 58, 59, 146],
    msd: "21693033354",
    tw: "MRP",
  },
  {
    fam: "recharge",
    id: "rmt:edc",
    name: "EDC",
    w: 3,
    r: 99.1,
    res: { hold: 1.2, doubt: 0.5, sbm: 1.6, refund: 0.6 },
    amt: "denom",
    b: [56, 57, 58, 59],
    msd: "21698276912",
    tw: "MED",
  },
  {
    fam: "recharge",
    id: "rmt:paypos",
    name: "PAYPOS",
    w: 4.5,
    r: 99.0,
    res: { hold: 1.3, doubt: 0.5, sbm: 1.6, refund: 0.6 },
    amt: "denom",
    b: [56, 57, 58, 59],
    msd: "21692836704",
    tw: "MPP",
  },
  {
    fam: "recharge",
    id: "rmt:mytt",
    name: "MyTT",
    w: 22,
    r: 98.4,
    res: { hold: 2.5, doubt: 1, sbm: 2.8, refund: 1 },
    amt: "denom",
    b: [117],
    tw: "MMT",
  },
  {
    fam: "recharge",
    id: "rmt:portail",
    name: "PORTAILTT",
    w: 13,
    r: 98.1,
    res: { hold: 2.8, doubt: 1.2, sbm: 3, refund: 1 },
    amt: "denom",
    b: [131],
    tw: "MPT",
  },
  {
    fam: "recharge",
    id: "rmt:po9",
    name: "PO9",
    w: 9,
    r: 97.8,
    res: { hold: 3.2, doubt: 1.3, sbm: 3.2, refund: 1.1 },
    amt: "denom",
    b: [148],
    tw: "MP9",
  },
  {
    fam: "recharge",
    id: "rmt:eshop",
    name: "Eshop",
    w: 8,
    r: 98.7,
    res: { hold: 2.2, doubt: 0.9, sbm: 2.6, refund: 0.9 },
    amt: "denom",
    b: [155],
    tw: "MES",
  },
  {
    fam: "recharge",
    id: "rmt:callcenter",
    name: "Callcenter/XV",
    w: 2.5,
    r: 96.4,
    res: { hold: 4.6, doubt: 2, sbm: 4, refund: 1.1 },
    amt: "denom",
    b: [7, 37],
    msd: "21692885461",
    tw: "MCC",
  },
  {
    fam: "recharge",
    id: "rmt:dtone",
    name: "DTOne",
    w: 36,
    r: 92.4,
    res: { hold: 12, doubt: 4, sbm: 5, refund: 2.5 },
    amt: "denom",
    b: [42, 43, 44, 45, 46, 47],
    tw: "MDT",
  },
  {
    fam: "recharge",
    id: "rmt:bonusdt",
    name: "Bonus DTone",
    w: 1.2,
    r: 93.5,
    res: { hold: 8, doubt: 3, sbm: 4, refund: 4 },
    amt: "bonus",
    b: [48],
    msd: "21692885410",
    tw: "MBD",
  },
  {
    fam: "recharge",
    id: "rmt:bonussrd",
    name: "Bonus suite recharge DATA",
    w: 1.0,
    r: 93.8,
    res: { hold: 8, doubt: 3, sbm: 4, refund: 4 },
    amt: "bonus",
    b: [96],
    msd: "21692885467",
    tw: "MBS",
  },
  {
    fam: "recharge",
    id: "rmt:taraji",
    name: "TARAJI MOBILE",
    w: 11,
    r: 95.1,
    res: { hold: 5, doubt: 2.2, sbm: 3.5, refund: 1.2 },
    amt: "denom",
    b: [56, 57, 58, 59],
    l: 17,
    tw: "MTA",
  },

  // ── II. Recharge Voix — Lignes Mobiles — Voucher (mixed voucher-length subtypes)
  {
    fam: "recharge",
    id: "rmv:ussd123",
    name: "USSD 123",
    w: 24,
    r: 94.7,
    res: { hold: 6.4, doubt: 2.4, sbm: 3.5, refund: 2.6 },
    amt: "denom",
    vt: "voucher",
    b: [109],
    msd: "2160123456789",
    tw: "MV3",
  },
  {
    fam: "recharge",
    id: "rmv:ussd170",
    name: "USSD 170",
    w: 29,
    r: 95.3,
    res: { hold: 5.8, doubt: 2.2, sbm: 3.5, refund: 2.3 },
    amt: "denom",
    vt: "voucher",
    b: [109],
    l: 6,
    tw: "MVU",
  },
  {
    fam: "recharge",
    id: "rmv:mytt",
    name: "MyTT",
    w: 8,
    r: 97.6,
    res: { hold: 3.5, doubt: 1.4, sbm: 3.5, refund: 1.9 },
    amt: "denom",
    vt: "voucher",
    b: [121],
    tw: "MVM",
  },
  {
    fam: "recharge",
    id: "rmv:portail",
    name: "PortailTT",
    w: 5,
    r: 97.3,
    res: { hold: 3.8, doubt: 1.5, sbm: 3.6, refund: 2 },
    amt: "denom",
    vt: "voucher",
    b: [135],
    tw: "MVP",
  },
  {
    fam: "recharge",
    id: "rmv:callcenter",
    name: "CallCenter/XV",
    w: 1.5,
    r: 95.9,
    res: { hold: 5, doubt: 2.2, sbm: 4, refund: 2.4 },
    amt: "denom",
    vt: "voucher",
    b: [161],
    tw: "MVC",
  },
  {
    fam: "recharge",
    id: "rmv:po9",
    name: "PO9",
    w: 4.5,
    r: 96.8,
    res: { hold: 4.2, doubt: 1.7, sbm: 3.6, refund: 2.2 },
    amt: "denom",
    vt: "voucher",
    b: [152],
    tw: "MV9",
  },

  // ── III. DATA — Internet Sabba (électronique)
  {
    fam: "recharge",
    id: "s:ussd236",
    name: "USSD 236",
    w: 22,
    r: 95.4,
    res: { hold: 5, doubt: 2, sbm: 3, refund: 1.2 },
    amt: "data",
    b: [95],
    l: 9,
    tw: "SU3",
  },
  {
    fam: "recharge",
    id: "s:ussd170",
    name: "USSD 170",
    w: 26,
    r: 95.7,
    res: { hold: 4.8, doubt: 2, sbm: 3, refund: 1.1 },
    amt: "data",
    b: [95],
    l: 6,
    tw: "SU7",
  },
  {
    fam: "recharge",
    id: "s:espaces",
    name: "ESPACES TT",
    w: 16,
    r: 97.5,
    res: { hold: 3.2, doubt: 1.3, sbm: 2.6, refund: 1 },
    amt: "data",
    b: [95],
    l: 12,
    tw: "SET",
  },
  {
    fam: "recharge",
    id: "s:portail",
    name: "PORTAIL TT",
    w: 7,
    r: 98.2,
    res: { hold: 2.4, doubt: 1, sbm: 2.6, refund: 0.9 },
    amt: "data",
    b: [137],
    tw: "SPT",
  },
  {
    fam: "recharge",
    id: "s:mytt",
    name: "MYTT",
    w: 11,
    r: 98.0,
    res: { hold: 2.6, doubt: 1.1, sbm: 2.8, refund: 1 },
    amt: "data",
    b: [123],
    tw: "SMT1",
  },
  {
    fam: "recharge",
    id: "s:runpay",
    name: "RUNPAY",
    w: 2.5,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.5, refund: 0.5 },
    amt: "data",
    b: [95],
    msd: "21693033354",
    tw: "SRP",
  },
  {
    fam: "recharge",
    id: "s:paypos",
    name: "PAYSPOS",
    w: 2,
    r: 99.1,
    res: { hold: 1.2, doubt: 0.5, sbm: 1.5, refund: 0.5 },
    amt: "data",
    b: [95],
    msd: "21692836704",
    tw: "SPP",
  },
  {
    fam: "recharge",
    id: "s:edc",
    name: "EDC",
    w: 1.8,
    r: 99.1,
    res: { hold: 1.2, doubt: 0.5, sbm: 1.5, refund: 0.5 },
    amt: "data",
    b: [95],
    msd: "21698276912",
    tw: "SED",
  },
  {
    fam: "recharge",
    id: "s:endatao",
    name: "ENDATAO",
    w: 2,
    r: 99.2,
    res: { hold: 1.1, doubt: 0.5, sbm: 1.5, refund: 0.5 },
    amt: "data",
    b: [95],
    msd: "21692509273",
    tw: "SEN",
  },
  {
    fam: "recharge",
    id: "s:izipay",
    name: "IZIPAY",
    w: 2.5,
    r: 99.3,
    res: { hold: 1, doubt: 0.4, sbm: 1.4, refund: 0.5 },
    amt: "data",
    b: [95],
    msd: "21699270724",
    tw: "SIZ",
  },
  {
    fam: "recharge",
    id: "s:topnet",
    name: "TOPNET",
    w: 8,
    r: 99.0,
    res: { hold: 1.5, doubt: 0.7, sbm: 1.8, refund: 0.6 },
    amt: "data",
    b: [95],
    l: 5,
    g: 696,
    tw: "STN",
  },
  {
    fam: "recharge",
    id: "s:taraji",
    name: "TARAJI MOBILE",
    w: 1.5,
    r: 95.2,
    res: { hold: 5, doubt: 2.2, sbm: 3.4, refund: 1.3 },
    amt: "data",
    b: [95],
    msd: "21690082810",
    tw: "STA",
  },

  // ── III. DATA — Evoucher DATA
  {
    fam: "recharge",
    id: "de:ussd227",
    name: "USSD 227",
    w: 15,
    r: 94.9,
    res: { hold: 4.5, doubt: 1.8, sbm: 3, refund: 1.6 },
    amt: "data",
    vt: "od",
    b: [158],
    tw: "DU2",
  },

  // ── Uncategorizable rows (no canal condition matches) — exercises the Other bucket
  {
    fam: "other",
    id: "o:61l8",
    name: "Unclassified",
    w: 0.5,
    r: 92,
    res: { hold: 8, doubt: 3, sbm: 4, refund: 1 },
    amt: "denom",
    b: [61],
    l: 8,
    tw: "UNK",
  },
  {
    fam: "other",
    id: "o:56l4",
    name: "Unclassified",
    w: 0.3,
    r: 92.5,
    res: { hold: 7, doubt: 3, sbm: 4, refund: 1 },
    amt: "denom",
    b: [56, 57, 58, 59],
    l: 4,
    tw: "UNK",
  },
  {
    fam: "other",
    id: "o:9g999",
    name: "Unclassified",
    w: 0.2,
    r: 93,
    res: { hold: 7, doubt: 3, sbm: 4, refund: 1 },
    amt: "denom",
    b: [9],
    l: 14,
    g: 999,
    tw: "UNK",
  },
  {
    fam: "other",
    id: "o:35g999",
    name: "Unclassified",
    w: 0.1,
    r: 93,
    res: { hold: 7, doubt: 3, sbm: 4, refund: 1 },
    amt: "bill",
    b: [35],
    l: 14,
    g: 999,
    tw: "UNK",
  },
  {
    fam: "other",
    id: "o:39term",
    name: "Unclassified",
    w: 0.2,
    r: 92.5,
    res: { hold: 8, doubt: 3, sbm: 4, refund: 1.5 },
    amt: "bill",
    b: [39],
    msd: "21618999999",
    tw: "UNK",
  },
  {
    fam: "other",
    id: "o:95l20",
    name: "Unclassified",
    w: 0.2,
    r: 92.8,
    res: { hold: 7.5, doubt: 3, sbm: 4, refund: 1.2 },
    amt: "data",
    b: [95],
    l: 20,
    tw: "UNK",
  },
];

// ─── Brand presentation ───────────────────────────────────────────────────────

const BRAND_LABEL = {
  39: "Bill_Payment",
  35: "Bill_Payment_ATB",
  88: "Credit_Transfer",
  89: "Credit_Transfer_Bonus",
  111: "Credit_Transfer_CashOut",
  159: "Credit_Elec_Personnel_TT",
  98: "Voucher_For_Payment_Generation",
  99: "Voucher_For_Payment_Redemption",
  100: "Refund_Of_Voucher_Redeemed",
  119: "Evoucher_Ondemand_TT_Fixe",
  120: "Evoucher_Ondemand_TT_Data",
  133: "Evoucher_Ondemand_PortailTT_Fixe",
  134: "Evoucher_Ondemand_PortailTT_Data",
  150: "Evoucher_Ondemand_PO9_Fixe",
  151: "Evoucher_Ondemand_PO9_Data",
  160: "Evoucher_Ondemand_Aziza",
  157: "Evoucher_Ondemand_Data_Aziza",
  107: "Evoucher_Ondemand_POS",
  115: "Evoucher_Ondemand_POS2",
  166: "TBT_Carte_Convergante_Batch_Generation",
  163: "Activation_Cartes_Recharge_Convergente",
  167: "Annulation_Activation_Cartes_Recharge",
  61: "Recharge_Fixe_Kiosk_61",
  9: "Recharge_Fixe_ATB_9",
  147: "Recharge_Fixe_RUNPAY",
  118: "Recharge_Fixe_MyTT",
  132: "Recharge_Fixe_PortailTT",
  149: "Recharge_Fixe_PO9",
  156: "Recharge_Fixe_Eshop",
  38: "Recharge_Fixe_Callcenter",
  108: "Recharge_Fixe_Voucher_108",
  122: "Recharge_Fixe_Voucher_MyTT",
  136: "Recharge_Fixe_Voucher_PortailTT",
  162: "Recharge_Fixe_Voucher_Callcenter",
  153: "Recharge_Fixe_Voucher_PO9",
  56: "Recharge_Mobile",
  57: "Recharge_Mobile_Corporate",
  58: "Recharge_Mobile_Bonus",
  59: "Recharge_Mobile_Prepaid",
  8: "Recharge_Mobile_ATB_8",
  31: "Recharge_Mobile_ATB_31",
  146: "Recharge_Mobile_RUNPAY",
  117: "Recharge_Mobile_MyTT",
  131: "Recharge_Mobile_PortailTT",
  148: "Recharge_Mobile_PO9",
  155: "Recharge_Mobile_Eshop",
  7: "Recharge_Mobile_Callcenter_7",
  37: "Recharge_Mobile_Callcenter_37",
  42: "DTOne_Topup_42",
  43: "DTOne_Topup_43",
  44: "DTOne_Topup_44",
  45: "DTOne_Topup_45",
  46: "DTOne_Topup_46",
  47: "DTOne_Topup_47",
  48: "DTOne_Bonus",
  96: "Bonus_Suite_Recharge_DATA",
  109: "Recharge_Mobile_Voucher_109",
  121: "Recharge_Mobile_Voucher_MyTT",
  135: "Recharge_Mobile_Voucher_PortailTT",
  161: "Recharge_Mobile_Voucher_Callcenter",
  152: "Recharge_Mobile_Voucher_PO9",
  95: "Internet_Sabba",
  137: "Internet_Sabba_PortailTT",
  123: "Internet_Sabba_MyTT",
  158: "Evoucher_DATA",
};

const SERVICE_BY_BRAND = {
  39: "Bill_Payment_Service",
  35: "Bill_Payment_Service",
  88: "Credit_Transfer_Service",
  89: "Credit_Transfer_Service",
  111: "Credit_Transfer_Service",
  159: "Credit_Transfer_Service",
  98: "Voucher_Payment_Service",
  99: "Voucher_Payment_Service",
  100: "Voucher_Payment_Service",
  95: "Sabba_Service",
  137: "Sabba_Service",
  123: "Sabba_Service",
  166: "Carte_Convergente_Service",
  163: "Carte_Convergente_Service",
  167: "Carte_Convergente_Service",
};

// ─── Date/texture model ───────────────────────────────────────────────────────

const DATE_START_MS = Date.UTC(2025, 3, 30);
const DATE_SPAN_DAYS = 366;
const INCIDENT_OFFSET = 151; // ~2025-09-28 — outage day (rate −14pts, retry storm)
const PROMO_OFFSET = 311; // ~2026-03-06 — volume surge on recharge/voucher

const HOUR_WEIGHTS = [
  0.8, 0.5, 0.3, 0.2, 0.25, 0.5, 1.2, 2.2, 3.6, 4.8, 5.4, 5.6, 5.2, 4.4, 4.2, 4.6, 5.0, 5.8, 6.6,
  6.2, 5.2, 4.0, 2.8, 1.6,
];
const HOUR_TOTAL = HOUR_WEIGHTS.reduce((a, b) => a + b, 0);

function drawHour(rand) {
  const roll = rand() * HOUR_TOTAL;
  let acc = 0;
  for (let h = 0; h < 24; h++) {
    acc += HOUR_WEIGHTS[h];
    if (roll <= acc) return h;
  }
  return 23;
}

function dayWeight(offset, fam, rand) {
  const d = new Date(DATE_START_MS + offset * 86_400_000);
  const dow = d.getUTCDay();
  const dom = d.getUTCDate();
  let w = 0.94 + rand() * 0.12;
  if (dow === 6 || dow === 0) w *= fam === "bill_payment" || fam === "credit_transfer" ? 0.8 : 1.06;
  if (offset === INCIDENT_OFFSET) w *= 1.25;
  else if (offset === PROMO_OFFSET)
    w *= fam === "recharge" || fam === "voucher_convergent" ? 1.8 : 1.3;
  if (fam === "bill_payment" && dom >= 28) w *= 1.4;
  return w;
}

function rateFor(can, offset) {
  let rate = can.r;
  if (offset === INCIDENT_OFFSET) rate -= 14 + can.res.hold * 0.2;
  if (offset === PROMO_OFFSET) rate -= 1.2;
  return Math.min(99.95, Math.max(40, rate));
}

// ─── Customers / terminals ────────────────────────────────────────────────────

function buildCustomers(rand, count) {
  const pool = new Array(count);
  const prefixes = ["9", "2", "4", "5"];
  for (let i = 0; i < count; i++) {
    const msisdn = `216${prefixes[Math.floor(rand() * 4)]}${String(Math.floor(rand() * 100_000_000)).padStart(8, "0")}`;
    pool[i] = { msisdn, name: `ABONNE_${String(i).padStart(7, "0")}` };
  }
  return pool;
}

function makeTerminalTable(rand) {
  const counters = new Map();
  const terminals = new Map();
  return (canalId) => {
    let t = terminals.get(canalId);
    if (!t) {
      t = {
        n: 1 + counters.size,
        terminal: 1 + Math.floor(rand() * 12),
      };
      counters.set(canalId, counters.size);
      terminals.set(canalId, t);
    }
    return t;
  };
}

// ─── Row writer ───────────────────────────────────────────────────────────────

const HEADER =
  "ACCOUNT_ID|ACCOUNT_NAME|ACCOUNT_MSISDN|ACCOUNT_GROUP_ID|ACCOUNT_LAYER_ID|CUSTOMER_MSISDN|CUSTOMER_NAME|CUSTOMER_GROUP_NAME|BRAND_D|BRAND_NAME|BRAND_CATEGORY_ID|BRAND_CATEGORY_NAME|SERVICE_CLASS_ID|SERVICE_CLASS_NAME|TRANSACTION_ID|TRANSACTION_DATE|ORIGINAL_AMOUNT|SOURCE_FEE_1_AMOUNT|SOURCE_FEE_2_AMOUNT|SOURCE_FEE_3_AMOUNT|SOURCE_TAX_AMOUNT|NET_DEBIT_AMOUNT_SOURCE|DEST_COMM1_AMOUNT|DEST_COMM2_AMOUNT|DEST_COMM3_AMOUNT|NET_CREDIT_AMOUNT|REQUEST_ID|EXTERNAL_REFERENCE|REMARK|TRANSACTION_STATUS|REQUESTER_ID|APPROVER_ID|REQUEST_DATE|APPROVE_DATE|CHANNEL|BALANCE_BEFORE|BALANCE_AFTER|REFERENCE_ID|CONFIRMATION_ID|SALES_PERSON|ACCOUNT_NUMBER|GENERATION_TRANSACTION_ID|GENERATION_ACCOUNT_NAME|GENERATION_ACCOUNT_MOBILE_NUMBER|VOUCHER_CODE|SERIAL_NUMBER|EXTRA_INFO1|EXTRA_INFO2|EXTRA_INFO3|EXTRA_INFO4|EXTRA_INFO5";

function fmtDate(ms) {
  const d = new Date(ms);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
}

function channelLabel(can) {
  if (can.id.startsWith("b:")) return "WEB";
  if (can.msd) return "POS";
  if (can.l === 9 || can.l === 8) return "USSD";
  if (can.l === 6) return "USSD";
  if (can.l === 12 || can.l === 17) return "KIOSK";
  if (can.delay === "batch") return "BATCH";
  return "API";
}

function generate(rows, seed, outPath) {
  const rand = mulberry32(seed);
  const customers = buildCustomers(rand, 150_000);
  const terminalOf = makeTerminalTable(rand);

  // Normalized canal picker
  const totalW = CANALS.reduce((s, c) => s + c.w, 0);
  const cum = [];
  let run = 0;
  const infos = CANALS.map((can) => {
    run += can.w / totalW;
    cum.push(run);
    return {
      can,
      count: 0,
      success: 0,
      refund: 0,
      instance: 0,
      declined: 0,
      submitted: 0,
      amount: 0,
    };
  });
  const pickInfo = () => {
    const r = rand();
    let lo = 0;
    let hi = infos.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (r <= cum[mid]) hi = mid;
      else lo = mid + 1;
    }
    return infos[lo];
  };

  // Per-canal count expectations for generation-id reference ranges
  const expectedCount = (id) => {
    const can = CANALS.find((c) => c.id === id);
    return Math.round((can.w / totalW) * rows);
  };
  const vfpGenSize = expectedCount("vfp:gen");
  const vcGenSize = expectedCount("vc:gen");
  const ecSize = CANALS.filter((c) => c.w && c.vt === "od").reduce(
    (s, c) => s + (c.w / totalW) * rows,
    0,
  );

  const familyTally = {};
  const statusCount = {};

  const stream = createWriteStream(outPath, { encoding: "utf8" });
  stream.write(HEADER + "\n");
  let buf = [];

  function emit(line) {
    buf.push(line);
    if (buf.length >= 8192) {
      stream.write(buf.join("\n") + "\n");
      buf = [];
    }
  }

  for (let i = 0; i < rows; i++) {
    const info = pickInfo();
    const can = info.can;
    info.count++;

    // Date: rejection-sample day by day-weight (normalized by max ~2.2), then hour
    let offset;
    for (;;) {
      offset = Math.floor(rand() * DATE_SPAN_DAYS);
      if (rand() < dayWeight(offset, can.fam, rand) / 2.2) break;
    }
    const dayMs = DATE_START_MS + offset * 86_400_000;
    const hour = drawHour(rand);
    const ts = new Date(dayMs);
    ts.setUTCHours(hour, Math.floor(rand() * 60), Math.floor(rand() * 60), 0);

    const amount = drawAmount(rand, can.amt);
    const amountStr = amount.toFixed(2);

    // Canal conditioning fields (mutually exclusive by construction)
    const brand = can.b[Math.floor(rand() * can.b.length)];
    let msisdnField;
    let layerField;
    let groupField;
    if (can.msd) {
      msisdnField = can.msd;
      layerField = "21";
      groupField = "";
    } else {
      const subscriber = customers[Math.floor(rand() * customers.length)];
      msisdnField = subscriber.msisdn;
      layerField = can.l === undefined ? "" : String(can.l);
      groupField = can.g === undefined ? "" : String(can.g);
    }

    const customer = customers[Math.floor(rand() * customers.length)];
    const customerMsisdn = customer.msisdn;

    // Status composition
    const successP = rateFor(can, offset) / 100;
    let holdP = can.res.hold / 1000;
    const doubtP = can.res.doubt / 1000;
    const sbmP = can.res.sbm / 1000;
    let refundP = can.res.refund / 1000;
    if (offset === INCIDENT_OFFSET) {
      holdP *= 3.2;
      refundP *= 1.6;
    }
    const declinedP = Math.max(0, 1 - successP - holdP - doubtP - sbmP - refundP);
    const roll = rand();
    let status;
    if (roll < successP) status = pickWeighted(rand, SUCCESS_CODES);
    else if (roll < successP + refundP) status = pickWeighted(rand, REFUND_CODES);
    else if (roll < successP + refundP + holdP) status = pickWeighted(rand, HOLD_CODES);
    else if (roll < successP + refundP + holdP + doubtP) status = pickWeighted(rand, DOUBT_CODES);
    else if (roll < successP + refundP + holdP + doubtP + sbmP) status = "SBM";
    else status = pickWeighted(rand, DECLINED_CODES);
    statusCount[status] = (statusCount[status] ?? 0) + 1;

    const isSuccess = status.startsWith("PST");
    const isRefund = status.startsWith("RFD");
    if (isSuccess) info.success++;
    else if (isRefund) info.refund++;
    else if (status === "SBM") info.submitted++;
    else if (HOLD_CODES.some(([h]) => h === status) || DOUBT_CODES.some(([h]) => h === status))
      info.instance++;
    else info.declined++;

    // Transaction id: reserved id spaces for generation-type rows, seq otherwise
    let transactionId;
    if (can.id === "vfp:gen") transactionId = 100_000_000 + info.count;
    else if (can.id === "vc:gen") transactionId = 400_000_000 + info.count;
    else if (can.vt === "od") transactionId = 300_150_000 + i;
    else transactionId = 2_000_000 + i;

    // Generation linkage (99/100 → 98; 163/167 → 166's carte ids)
    let generationId = "";
    if (can.genRef === "98")
      generationId = String(100_000_000 + Math.floor(rand() * Math.max(1, vfpGenSize)));
    else if (can.genRef === "166")
      generationId = String(400_000_000 + Math.floor(rand() * Math.max(1, vcGenSize)));

    // Voucher code/serial per subtype
    let voucherType = can.vt;
    if (voucherType === "voucher") voucherType = pickWeighted(rand, VOUCHER_SUBTYPE_PICK);
    let voucherCode = "";
    let serialNumber = "";
    if (voucherType) {
      const spec = VOUCHER_TYPES[voucherType];
      voucherCode = digits(rand, spec.codeLen);
      serialNumber =
        voucherType === "c13"
          ? digits(rand, 8 + Math.floor(rand() * 5))
          : digits(rand, spec.serialLen);
    }

    // Account identity
    const term = terminalOf(can.id);
    const accountId = can.msd ? 4_200_000_000 + term.n : 4_100_000_000 + term.n;
    const accountName = `${can.tw}_T${String(term.terminal).padStart(3, "0")}`;

    const delaySec = can.delay === "batch" ? 20 + rand() * 100 : 2 + rand() * 40;
    const approveTs = new Date(ts.getTime() + delaySec * 1000);

    const balanceBefore = 500 + rand() * 49_500;
    const balanceAfter = isSuccess ? balanceBefore - amount : balanceBefore;

    const referenceId =
      can.fam === "bill_payment" && isSuccess
        ? `INV${3_600_000 + Math.floor(rand() * 100_000)}`
        : "";
    const confirmationId = isSuccess ? `CNF${transactionId}` : "";
    const brandName = BRAND_LABEL[brand] ?? `Brand_${brand}`;
    const serviceName = SERVICE_BY_BRAND[brand] ?? `Service_${brand}`;

    const famT = (familyTally[can.fam] ??= { total: 0, success: 0, refund: 0, successAmount: 0 });
    famT.total++;
    if (isSuccess) {
      famT.success++;
      famT.successAmount += amount;
    }

    emit(
      [
        String(accountId),
        accountName,
        msisdnField,
        groupField,
        layerField,
        customerMsisdn,
        customer.name,
        "GRP_" + String(100 + Math.floor(rand() * 50)),
        String(brand),
        brandName,
        "7",
        "Test",
        "39",
        serviceName,
        String(transactionId),
        fmtDate(ts.getTime()),
        amountStr,
        "0",
        "0",
        "0",
        "0",
        amountStr,
        "0",
        "0",
        "0",
        amountStr,
        String(420_000_000 + i),
        "",
        `fixture:${can.id}`,
        status,
        "",
        "",
        fmtDate(ts.getTime()),
        fmtDate(approveTs.getTime()),
        channelLabel(can),
        balanceBefore.toFixed(2),
        balanceAfter.toFixed(2),
        referenceId,
        confirmationId,
        "",
        "",
        generationId,
        generationId ? `GEN_${can.tw}` : "",
        generationId ? customerMsisdn : "",
        voucherCode,
        serialNumber,
        "",
        "",
        "",
        "",
        "",
      ].join("|"),
    );
  }

  if (buf.length) stream.write(buf.join("\n") + "\n");

  stream.end(() => {
    console.log(`✓ Wrote ${rows.toLocaleString()} rows → ${outPath}`);
    console.log("── Per-family audit (fixture ground truth) ──");
    for (const [fam, t] of Object.entries(familyTally)) {
      console.log(
        `${fam.padEnd(20)} n=${String(t.total).padStart(8)} share=${((t.total / rows) * 100).toFixed(2)}% ` +
          `successRate=${((t.success / Math.max(1, t.total)) * 100).toFixed(2)}% successAmount=${t.successAmount.toFixed(0)}`,
      );
    }
    const activeCanals = infos.filter((x) => x.count > 0).length;
    console.log(`Canals with rows: ${activeCanals}/${CANALS.length}`);
    const statusList = Object.entries(statusCount).sort((a, b) => b[1] - a[1]);
    console.log(`Distinct status codes: ${statusList.length}`);
    console.log(statusList.map(([s, n]) => `${s}:${n}`).join(" "));
  });
}

const { rows, seed, outPath } = parseArgs();
generate(rows, seed, outPath);
