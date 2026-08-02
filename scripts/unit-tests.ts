import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyApprove,
  applyMarkPaid,
  applyReject,
  APPROVAL_THRESHOLD,
  buildExpenseFields,
  computeApprovalRequired,
  computeApprovalStatus,
  computeReimbursementStatus,
  nextExpenseId,
} from "../src/lib/business-logic";
import { buildCostPivot, groupByPayee } from "../src/lib/report";
import type { Expense } from "../src/lib/types";

describe("approval threshold", () => {
  it("does NOT require approval at exactly 5000", () => {
    assert.equal(computeApprovalRequired(5000), false);
    assert.equal(computeApprovalStatus(false), "Not Required");
  });

  it("requires approval strictly above 5000", () => {
    assert.equal(computeApprovalRequired(5000.01), true);
    assert.equal(computeApprovalRequired(APPROVAL_THRESHOLD + 1), true);
    assert.equal(computeApprovalStatus(true), "Pending");
  });
});

describe("reimbursement defaults", () => {
  it("sets N/A for Company Finance", () => {
    assert.equal(computeReimbursementStatus("Company Finance"), "N/A");
  });

  it("sets Owed for personal/PM sources", () => {
    assert.equal(computeReimbursementStatus("PM-CC"), "Owed");
    assert.equal(computeReimbursementStatus("Individual"), "Owed");
  });
});

describe("buildExpenseFields", () => {
  it("clears college and transit for General", () => {
    const fields = buildExpenseFields({
      submittedBy: "A",
      subCategory: "Travel",
      paymentSource: "Company Finance",
      amount: 100,
      costAttributionType: "General",
      collegeName: "Should Clear",
      transitFrom: "Delhi",
      transitTo: "Jaipur",
      description: "x",
    });
    assert.equal(fields.collegeName, "");
    assert.equal(fields.transitFrom, "");
    assert.equal(fields.transitTo, "");
    assert.equal(fields.approvalRequired, false);
    assert.equal(fields.reimbursementStatus, "N/A");
  });

  it("clears college and transit for Grand Finale", () => {
    const fields = buildExpenseFields({
      submittedBy: "A",
      subCategory: "Travel",
      paymentSource: "Company Finance",
      amount: 100,
      costAttributionType: "Grand Finale",
      collegeName: "Should Clear",
      transitFrom: "Delhi",
      transitTo: "Jaipur",
      description: "x",
    });
    assert.equal(fields.collegeName, "");
    assert.equal(fields.transitFrom, "");
    assert.equal(fields.transitTo, "");
  });

  it("keeps college only for College attribution", () => {
    const fields = buildExpenseFields({
      submittedBy: "A",
      subCategory: "Travel",
      paymentSource: "PM-CC",
      paymentSourceName: "Priya",
      amount: 6000,
      costAttributionType: "College",
      collegeName: "IIT Delhi",
      transitFrom: "Delhi",
      description: "x",
    });
    assert.equal(fields.collegeName, "IIT Delhi");
    assert.equal(fields.transitFrom, "");
    assert.equal(fields.approvalRequired, true);
    assert.equal(fields.approvalStatus, "Pending");
    assert.equal(fields.reimbursementStatus, "Owed");
  });

  it("keeps transit route for Transit attribution", () => {
    const fields = buildExpenseFields({
      submittedBy: "A",
      subCategory: "Travel",
      paymentSource: "Company Finance",
      amount: 2000,
      costAttributionType: "Transit",
      collegeName: "IIT Delhi",
      transitFrom: "Delhi",
      transitTo: "Jaipur",
      description: "x",
    });
    assert.equal(fields.collegeName, "");
    assert.equal(fields.transitFrom, "Delhi");
    assert.equal(fields.transitTo, "Jaipur");
  });
});

describe("approve / reject / mark paid", () => {
  it("promotes Owed → Approved for Payment on approve", () => {
    const updates = applyApprove(
      { reimbursementStatus: "Owed" },
      "Reviewer",
      new Date("2026-08-02T12:00:00Z")
    );
    assert.equal(updates.approvalStatus, "Approved");
    assert.equal(updates.approvedBy, "Reviewer");
    assert.equal(updates.approvalDate, "2026-08-02");
    assert.equal(updates.reimbursementStatus, "Approved for Payment");
  });

  it("does not change N/A reimbursement on approve", () => {
    const updates = applyApprove(
      { reimbursementStatus: "N/A" },
      "Reviewer",
      new Date("2026-08-02T12:00:00Z")
    );
    assert.equal(updates.reimbursementStatus, undefined);
  });

  it("forces Reimbursement Status to N/A on reject even if Approved for Payment", () => {
    const updates = applyReject(
      { reimbursementStatus: "Approved for Payment" },
      "Reviewer",
      new Date("2026-08-02T12:00:00Z")
    );
    assert.equal(updates.approvalStatus, "Rejected");
    assert.equal(updates.reimbursementStatus, "N/A");
  });

  it("marks paid with today's date", () => {
    const updates = applyMarkPaid(new Date("2026-08-02T12:00:00Z"));
    assert.equal(updates.reimbursementStatus, "Paid");
    assert.equal(updates.reimbursementPaidDate, "2026-08-02");
  });
});

