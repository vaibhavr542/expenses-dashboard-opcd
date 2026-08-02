import { NextRequest, NextResponse } from "next/server";
import { applyMarkPaid } from "@/lib/business-logic";
import { isGoogleConfigured } from "@/lib/google-auth";
import { getExpenses, updateExpenseRow } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        { error: "Google credentials are not configured." },
        { status: 503 }
      );
    }

    const { id } = await context.params;
    const expenseId = decodeURIComponent(id);

    const [expense] = await getExpenses({ expenseId });
    if (!expense) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    const payable = ["Owed", "Approved for Payment"];
    if (!payable.includes(expense.reimbursementStatus)) {
      return NextResponse.json(
        {
          error: `Expense cannot be marked paid (status: ${expense.reimbursementStatus}).`,
        },
        { status: 400 }
      );
    }

    const updates = applyMarkPaid();
    const updated = await updateExpenseRow(expenseId, updates);
    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("POST mark-paid", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to mark expense as paid",
      },
      { status: 500 }
    );
  }
}
