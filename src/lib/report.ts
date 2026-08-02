import type { Expense } from "./types";
import { formatTransitRoute } from "./types";

export interface PivotReport {
  /** Row labels: each college + Transit + Grand Finale + General */
  rowLabels: string[];
  /** Column labels: sub-categories present in data (or from config) */
  columnLabels: string[];
  /** amounts[rowLabel][columnLabel] = sum */
  amounts: Record<string, Record<string, number>>;
  /** Row totals */
  rowTotals: Record<string, number>;
  /** Column totals */
  columnTotals: Record<string, number>;
  grandTotal: number;
  /** Transit spend per route (e.g. "Delhi → Jaipur") */
  transitRoutes: { route: string; total: number }[];
  /** Chart-ready: spend by attribution bucket (colleges + Transit + GF + General) */
  byBucket: { name: string; value: number }[];
  /** Chart-ready: spend by sub-category across filtered set */
  bySubCategory: { name: string; value: number }[];
  /** Chart-ready: Grand Finale spend by sub-category */
  grandFinaleBySubCategory: { name: string; value: number }[];
}

export interface CostReportFilters {
  /** College names to include (only affects College-attributed rows). Empty = all. */
  colleges?: string[];
  /** Attribution types to include. Empty = all. */
  attributionTypes?: string[];
  /** Inclusive date range on expense timestamp (ISO date YYYY-MM-DD). */
  dateFrom?: string;
  dateTo?: string;
}

function expenseDateKey(timestamp: string): string {
  if (!timestamp) return "";
  // Prefer ISO prefix; fall back to Date parsing
  if (/^\d{4}-\d{2}-\d{2}/.test(timestamp)) {
    return timestamp.slice(0, 10);
  }
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function filterExpensesForReport(
  expenses: Expense[],
  filters?: CostReportFilters
): Expense[] {
  if (!filters) return expenses;

  // Undefined = no filter (include all). Empty array = include none of that dimension.
  const collegeSet =
    filters.colleges !== undefined ? new Set(filters.colleges) : null;
  const typeSet =
    filters.attributionTypes !== undefined
      ? new Set(filters.attributionTypes)
      : null;

  return expenses.filter((expense) => {
    if (typeSet && !typeSet.has(expense.costAttributionType)) {
      return false;
    }

    if (
      collegeSet &&
      expense.costAttributionType === "College" &&
      !collegeSet.has(expense.collegeName)
    ) {
      return false;
    }

    const dateKey = expenseDateKey(expense.timestamp);
    if (filters.dateFrom && dateKey && dateKey < filters.dateFrom) {
      return false;
    }
    if (filters.dateTo && dateKey && dateKey > filters.dateTo) {
      return false;
    }

    return true;
  });
}

/**
 * Pivot: rows = Colleges + Transit + Grand Finale + General,
 * columns = Sub Categories, cell = SUM(Amount).
 * Also produces chart series and transit route breakdown.
 */
export function buildCostPivot(
  expenses: Expense[],
  colleges: string[],
  subCategories: string[],
  filters?: CostReportFilters
): PivotReport {
  const filtered = filterExpensesForReport(expenses, filters);

  const rowLabels = [...colleges, "Transit", "Grand Finale", "General"];
  const columnLabels =
    subCategories.length > 0
      ? [...subCategories]
      : Array.from(
          new Set(filtered.map((e) => e.subCategory).filter(Boolean))
        ).sort();

  const amounts: Record<string, Record<string, number>> = {};
  const rowTotals: Record<string, number> = {};
  const columnTotals: Record<string, number> = {};

  for (const row of rowLabels) {
    amounts[row] = {};
    rowTotals[row] = 0;
    for (const col of columnLabels) {
      amounts[row][col] = 0;
    }
  }
  for (const col of columnLabels) {
    columnTotals[col] = 0;
  }

  let grandTotal = 0;
  const routeTotals = new Map<string, number>();

  for (const expense of filtered) {
    let rowKey: string | null = null;

    if (expense.costAttributionType === "College") {
      rowKey = expense.collegeName || null;
      if (rowKey && !amounts[rowKey]) {
        // College present in data but not in Config — still include it
        amounts[rowKey] = {};
        rowTotals[rowKey] = 0;
        for (const col of columnLabels) {
          amounts[rowKey][col] = 0;
        }
        // Insert before fixed buckets
        const transitIdx = rowLabels.indexOf("Transit");
        rowLabels.splice(transitIdx >= 0 ? transitIdx : rowLabels.length, 0, rowKey);
      }
    } else if (expense.costAttributionType === "Transit") {
      rowKey = "Transit";
      const route = formatTransitRoute(expense.transitFrom, expense.transitTo);
      routeTotals.set(route, (routeTotals.get(route) ?? 0) + expense.amount);
    } else if (expense.costAttributionType === "Grand Finale") {
      rowKey = "Grand Finale";
    } else if (expense.costAttributionType === "General") {
      rowKey = "General";
    }

    if (!rowKey || !amounts[rowKey]) continue;

    let colKey = expense.subCategory;
    if (!colKey) continue;

    if (!columnLabels.includes(colKey)) {
      columnLabels.push(colKey);
      columnTotals[colKey] = 0;
      for (const r of Object.keys(amounts)) {
        amounts[r][colKey] = 0;
      }
    }

    amounts[rowKey][colKey] = (amounts[rowKey][colKey] ?? 0) + expense.amount;
    rowTotals[rowKey] = (rowTotals[rowKey] ?? 0) + expense.amount;
    columnTotals[colKey] = (columnTotals[colKey] ?? 0) + expense.amount;
    grandTotal += expense.amount;
  }

  const byBucket = rowLabels
    .map((name) => ({ name, value: rowTotals[name] ?? 0 }))
    .filter((d) => d.value > 0);

  const bySubCategory = columnLabels
    .map((name) => ({ name, value: columnTotals[name] ?? 0 }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const grandFinaleBySubCategory = columnLabels
    .map((name) => ({
      name,
      value: amounts["Grand Finale"]?.[name] ?? 0,
    }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const transitRoutes = Array.from(routeTotals.entries())
    .map(([route, total]) => ({ route, total }))
    .sort((a, b) => b.total - a.total);

  return {
    rowLabels,
    columnLabels,
    amounts,
    rowTotals,
    columnTotals,
    grandTotal,
    transitRoutes,
    byBucket,
    bySubCategory,
    grandFinaleBySubCategory,
  };
}

/** Group expenses by Payment Source Name for reimbursement tracker. */
export function groupByPayee(expenses: Expense[]): {
  payee: string;
  expenses: Expense[];
  total: number;
}[] {
  const map = new Map<string, Expense[]>();

  for (const expense of expenses) {
    const payee = expense.paymentSourceName.trim() || "(Unnamed)";
    const list = map.get(payee) ?? [];
    list.push(expense);
    map.set(payee, list);
  }

  return Array.from(map.entries())
    .map(([payee, list]) => ({
      payee,
      expenses: list,
      total: list.reduce((sum, e) => sum + e.amount, 0),
    }))
    .sort((a, b) => a.payee.localeCompare(b.payee));
}
