import { NextRequest, NextResponse } from "next/server";
import { applyApprove } from "@/lib/business-logic";
import { isGoogleConfigured } from "@/lib/google-auth";
import { isDesignatedReviewer } from "@/lib/reviewers";
import { getExpenses, updateExpenseRow } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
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
    const body = await request.json();
    const reviewerName = String(body.reviewerName ?? "").trim();

    if (!reviewerName) {
      return NextResponse.json(
        { error: "reviewerName is required." },
        { status: 400 }
      );
    }

    if (!isDesignatedReviewer(reviewerName)) {
      return NextResponse.json(
        { error: "Not authorized as a reviewer." },
        { status: 403 }
      );
    }

    const [expense] = await getExpenses({ expenseId });
    if (!expense) {
      return NextResponse.json({ error: "Expense not found." }, { status: 404 });
    }

    if (expense.approvalStatus !== "Pending") {
      return NextResponse.json(
        {
          error: `Expense is not pending approval (status: ${expense.approvalStatus}).`,
        },
        { status: 400 }
      );
    }

    const updates = applyApprove(expense, reviewerName);
    const updated = await updateExpenseRow(expenseId, updates);
    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("POST approve", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to approve expense",
      },
      { status: 500 }
    );
  }
}
