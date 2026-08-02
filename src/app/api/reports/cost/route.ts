import { NextResponse } from "next/server";
import { isGoogleConfigured } from "@/lib/google-auth";
import { getConfig, getExpenses } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Returns raw expenses + config lists so the client can pivot/filter live.
 */
export async function GET() {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        { error: "Google credentials are not configured." },
        { status: 503 }
      );
    }

    const [config, expenses] = await Promise.all([getConfig(), getExpenses()]);

    return NextResponse.json({
      expenses,
      colleges: config.colleges,
      subCategories: config.subCategories,
      expenseCount: expenses.length,
    });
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
