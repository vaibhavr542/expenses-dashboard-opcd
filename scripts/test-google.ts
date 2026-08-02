/**
 * Isolation smoke test for Sheets + Drive.
 *
 * Usage (after filling .env.local):
 *   npx tsx scripts/test-google.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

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

  const { getConfig, getExpenses } = await import("../src/lib/sheets");
  const { uploadBillFile } = await import("../src/lib/drive");

  console.log("Reading Config tab…");
  const config = await getConfig();
  console.log(
    JSON.stringify(
      {
        subCategories: config.subCategories.length,
        colleges: config.colleges.length,
        cities: config.cities.length,
        teamMembers: config.teamMembers.length,
        paymentSources: config.paymentSources,
        sampleSubCategories: config.subCategories.slice(0, 3),
        sampleColleges: config.colleges.slice(0, 3),
      },
      null,
      2
    )
  );

  console.log("\nReading Expenses tab…");
  const expenses = await getExpenses();
  console.log(`Found ${expenses.length} expense row(s).`);
  if (expenses[0]) {
    console.log("Latest:", expenses[expenses.length - 1]?.expenseId);
  }

  console.log("\nUploading dummy bill to Drive…");
  const dummy = Buffer.from(
    "%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
    "utf8"
  );
  const uploaded = await uploadBillFile(dummy, {
    fileName: `opcd-smoke-test-${Date.now()}.pdf`,
    mimeType: "application/pdf",
  });
  console.log("Uploaded:", uploaded);
  console.log("\nAll smoke checks passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
