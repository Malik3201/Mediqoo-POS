import { NextRequest, NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/ai/admin-auth";
import { getVercelUsage } from "@/lib/infrastructure/vercel-usage";

// Read-only. No data mutation. Max 60s for metric collection.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Guard: Super Admin only
  const auth = await requireSuperAdmin(req);
  if ("error" in auth) return auth.error;

  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("refresh") === "true";

  try {
    const data = await getVercelUsage(forceRefresh);
    return NextResponse.json(data, {
      status: 200,
      headers: {
        // Never cache on CDN or browser — this is sensitive infrastructure data
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
      },
    });
  } catch (err: any) {
    console.error("[vercel-usage] collection error:", err?.message ?? err);
    return NextResponse.json(
      { error: "Failed to collect Vercel usage data", detail: err?.message ?? String(err) },
      { status: 500 }
    );
  }
}
