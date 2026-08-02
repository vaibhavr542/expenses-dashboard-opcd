/**
 * Migrate Expenses tab: City (J) → Transit From (J) + Transit To (K),
 * shifting Description onward by one column.
 *
 * Usage: npx tsx scripts/migrate-transit-columns.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { EXPENSE_HEADERS } from "../src/lib/types";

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

async function main() {
  loadEnvLocal();
  const { getGoogleAuth, getSheetId } = await import("../src/lib/google-auth");
  const { google } = await import("googleapis");
  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth() });
  const spreadsheetId = getSheetId();

  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const expensesSheet = meta.data.sheets?.find(
    (s) => s.properties?.title === "Expenses"
  );
  if (!expensesSheet?.properties?.sheetId && expensesSheet?.properties?.sheetId !== 0) {
    throw new Error("Expenses sheet not found");
  }
  const sheetId = expensesSheet.properties!.sheetId!;

  const current = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "Expenses!A1:R",
  });
  const rows = current.data.values ?? [];
  if (rows.length === 0) {
    throw new Error("Expenses tab is empty");
  }

  const header = rows[0].map((c) => String(c).trim());
  if (header[9] === "Transit From" && header[10] === "Transit To") {
    console.log("Already migrated — headers look correct.");
    return;
  }
  if (header[9] !== "City") {
    throw new Error(
      `Unexpected header at column J: "${header[9]}". Expected "City".`
    );
  }

  // Insert a blank column at index 10 (K), shifting Description onward.
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          insertDimension: {
            range: {
              sheetId,
              dimension: "COLUMNS",
              startIndex: 10,
              endIndex: 11,
            },
            inheritFromBefore: true,
          },
        },
      ],
    },
  });

  // Rewrite headers A1:S1
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: "Expenses!A1:S1",
    valueInputOption: "RAW",
    requestBody: { values: [[...EXPENSE_HEADERS]] },
  });

  // Clear legacy City values on non-Transit rows (now in Transit From).
  // Also clear any accidental values that landed in Transit To from the insert.
  const dataRows = rows.slice(1);
  if (dataRows.length > 0) {
    const updates: { range: string; values: string[][] }[] = [];
    dataRows.forEach((row, i) => {
      const rowNumber = i + 2;
      const attribution = String(row[7] ?? "").trim();
      if (attribution !== "Transit") {
        updates.push({
          range: `Expenses!J${rowNumber}:K${rowNumber}`,
          values: [["", ""]],
        });
      } else {
        // Keep old City in Transit From; Transit To stays empty for backfill.
        updates.push({
          range: `Expenses!K${rowNumber}`,
          values: [[""]],
        });
      }
    });

    if (updates.length > 0) {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: "USER_ENTERED",
          data: updates,
        },
      });
    }
  }

  const verify = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "Expenses!A1:S2",
  });
  console.log("Migration complete.");
  console.log(JSON.stringify(verify.data.values, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
