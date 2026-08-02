import { google, sheets_v4 } from "googleapis";
import { buildExpenseFields, nextExpenseId } from "./business-logic";
import { parseAmount, parseBool } from "./format";
import { getGoogleAuth, getSheetId } from "./google-auth";
import type {
  Config,
  Expense,
  ExpenseFilter,
  ExpenseInput,
  ExpenseUpdates,
} from "./types";
import { EXPENSE_HEADERS } from "./types";

const CONFIG_TAB = "Config";
const EXPENSES_TAB = "Expenses";

/** Column index map for Expenses (0-based). A–S. */
const COL = {
  expenseId: 0,
  timestamp: 1,
  submittedBy: 2,
  subCategory: 3,
  paymentSource: 4,
  paymentSourceName: 5,
  amount: 6,
  costAttributionType: 7,
  collegeName: 8,
  transitFrom: 9,
  transitTo: 10,
  description: 11,
  billDriveLink: 12,
  approvalRequired: 13,
  approvalStatus: 14,
  approvedBy: 15,
  approvalDate: 16,
  reimbursementStatus: 17,
  reimbursementPaidDate: 18,
} as const;

let sheetsClient: sheets_v4.Sheets | null = null;

function getSheets(): sheets_v4.Sheets {
  if (!sheetsClient) {
    sheetsClient = google.sheets({ version: "v4", auth: getGoogleAuth() });
  }
  return sheetsClient;
}

function nonempty(values: string[] | undefined): string[] {
  if (!values) return [];
  return values.map((v) => String(v).trim()).filter(Boolean);
}

function cell(row: string[], index: number): string {
  return row[index] !== undefined && row[index] !== null
    ? String(row[index]).trim()
    : "";
}

function rowToExpense(row: string[], rowNumber: number): Expense {
  return {
    expenseId: cell(row, COL.expenseId),
    timestamp: cell(row, COL.timestamp),
    submittedBy: cell(row, COL.submittedBy),
    subCategory: cell(row, COL.subCategory),
    paymentSource: cell(row, COL.paymentSource),
    paymentSourceName: cell(row, COL.paymentSourceName),
    amount: parseAmount(cell(row, COL.amount)),
    costAttributionType: cell(row, COL.costAttributionType),
    collegeName: cell(row, COL.collegeName),
    transitFrom: cell(row, COL.transitFrom),
    transitTo: cell(row, COL.transitTo),
    description: cell(row, COL.description),
    billDriveLink: cell(row, COL.billDriveLink),
    approvalRequired: parseBool(cell(row, COL.approvalRequired)),
    approvalStatus: cell(row, COL.approvalStatus),
    approvedBy: cell(row, COL.approvedBy),
    approvalDate: cell(row, COL.approvalDate),
    reimbursementStatus: cell(row, COL.reimbursementStatus),
    reimbursementPaidDate: cell(row, COL.reimbursementPaidDate),
    rowNumber,
  };
}

function matchesFilter(expense: Expense, filter?: ExpenseFilter): boolean {
  if (!filter) return true;

  if (filter.expenseId && expense.expenseId !== filter.expenseId) {
    return false;
  }

  if (filter.approvalStatus) {
    const allowed = Array.isArray(filter.approvalStatus)
      ? filter.approvalStatus
      : [filter.approvalStatus];
    if (!allowed.includes(expense.approvalStatus)) return false;
  }

  if (filter.reimbursementStatus) {
    const allowed = Array.isArray(filter.reimbursementStatus)
      ? filter.reimbursementStatus
      : [filter.reimbursementStatus];
    if (!allowed.includes(expense.reimbursementStatus)) return false;
  }

  return true;
}

/**
 * Read Config tab columns A–E into dropdown lists.
 * Lists are never hardcoded in the app — always pulled live from the sheet.
 */
export async function getConfig(): Promise<Config> {
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${CONFIG_TAB}!A2:E`,
  });

  const rows = res.data.values ?? [];
  const subCategories: string[] = [];
  const colleges: string[] = [];
  const cities: string[] = [];
  const teamMembers: string[] = [];
  const paymentSources: string[] = [];

  for (const row of rows) {
    const r = row as string[];
    if (r[0]) subCategories.push(String(r[0]).trim());
    if (r[1]) colleges.push(String(r[1]).trim());
    if (r[2]) cities.push(String(r[2]).trim());
    if (r[3]) teamMembers.push(String(r[3]).trim());
    if (r[4]) paymentSources.push(String(r[4]).trim());
  }

  return {
    subCategories: nonempty(subCategories),
    colleges: nonempty(colleges),
    cities: nonempty(cities),
    teamMembers: nonempty(teamMembers),
    paymentSources: nonempty(paymentSources),
  };
}

/** Read all expense rows (optionally filtered). */
export async function getExpenses(filter?: ExpenseFilter): Promise<Expense[]> {
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${EXPENSES_TAB}!A2:S`,
  });

  const rows = res.data.values ?? [];
  const expenses: Expense[] = [];

  rows.forEach((row, index) => {
    const expense = rowToExpense(row as string[], index + 2); // +2: header is row 1
    if (!expense.expenseId) return;
    if (matchesFilter(expense, filter)) {
      expenses.push(expense);
    }
  });

  return expenses;
}

