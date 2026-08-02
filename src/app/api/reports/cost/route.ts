import { NextResponse } from "next/server";
import { isGoogleConfigured } from "@/lib/google-auth";
import { buildCostPivot } from "@/lib/report";
import { getConfig, getExpenses } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        { error: "Google credentials are not configured." },
        { status: 503 }
      );
    }

    const [config, expenses] = await Promise.all([getConfig(), getExpenses()]);
    const pivot = buildCostPivot(
      expenses,
      config.colleges,
      config.subCategories
    );

    return NextResponse.json({ pivot, expenseCount: expenses.length });
  } catch (error) {
    console.error("GET /api/reports/cost", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to build report",
      },
      { status: 500 }
    );
  }
}
