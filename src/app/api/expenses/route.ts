import { NextRequest, NextResponse } from "next/server";
import { uploadBillFile } from "@/lib/drive";
import { isGoogleConfigured } from "@/lib/google-auth";
import { appendExpense, getExpenses } from "@/lib/sheets";
import { COST_ATTRIBUTION_TYPES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        { error: "Google credentials are not configured." },
        { status: 503 }
      );
    }

    const { searchParams } = request.nextUrl;
    const approvalStatus = searchParams.getAll("approvalStatus");
    const reimbursementStatus = searchParams.getAll("reimbursementStatus");
    const expenseId = searchParams.get("expenseId") ?? undefined;

    const expenses = await getExpenses({
      expenseId,
      approvalStatus:
        approvalStatus.length === 0
          ? undefined
          : approvalStatus.length === 1
            ? approvalStatus[0]
            : approvalStatus,
      reimbursementStatus:
        reimbursementStatus.length === 0
          ? undefined
          : reimbursementStatus.length === 1
            ? reimbursementStatus[0]
            : reimbursementStatus,
    });

    return NextResponse.json({ expenses });
  } catch (error) {
    console.error("GET /api/expenses", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to load expenses",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        { error: "Google credentials are not configured." },
        { status: 503 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let body: {
      submittedBy: string;
      subCategory: string;
      paymentSource: string;
      paymentSourceName?: string;
      amount: number;
      costAttributionType: string;
      collegeName?: string;
      transitFrom?: string;
      transitTo?: string;
      description: string;
      billDriveLink?: string;
    };
    let billFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      billFile = form.get("bill") as File | null;
      body = {
        submittedBy: String(form.get("submittedBy") ?? ""),
        subCategory: String(form.get("subCategory") ?? ""),
        paymentSource: String(form.get("paymentSource") ?? ""),
        paymentSourceName: String(form.get("paymentSourceName") ?? ""),
        amount: Number(form.get("amount")),
        costAttributionType: String(form.get("costAttributionType") ?? ""),
        collegeName: String(form.get("collegeName") ?? ""),
        transitFrom: String(form.get("transitFrom") ?? ""),
        transitTo: String(form.get("transitTo") ?? ""),
        description: String(form.get("description") ?? ""),
      };
    } else {
      body = await request.json();
    }

    if (
      !body.submittedBy ||
      !body.subCategory ||
      !body.paymentSource ||
      !body.costAttributionType ||
      !body.description ||
      !Number.isFinite(body.amount) ||
      body.amount <= 0
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required fields." },
        { status: 400 }
      );
    }

    if (
      !COST_ATTRIBUTION_TYPES.includes(
        body.costAttributionType as (typeof COST_ATTRIBUTION_TYPES)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Invalid Cost Attribution Type." },
        { status: 400 }
      );
    }

    if (
      body.costAttributionType === "College" &&
      !body.collegeName?.trim()
    ) {
      return NextResponse.json(
        { error: "College Name is required when Cost Attribution Type is College." },
        { status: 400 }
      );
    }

    if (body.costAttributionType === "Transit") {
      const from = body.transitFrom?.trim() ?? "";
      const to = body.transitTo?.trim() ?? "";
      if (!from || !to) {
        return NextResponse.json(
          {
            error:
              "Transit From and Transit To are required when Cost Attribution Type is Transit.",
          },
          { status: 400 }
        );
      }
      if (from === to) {
        return NextResponse.json(
          { error: "Transit From and Transit To must be different." },
          { status: 400 }
        );
      }
    }

    if (
      body.paymentSource !== "Company Finance" &&
      !body.paymentSourceName?.trim()
    ) {
      return NextResponse.json(
        {
          error:
            "Payment Source Name is required unless Payment Source is Company Finance.",
        },
        { status: 400 }
      );
    }

    let billDriveLink = body.billDriveLink ?? "";

    if (billFile && billFile.size > 0) {
      const buffer = Buffer.from(await billFile.arrayBuffer());
      const uploaded = await uploadBillFile(buffer, {
        fileName: billFile.name || `bill-${Date.now()}`,
        mimeType: billFile.type || "application/octet-stream",
      });
      billDriveLink = uploaded.webViewLink;
    }

    const expense = await appendExpense({
      ...body,
      billDriveLink,
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (error) {
    console.error("POST /api/expenses", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to create expense",
      },
      { status: 500 }
    );
  }
}
