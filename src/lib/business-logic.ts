import type { Expense, ExpenseInput, ExpenseUpdates } from "./types";

/** Spec: Approval Required when Amount is strictly greater than 5000. */
export const APPROVAL_THRESHOLD = 5000;

export function todayDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function computeApprovalRequired(amount: number): boolean {
  return amount > APPROVAL_THRESHOLD;
}

export function computeApprovalStatus(approvalRequired: boolean): string {
  return approvalRequired ? "Pending" : "Not Required";
}

export function computeReimbursementStatus(paymentSource: string): string {
  return paymentSource === "Company Finance" ? "N/A" : "Owed";
}

export function buildExpenseFields(input: ExpenseInput): {
  approvalRequired: boolean;
  approvalStatus: string;
  reimbursementStatus: string;
  paymentSourceName: string;
  collegeName: string;
  transitFrom: string;
  transitTo: string;
} {
  const approvalRequired = computeApprovalRequired(input.amount);
  const paymentSourceName =
    input.paymentSource === "Company Finance"
      ? ""
      : (input.paymentSourceName ?? "").trim();

  let collegeName = "";
  let transitFrom = "";
  let transitTo = "";

  if (input.costAttributionType === "College") {
    collegeName = input.collegeName?.trim() ?? "";
  } else if (input.costAttributionType === "Transit") {
    transitFrom = input.transitFrom?.trim() ?? "";
    transitTo = input.transitTo?.trim() ?? "";
  }
  // Grand Finale / General: no college or transit fields

  return {
    approvalRequired,
    approvalStatus: computeApprovalStatus(approvalRequired),
    reimbursementStatus: computeReimbursementStatus(input.paymentSource),
    paymentSourceName,
    collegeName,
    transitFrom,
    transitTo,
  };
}

export function applyApprove(
  expense: Pick<Expense, "reimbursementStatus">,
  reviewerName: string,
  date: Date = new Date()
): ExpenseUpdates {
  const updates: ExpenseUpdates = {
    approvalStatus: "Approved",
    approvedBy: reviewerName.trim(),
    approvalDate: todayDateString(date),
  };

  if (expense.reimbursementStatus === "Owed") {
    updates.reimbursementStatus = "Approved for Payment";
  }

  return updates;
}

/**
 * On reject: force Reimbursement Status to N/A so a rejected expense
 * cannot remain Owed / Approved for Payment.
 */
export function applyReject(
  _expense: Pick<Expense, "reimbursementStatus">,
  reviewerName: string,
  date: Date = new Date()
): ExpenseUpdates {
  return {
    approvalStatus: "Rejected",
    approvedBy: reviewerName.trim(),
    approvalDate: todayDateString(date),
    reimbursementStatus: "N/A",
  };
}

export function applyMarkPaid(date: Date = new Date()): ExpenseUpdates {
  return {
    reimbursementStatus: "Paid",
    reimbursementPaidDate: todayDateString(date),
  };
}

/** Parse EXP-0001 → next EXP-0002. Falls back to EXP-0001 if none. */
export function nextExpenseId(lastExpenseId: string | null | undefined): string {
  if (!lastExpenseId) {
    return "EXP-0001";
  }

  const match = /^EXP-(\d+)$/i.exec(lastExpenseId.trim());
  if (!match) {
    return "EXP-0001";
  }

  const next = Number.parseInt(match[1], 10) + 1;
  return `EXP-${String(next).padStart(4, "0")}`;
}
