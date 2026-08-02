import { NextResponse } from "next/server";
import { getConfig } from "@/lib/sheets";
import { isGoogleConfigured } from "@/lib/google-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!isGoogleConfigured()) {
      return NextResponse.json(
        {
          error:
            "Google credentials are not configured. Set GOOGLE_* env vars in .env.local.",
        },
        { status: 503 }
      );
    }

    const config = await getConfig();
    return NextResponse.json(config);
  } catch (error) {
    console.error("GET /api/config", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to load config",
      },
      { status: 500 }
    );
  }
}