async function getLastExpenseId(): Promise<string | null> {
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  // Read only column A to find the last ID. Low concurrency risk for a small team.
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${EXPENSES_TAB}!A2:A`,
  });

  const rows = res.data.values ?? [];
  if (rows.length === 0) return null;

  const last = rows[rows.length - 1]?.[0];
  return last ? String(last).trim() : null;
}

function expenseToRowValues(expense: {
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
}): (string | number | boolean)[] {
  return [
    expense.expenseId,
    expense.timestamp,
    expense.submittedBy,
    expense.subCategory,
    expense.paymentSource,
    expense.paymentSourceName,
    expense.amount,
    expense.costAttributionType,
    expense.collegeName,
    expense.transitFrom,
    expense.transitTo,
    expense.description,
    expense.billDriveLink,
    expense.approvalRequired ? "TRUE" : "FALSE",
    expense.approvalStatus,
    expense.approvedBy,
    expense.approvalDate,
    expense.reimbursementStatus,
    expense.reimbursementPaidDate,
  ];
}

/**
 * Append a new expense. Server computes Expense ID, timestamp, and
 * approval/reimbursement defaults from business rules.
 */
export async function appendExpense(
  input: ExpenseInput
): Promise<Expense> {
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  const computed = buildExpenseFields(input);
  const expenseId = nextExpenseId(await getLastExpenseId());
  const timestamp = new Date().toISOString();

  const row = {
    expenseId,
    timestamp,
    submittedBy: input.submittedBy.trim(),
    subCategory: input.subCategory.trim(),
    paymentSource: input.paymentSource.trim(),
    paymentSourceName: computed.paymentSourceName,
    amount: input.amount,
    costAttributionType: input.costAttributionType.trim(),
    collegeName: computed.collegeName,
    transitFrom: computed.transitFrom,
    transitTo: computed.transitTo,
    description: input.description.trim(),
    billDriveLink: input.billDriveLink?.trim() ?? "",
    approvalRequired: computed.approvalRequired,
    approvalStatus: computed.approvalStatus,
    approvedBy: "",
    approvalDate: "",
    reimbursementStatus: computed.reimbursementStatus,
    reimbursementPaidDate: "",
  };

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${EXPENSES_TAB}!A:S`,
    valueInputOption: "USER_ENTERED",
    insertDataOption: "INSERT_ROWS",
    requestBody: {
      values: [expenseToRowValues(row)],
    },
  });

  // Re-read to get the actual row number for the returned object
  const created = await getExpenses({ expenseId });
  if (created[0]) return created[0];

  // Fallback if immediate re-read fails (shouldn't happen)
  return {
    ...row,
    rowNumber: -1,
  };
}

const UPDATE_FIELD_TO_COL: Record<keyof ExpenseUpdates, number> = {
  approvalStatus: COL.approvalStatus,
  approvedBy: COL.approvedBy,
  approvalDate: COL.approvalDate,
  reimbursementStatus: COL.reimbursementStatus,
  reimbursementPaidDate: COL.reimbursementPaidDate,
  billDriveLink: COL.billDriveLink,
  paymentSourceName: COL.paymentSourceName,
  collegeName: COL.collegeName,
  transitFrom: COL.transitFrom,
  transitTo: COL.transitTo,
  description: COL.description,
};

function colLetter(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

/** Patch specific fields on an expense row by Expense ID. */
export async function updateExpenseRow(
  expenseId: string,
  updates: ExpenseUpdates
): Promise<Expense> {
  const existing = await getExpenses({ expenseId });
  if (existing.length === 0) {
    throw new Error(`Expense not found: ${expenseId}`);
  }

  const expense = existing[0];
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  const data: { range: string; values: string[][] }[] = [];

  for (const [key, value] of Object.entries(updates) as [
    keyof ExpenseUpdates,
    string | undefined,
  ][]) {
    if (value === undefined) continue;
    const colIndex = UPDATE_FIELD_TO_COL[key];
    if (colIndex === undefined) continue;
    data.push({
      range: `${EXPENSES_TAB}!${colLetter(colIndex)}${expense.rowNumber}`,
      values: [[value]],
    });
  }

  if (data.length === 0) {
    return expense;
  }

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data,
    },
  });

  const refreshed = await getExpenses({ expenseId });
  return refreshed[0] ?? expense;
}

/** Ensure Expenses header row exists (idempotent helper for setup scripts). */
export async function ensureExpenseHeaders(): Promise<void> {
  const sheets = getSheets();
  const spreadsheetId = getSheetId();

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${EXPENSES_TAB}!A1:S1`,
  });

  const existing = res.data.values?.[0] ?? [];
  if (existing.length >= EXPENSE_HEADERS.length) return;

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${EXPENSES_TAB}!A1:S1`,
    valueInputOption: "RAW",
    requestBody: {
      values: [[...EXPENSE_HEADERS]],
    },
  });
}