describe("nextExpenseId", () => {
  it("starts at EXP-0001", () => {
    assert.equal(nextExpenseId(null), "EXP-0001");
    assert.equal(nextExpenseId(undefined), "EXP-0001");
  });

  it("increments padded IDs", () => {
    assert.equal(nextExpenseId("EXP-0001"), "EXP-0002");
    assert.equal(nextExpenseId("EXP-0099"), "EXP-0100");
  });
});

function stubExpense(partial: Partial<Expense>): Expense {
  return {
    expenseId: "EXP-0001",
    timestamp: "2026-01-01T00:00:00.000Z",
    submittedBy: "A",
    subCategory: "Food",
    paymentSource: "PM-CC",
    paymentSourceName: "Priya",
    amount: 100,
    costAttributionType: "College",
    collegeName: "College A",
    transitFrom: "",
    transitTo: "",
    description: "x",
    billDriveLink: "",
    approvalRequired: false,
    approvalStatus: "Not Required",
    approvedBy: "",
    approvalDate: "",
    reimbursementStatus: "Owed",
    reimbursementPaidDate: "",
    rowNumber: 2,
    ...partial,
  };
}

describe("report helpers", () => {
  it("pivots amounts by college, transit, grand finale, and general", () => {
    const pivot = buildCostPivot(
      [
        stubExpense({ amount: 100, collegeName: "College A", subCategory: "Food" }),
        stubExpense({
          amount: 50,
          costAttributionType: "Transit",
          collegeName: "",
          transitFrom: "Delhi",
          transitTo: "Jaipur",
          subCategory: "Travel",
        }),
        stubExpense({
          amount: 75,
          costAttributionType: "Grand Finale",
          collegeName: "",
          subCategory: "Food",
        }),
        stubExpense({
          amount: 25,
          costAttributionType: "General",
          collegeName: "",
          subCategory: "Food",
        }),
      ],
      ["College A", "College B"],
      ["Food", "Travel"]
    );

    assert.equal(pivot.amounts["College A"]["Food"], 100);
    assert.equal(pivot.amounts["Transit"]["Travel"], 50);
    assert.equal(pivot.amounts["Grand Finale"]["Food"], 75);
    assert.equal(pivot.amounts["General"]["Food"], 25);
    assert.equal(pivot.grandTotal, 250);
    assert.deepEqual(pivot.transitRoutes, [
      { route: "Delhi → Jaipur", total: 50 },
    ]);
    assert.ok(pivot.rowLabels.includes("Grand Finale"));
    assert.equal(
      pivot.byBucket.find((b) => b.name === "Grand Finale")?.value,
      75
    );
  });

  it("filters by attribution type and college", () => {
    const pivot = buildCostPivot(
      [
        stubExpense({ amount: 100, collegeName: "College A", subCategory: "Food" }),
        stubExpense({
          amount: 40,
          collegeName: "College B",
          subCategory: "Food",
        }),
        stubExpense({
          amount: 50,
          costAttributionType: "Transit",
          collegeName: "",
          transitFrom: "Delhi",
          transitTo: "Jaipur",
          subCategory: "Travel",
        }),
      ],
      ["College A", "College B"],
      ["Food", "Travel"],
      {
        colleges: ["College A"],
        attributionTypes: ["College", "Transit"],
      }
    );

    assert.equal(pivot.amounts["College A"]["Food"], 100);
    assert.equal(pivot.amounts["College B"]["Food"], 0);
    assert.equal(pivot.amounts["Transit"]["Travel"], 50);
    assert.equal(pivot.grandTotal, 150);
  });

  it("groups reimbursements by payee", () => {
    const groups = groupByPayee([
      stubExpense({ paymentSourceName: "Priya", amount: 100 }),
      stubExpense({ expenseId: "EXP-0002", paymentSourceName: "Priya", amount: 50 }),
      stubExpense({ expenseId: "EXP-0003", paymentSourceName: "Arjun", amount: 20 }),
    ]);
    assert.equal(groups.length, 2);
    const priya = groups.find((g) => g.payee === "Priya");
    assert.equal(priya?.total, 150);
  });
});
