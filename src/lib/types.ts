export type PaymentSource =
  | "PM-CC"
  | "CEO-CC"
  | "Company Finance"
  | "Individual";

export type CostAttributionType = "College" | "Transit" | "General";

export type ApprovalStatus =
  | "Not Required"
  | "Pending"
  | "Approved"
  | "Rejected";

export type ReimbursementStatus =
  | "N/A"
  | "Owed"
  | "Approved for Payment"
  | "Paid";

export interface Config {
  subCategories: string[];
  colleges: string[];
  cities: string[];
  teamMembers: string[];
  paymentSources: string[];
}

export interface Expense {
  expenseId: string;
  timestamp: string;
  submittedBy: string;
  subCategory: string;
  paymentSource: string;
  paymentSourceName: string;
  amount: number;
  costAttributionType: string;
  collegeName: string;
  city: string;
  description: string;
  billDriveLink: string;
  approvalRequired: boolean;
  approvalStatus: string;
  approvedBy: string;
  approvalDate: string;
  reimbursementStatus: string;
  reimbursementPaidDate: string;
  /** 1-based sheet row number (including header). Used for updates. */
  rowNumber: number;
}

export interface ExpenseInput {
  submittedBy: string;
  subCategory: string;
  paymentSource: string;
  paymentSourceName?: string;
  amount: number;
  costAttributionType: string;
  collegeName?: string;
  city?: string;
  description: string;
  billDriveLink?: string;
}

export interface ExpenseFilter {
  approvalStatus?: string | string[];
  reimbursementStatus?: string | string[];
  expenseId?: string;
}

export interface ExpenseUpdates {
  approvalStatus?: string;
  approvedBy?: string;
  approvalDate?: string;
  reimbursementStatus?: string;
  reimbursementPaidDate?: string;
  billDriveLink?: string;
  paymentSourceName?: string;
  collegeName?: string;
  city?: string;
  description?: string;
}

/** Column letters A–R map 1:1 with these fields. */
export const EXPENSE_HEADERS = [
  "Expense ID",
  "Timestamp",
  "Submitted By",
  "Sub Category",
  "Payment Source",
  "Payment Source Name",
  "Amount",
  "Cost Attribution Type",
  "College Name",
  "City",
  "Description",
  "Bill Drive Link",
  "Approval Required",
  "Approval Status",
  "Approved By",
  "Approval Date",
  "Reimbursement Status",
  "Reimbursement Paid Date",
] as const;

export const COST_ATTRIBUTION_TYPES: CostAttributionType[] = [
  "College",
  "Transit",
  "General",
];
