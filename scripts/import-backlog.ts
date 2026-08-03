/**
 * One-time backlog import: Import Staging → Expenses.
 *
 * Actual Import Staging columns (A–L) — differs slightly from the v2 write-up:
 *   A Sno | B Date | C Remark | D Amount | E Receipt (label, not URL)
 *   F Payment SS | G Paid by | H Category | I College | J Attribution Type
 *   K Transit ("City to City") | L Payment Source (Config list names)
 *
 * Usage:
 *   npx tsx scripts/import-backlog.ts            # dry-run (default, no writes)
 *   npx tsx scripts/import-backlog.ts --dry-run  # same
 *   npx tsx scripts/import-backlog.ts --write    # append to Expenses
 *
 * Judgment calls:
 *   - Submitted By = "Backlog Import" (Paid by ≠ form submitter)
 *   - Payment Source Name = Paid by (person who paid)
 *   - Payment Source = staging column L as-is (matches Config paymentSources,
 *     not the old PM-CC/CEO-CC/Company Finance/Individual enums)
 *   - Transit "X to Y" is split into Transit From / Transit To
 *   - Bill Drive Link left blank — Receipt/Payment SS are filenames, not URLs
 *   - Approval Date = expense Date (not today)
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  computeApprovalRequired,
  computeReimbursementStatus,
  nextExpenseId,
} from "../src/lib/business-logic";
import { parseAmount } from "../src/lib/format";
import {
  COST_ATTRIBUTION_TYPES,
  type CostAttributionType,
} from "../src/lib/types";

const STAGING_TAB = "Import Staging";
const EXPENSES_TAB = "Expenses";
const SUBMITTED_BY = "Backlog Import";
const APPROVED_BY = "Backlog Import";

/** Common typos / aliases → Config Cities names. */
const CITY_ALIASES: Record<string, string> = {
  ahemdabad: "Ahmedabad",
  ahmedabad: "Ahmedabad",
  hyderabd: "Hyderabad",
  hyderabad: "Hyderabad",
  bengaluru: "Bengaluru",
  bangalore: "Bengaluru",
  delhi: "Delhi NCR",
  "delhi ncr": "Delhi NCR",
  pune: "Pune",
  jaipur: "Jaipur",
  chandigarh: "Chandigarh",
};

/** Staging Category → Config Sub Category. */
const CATEGORY_ALIASES: Record<string, string> = {
  "Crew Train": "Crew Travel",
  "Crew Flights": "Crew Travel",
};

function resolveCategory(raw: string): string {
  const trimmed = raw.trim();
  return CATEGORY_ALIASES[trimmed] ?? trimmed;
}

interface StagingRow {
  sheetRow: number;
  sno: string;
  dateRaw: string;
  remark: string;
  amountRaw: string;
  receipt: string;
  paymentSs: string;
  paidBy: string;
  category: string;
  collegeName: string;
  costAttributionType: string;
  transitRaw: string;
  paymentSource: string;
}

interface ExpenseRowValues {
  expenseId: string;
  timestamp: string;
  submittedBy: string;
  subCategory: string;
  paymentSource: string;
  paymentSourceName: string;
  amount: number;
  costAttributionType: string;
  collegeName: string;
  transitFrom: string;
  transitTo: string;
  description: string;
  billDriveLink: string;
  approvalRequired: boolean;
  approvalStatus: string;
  approvedBy: string;
  approvalDate: string;
  reimbursementStatus: string;
  reimbursementPaidDate: string;
}

interface ValidRow {
  staging: StagingRow;
  expense: ExpenseRowValues;
  warnings: string[];
}

interface FailedRow {
  sheetRow: number;
  sno: string;
  reasons: string[];
}

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function cell(row: string[], index: number): string {
  return row[index] !== undefined && row[index] !== null
    ? String(row[index]).trim()
    : "";
}

