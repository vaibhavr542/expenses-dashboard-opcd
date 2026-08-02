import { NextRequest, NextResponse } from "next/server";
import { matchReviewerByPin } from "@/lib/reviewers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Verify a reviewer PIN against env-configured reviewers.
 * Returns only the matched name — never leaks valid PINs or names on failure.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const pin = String(body.pin ?? "").trim();

    if (!pin) {
      return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
    }

    const reviewer = matchReviewerByPin(pin);
    if (!reviewer) {
      return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
    }

    return NextResponse.json({ reviewerName: reviewer.name });
  } catch (error) {
    console.error("POST /api/reviewer/verify", error);
    return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
  }
}
