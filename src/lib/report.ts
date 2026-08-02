import type { Expense } from "./types";

export interface PivotReport {
  /** Row labels: each college + Transit + General */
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
}

/**
 * Pivot: rows = Colleges + Transit + General, columns = Sub Categories,
 * cell = SUM(Amount).
 */
export function buildCostPivot(
  expenses: Expense[],
  colleges: string[],
  subCategories: string[]
): PivotReport {
  const rowLabels = [...colleges, "Transit", "General"];
  const columnLabels =
    subCategories.length > 0
      ? [...subCategories]
      : Array.from(
          new Set(expenses.map((e) => e.subCategory).filter(Boolean))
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

  for (const expense of expenses) {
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
        rowLabels.push(rowKey);
      }
    } else if (expense.costAttributionType === "Transit") {
      rowKey = "Transit";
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

  return {
    rowLabels,
    columnLabels,
    amounts,
    rowTotals,
    columnTotals,
    grandTotal,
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