/** Skip rows that are empty or Sno-only stubs. */
function isIgnorableRow(row: string[]): boolean {
  const meaningful = row
    .slice(1) // ignore Sno
    .some((c) => String(c ?? "").trim());
  return !meaningful;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Parse staging Date into a Date (UTC noon).
 * Handles: "27June 2026", "28 June 2026", "25 - Jun - 2026",
 * "08/07/2026", ISO, and Sheets serials.
 */
function parseStagingDate(raw: string): Date | null {
  const value = raw.trim();
  if (!value) return null;

  if (/^\d+(\.\d+)?$/.test(value)) {
    const serial = Number(value);
    if (serial > 20000 && serial < 100000) {
      const ms = Math.round((serial - 25569) * 86400 * 1000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  // "27June 2026" / "27 June 2026" / "25 - Jun - 2026"
  const named =
    /^(\d{1,2})\s*[-\s]*([A-Za-z]+)\s*[-\s]*(\d{2,4})$/.exec(value);
  if (named) {
    const day = Number(named[1]);
    const month = MONTHS[named[2].toLowerCase()];
    let year = Number(named[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    }
  }

  const slash = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(value);
  if (slash) {
    let day = Number(slash[1]);
    let month = Number(slash[2]);
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    if (day > 12 && month <= 12) {
      // DD/MM
    } else if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    // both ≤ 12 → assume DD/MM (IN)
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    }
  }

  const iso = new Date(value);
  if (!Number.isNaN(iso.getTime())) return iso;
  return null;
}

function toIsoTimestamp(date: Date): string {
  return date.toISOString();
}

function toApprovalDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function normalizeCity(raw: string, configCities: Set<string>): string | null {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  if (configCities.has(trimmed)) return trimmed;

  const alias = CITY_ALIASES[trimmed.toLowerCase()];
  if (alias && configCities.has(alias)) return alias;

  // Case-insensitive match against Config
  for (const city of configCities) {
    if (city.toLowerCase() === trimmed.toLowerCase()) return city;
  }
  return null;
}

/** Split "Pune to Hyderabad" / "Delhi NCR to Pune" into From/To. */
function parseTransitRoute(
  raw: string,
  configCities: Set<string>
): { from: string; to: string } | { error: string } {
  const value = raw.trim().replace(/\s+/g, " ");
  if (!value) return { error: "Transit route is blank" };

  const parts = value.split(/\s+to\s+/i);
  if (parts.length !== 2) {
    return {
      error: `Transit must look like "City to City" (got "${raw}")`,
    };
  }

  const from = normalizeCity(parts[0], configCities);
  const to = normalizeCity(parts[1], configCities);

  if (!from || !to) {
    return {
      error: `Could not map transit cities from "${raw}" (from=${parts[0]}, to=${parts[1]})`,
    };
  }
  if (from === to) {
    return { error: "Transit From and Transit To must be different" };
  }
  return { from, to };
}

function normalizeCollege(
  raw: string,
  collegeSet: Set<string>
): { name: string; warning?: string } {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (collegeSet.has(trimmed)) return { name: trimmed };
  for (const c of collegeSet) {
    if (c.toLowerCase() === trimmed.toLowerCase()) return { name: c };
  }
  return {
    name: trimmed,
    warning: `College "${trimmed}" not in Config Colleges`,
  };
}

function expenseToSheetRow(e: ExpenseRowValues): (string | number)[] {
  return [
    e.expenseId,
    e.timestamp,
    e.submittedBy,
    e.subCategory,
    e.paymentSource,
    e.paymentSourceName,
    e.amount,
    e.costAttributionType,
    e.collegeName,
    e.transitFrom,
    e.transitTo,
    e.description,
    e.billDriveLink,
    e.approvalRequired ? "TRUE" : "FALSE",
    e.approvalStatus,
    e.approvedBy,
    e.approvalDate,
    e.reimbursementStatus,
    e.reimbursementPaidDate,
  ];
}

function parseArgs(argv: string[]) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(`Usage:
  npx tsx scripts/import-backlog.ts           # dry-run (default)
  npx tsx scripts/import-backlog.ts --dry-run # dry-run
  npx tsx scripts/import-backlog.ts --write   # append rows to Expenses

Safety: dry-run is the default. Pass --write only after reviewing dry-run output.`);
    process.exit(0);
  }
  const write = argv.includes("--write");
  if (argv.includes("--dry-run") && write) {
    console.error("Pass either --dry-run or --write, not both.");
    process.exit(1);
  }
  return { dryRun: !write, write };
}

async function main() {
  loadEnvLocal();
  const { dryRun, write } = parseArgs(process.argv.slice(2));

  const { getGoogleAuth, getSheetId } = await import("../src/lib/google-auth");
  const { getConfig, getExpenses } = await import("../src/lib/sheets");
  const { google } = await import("googleapis");

  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth() });
  const spreadsheetId = getSheetId();

  console.log(`\n=== OPCD Backlog Import (${dryRun ? "DRY-RUN" : "WRITE"}) ===\n`);
  console.log("Schema notes (actual Import Staging A–L):");
  console.log("  • Payment Source = column L (Config names like \"Vaibhav UPI\")");
  console.log("  • Payment Source Name = Paid by (column G)");
  console.log("  • Transit column K is \"City to City\" → split to From/To");
  console.log("  • Receipt is a filename/label, not a Drive URL → Bill Drive Link blank");
  console.log("  • Submitted By = \"Backlog Import\" (Paid by is payer, not submitter)");
  console.log("  • Approval Date = expense Date from staging\n");

  const [config, existingExpenses] = await Promise.all([
    getConfig(),
    getExpenses(),
  ]);

  const subCategorySet = new Set(config.subCategories);
  const collegeSet = new Set(config.colleges);
  const citySet = new Set(config.cities);
  const paymentSourceSet = new Set(config.paymentSources);

  const backlogAlready = existingExpenses.filter(
    (e) => e.submittedBy === SUBMITTED_BY || e.approvedBy === APPROVED_BY
  );
  if (backlogAlready.length > 0) {
    console.warn(
      `⚠ WARNING: Expenses already has ${backlogAlready.length} row(s) marked Backlog Import.`
    );
    console.warn(
      "  Re-running may create duplicates. Spot-check before --write.\n"
    );
  }

  let maxId: string | null = null;
  let maxNum = 0;
  for (const e of existingExpenses) {
    const m = /^EXP-(\d+)$/i.exec(e.expenseId);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (n > maxNum) {
        maxNum = n;
        maxId = e.expenseId;
      }
    }
  }

  console.log(
    `Live Expenses: ${existingExpenses.length} row(s), max ID = ${maxId ?? "(none)"}`
  );

  const stagingRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${STAGING_TAB}!A2:L`,
  });
  const rawRows = stagingRes.data.values ?? [];

  const stagingRows: StagingRow[] = [];
  let ignored = 0;
  rawRows.forEach((row, index) => {
    const r = row as string[];
    if (isIgnorableRow(r)) {
      ignored++;
      return;
    }
    stagingRows.push({
      sheetRow: index + 2,
      sno: cell(r, 0),
      dateRaw: cell(r, 1),
      remark: cell(r, 2),
      amountRaw: cell(r, 3),
      receipt: cell(r, 4),
      paymentSs: cell(r, 5),
      paidBy: cell(r, 6),
      category: cell(r, 7),
      collegeName: cell(r, 8),
      costAttributionType: cell(r, 9),
      transitRaw: cell(r, 10),
      paymentSource: cell(r, 11),
    });
  });

  console.log(
    `Import Staging: ${stagingRows.length} data row(s) (${ignored} empty/stub skipped).\n`
  );

  if (stagingRows.length === 0) {
    console.log("Nothing to import.");
    return;
  }

  if (stagingRows.length < 50) {
    console.warn(
      `⚠ Staging has only ${stagingRows.length} rows — expected a multi-week backlog. Confirm the tab is complete.\n`
    );
  }

  const valid: ValidRow[] = [];
  const failed: FailedRow[] = [];
  const unknownCategories = new Set<string>();
  const unknownColleges = new Set<string>();
  const unknownPaymentSources = new Set<string>();
  let missingBillLinks = 0;

  let nextIdSeed = maxId;

  for (const staging of stagingRows) {
    const reasons: string[] = [];
    const warnings: string[] = [];

    const amount = parseAmount(staging.amountRaw);
    if (!(amount > 0)) {
      reasons.push(`Amount must be > 0 (got "${staging.amountRaw}")`);
    }

    const parsedDate = parseStagingDate(staging.dateRaw);
    if (!parsedDate) {
      reasons.push(`Unparseable Date "${staging.dateRaw}"`);
    }

    const category = resolveCategory(staging.category);
    if (!staging.category) {
      reasons.push("Category is blank");
    } else if (!subCategorySet.has(category)) {
      unknownCategories.add(category);
      warnings.push(
        `Category "${category}" not in Config Sub Categories`
      );
    } else if (category !== staging.category) {
      warnings.push(
        `Category "${staging.category}" mapped → "${category}"`
      );
    }

    const attribution = staging.costAttributionType as CostAttributionType;
    if (!COST_ATTRIBUTION_TYPES.includes(attribution)) {
      reasons.push(
        `Invalid Attribution Type "${staging.costAttributionType}" (need College/Transit/Grand Finale/General)`
      );
    }

    let collegeName = "";
    let transitFrom = "";
    let transitTo = "";

    if (attribution === "College") {
      if (!staging.collegeName) {
        reasons.push("College required when Attribution Type = College");
      } else {
        const normalized = normalizeCollege(staging.collegeName, collegeSet);
        collegeName = normalized.name;
        if (normalized.warning) {
          unknownColleges.add(collegeName);
          warnings.push(normalized.warning);
        }
      }
    }

    if (attribution === "Transit") {
      const route = parseTransitRoute(staging.transitRaw, citySet);
      if ("error" in route) {
        reasons.push(route.error);
      } else {
        transitFrom = route.from;
        transitTo = route.to;
      }
    }

    if (!staging.paymentSource) {
      reasons.push("Payment Source is blank");
    } else if (!paymentSourceSet.has(staging.paymentSource)) {
      unknownPaymentSources.add(staging.paymentSource);
      warnings.push(
        `Payment Source "${staging.paymentSource}" not in Config — importing anyway`
      );
    }

    const paymentSourceName =
      staging.paymentSource === "Company Finance" ||
      staging.paymentSource === "MaxL Finance"
        ? ""
        : staging.paidBy;

    if (
      staging.paymentSource &&
      staging.paymentSource !== "Company Finance" &&
      staging.paymentSource !== "MaxL Finance" &&
      !paymentSourceName
    ) {
      warnings.push("Paid by is blank — Payment Source Name will be empty");
    }

    if (!staging.remark) {
      warnings.push("Remark/Description is blank");
    }

    // Receipt is never a URL in this staging dump
    if (staging.receipt && /^https?:\/\//i.test(staging.receipt)) {
      // unexpected but nice if present
    } else {
      missingBillLinks++;
      if (staging.receipt) {
        warnings.push(
          `Receipt "${staging.receipt}" is not a URL — Bill Drive Link left blank`
        );
      }
    }

    if (reasons.length > 0) {
      failed.push({
        sheetRow: staging.sheetRow,
        sno: staging.sno,
        reasons,
      });
      continue;
    }

    const expenseId = nextExpenseId(nextIdSeed);
    nextIdSeed = expenseId;

    const billDriveLink = /^https?:\/\//i.test(staging.receipt)
      ? staging.receipt
      : "";

    valid.push({
      staging,
      warnings,
      expense: {
        expenseId,
        timestamp: toIsoTimestamp(parsedDate!),
        submittedBy: SUBMITTED_BY,
        subCategory: category,
        paymentSource: staging.paymentSource,
        paymentSourceName,
        amount,
        costAttributionType: attribution,
        collegeName,
        transitFrom,
        transitTo,
        description: staging.remark,
        billDriveLink,
        approvalRequired: computeApprovalRequired(amount),
        approvalStatus: "Approved",
        approvedBy: APPROVED_BY,
        approvalDate: toApprovalDate(parsedDate!),
        reimbursementStatus: computeReimbursementStatus(
          staging.paymentSource === "MaxL Finance"
            ? "Company Finance"
            : staging.paymentSource
        ),
        reimbursementPaidDate: "",
      },
    });
  }

  console.log("--- Preview (first 8 valid rows) ---");
  for (const row of valid.slice(0, 8)) {
    const e = row.expense;
    const route =
      e.costAttributionType === "Transit"
        ? ` | ${e.transitFrom} → ${e.transitTo}`
        : e.collegeName
          ? ` | ${e.collegeName}`
          : "";
    console.log(
      `  ${e.expenseId} | ${e.approvalDate} | ₹${e.amount} | ${e.costAttributionType}${route} | ${e.subCategory} | ${e.paymentSource} (${e.paymentSourceName || "—"}) | ${e.description.slice(0, 36)}`
    );
  }
  if (valid.length > 8) {
    console.log(`  … and ${valid.length - 8} more`);
  }

  if (failed.length > 0) {
    console.log(`\n--- Failed validation (${failed.length}) ---`);
    for (const f of failed) {
      console.log(
        `  Row ${f.sheetRow}${f.sno ? ` (Sno ${f.sno})` : ""}: ${f.reasons.join("; ")}`
      );
    }
  }

  const warned = valid.filter((v) => v.warnings.length > 0);
  // Don't dump hundreds of "Receipt is not a URL" lines — summarize
  const nonReceiptWarnings = warned.filter((v) =>
    v.warnings.some((w) => !w.includes("Bill Drive Link left blank"))
  );
  if (nonReceiptWarnings.length > 0) {
    console.log(
      `\n--- Soft warnings on valid rows (${nonReceiptWarnings.length}, excl. missing bill links) ---`
    );
    for (const w of nonReceiptWarnings.slice(0, 40)) {
      const notes = w.warnings.filter(
        (x) => !x.includes("Bill Drive Link left blank")
      );
      console.log(
        `  Row ${w.staging.sheetRow} → ${w.expense.expenseId}: ${notes.join("; ")}`
      );
    }
    if (nonReceiptWarnings.length > 40) {
      console.log(`  … and ${nonReceiptWarnings.length - 40} more`);
    }
  }

  if (missingBillLinks > 0) {
    console.log(
      `\n⚠ ${missingBillLinks} row(s) have no Drive URL in Receipt — Bill Drive Link will be blank.`
    );
  }

  if (unknownCategories.size > 0) {
    console.log("\n--- Categories not in Config (fix by hand if needed) ---");
    for (const c of [...unknownCategories].sort()) console.log(`  • ${c}`);
  }
  if (unknownColleges.size > 0) {
    console.log("\n--- Colleges not in Config ---");
    for (const c of [...unknownColleges].sort()) console.log(`  • ${c}`);
  }
  if (unknownPaymentSources.size > 0) {
    console.log("\n--- Payment Sources not in Config ---");
    for (const c of [...unknownPaymentSources].sort()) console.log(`  • ${c}`);
  }

  const firstId = valid[0]?.expense.expenseId;
  const lastNewId = valid[valid.length - 1]?.expense.expenseId;

  console.log("\n=== Summary ===");
  console.log(`  Staging rows read:     ${stagingRows.length}`);
  console.log(`  Valid to import:       ${valid.length}`);
  console.log(`  Failed validation:     ${failed.length}`);
  console.log(
    `  New Expense ID range:  ${firstId && lastNewId ? `${firstId} → ${lastNewId}` : "(none)"}`
  );
  console.log(`  Mode:                  ${write ? "WRITE" : "DRY-RUN"}`);

  if (!write) {
    console.log(
      "\nDry-run only — nothing written. Fix failed rows in Import Staging,"
    );
    console.log("re-run dry-run until clean, then:");
    console.log("  npx tsx scripts/import-backlog.ts --write");
  } else if (valid.length === 0) {
    console.log("\nNo valid rows to write.");
  } else {
    const values = valid.map((v) => expenseToSheetRow(v.expense));
    // Batch append in chunks of 100 to stay under request size limits
    const CHUNK = 100;
    for (let i = 0; i < values.length; i += CHUNK) {
      const chunk = values.slice(i, i + CHUNK);
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${EXPENSES_TAB}!A:S`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: chunk },
      });
      console.log(
        `  Appended chunk ${Math.floor(i / CHUNK) + 1}: ${chunk.length} row(s)`
      );
    }
    console.log(
      `\n✓ Appended ${valid.length} row(s) to Expenses (${firstId} → ${lastNewId}).`
    );
    console.log("Import Staging was not modified (kept as audit trail).");
  }

  console.log(`
After import:
  1. Spot-check a handful of Expenses rows against Import Staging.
  2. Open Cost Report and confirm historical totals look right.
  3. Decide if Submitted By = "Backlog Import" is fine long-term, or manually
     correct those cells to real team-member names later.
  4. Bill links are blank for this backlog — attach Drive URLs later if needed.
`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
