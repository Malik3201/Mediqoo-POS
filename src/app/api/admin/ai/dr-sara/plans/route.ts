import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import DrSaraPlan from "@/models/DrSaraPlan";
import { ensureDefaultDrSaraPlans, COST_PER_VOICE_MINUTE_USD, COST_PER_VISION_SCAN_USD, USD_TO_PKR } from "@/lib/ai/dr-sara-quota";
import { jsonError, requireSuperAdmin } from "@/lib/ai/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await ensureDefaultDrSaraPlans();
    const plans = await DrSaraPlan.find({}).sort({ sort_order: 1, monthly_price_pkr: 1 }).lean();
    return NextResponse.json({
      ok: true,
      data: plans,
      cost_assumptions: {
        cost_per_voice_minute_usd: COST_PER_VOICE_MINUTE_USD,
        cost_per_vision_scan_usd: COST_PER_VISION_SCAN_USD,
        usd_to_pkr: USD_TO_PKR,
      },
    });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to load Dr. Sara plans.", 500);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }
  const code = String(body?.code || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  const name = String(body?.name || "").trim();
  if (!code || !name) return jsonError("Plan code and name are required.", 400);

  try {
    await connectToDatabase();
    const doc = await DrSaraPlan.findOneAndUpdate(
      { code },
      {
        $set: {
          name,
          description: String(body?.description || "").trim(),
          monthly_price_pkr: Math.max(0, Number(body?.monthly_price_pkr) || 0),
          is_free_trial: Boolean(body?.is_free_trial),
          daily_voice_seconds: Math.max(0, Number(body?.daily_voice_seconds) || 0),
          daily_vision_scans: Math.max(0, Number(body?.daily_vision_scans) || 0),
          daily_requests: Math.max(0, Number(body?.daily_requests) || 0),
          day1_voice_seconds: Math.max(0, Number(body?.day1_voice_seconds ?? body?.daily_voice_seconds) || 0),
          day1_vision_scans: Math.max(0, Number(body?.day1_vision_scans ?? body?.daily_vision_scans) || 0),
          day1_requests: Math.max(0, Number(body?.day1_requests ?? body?.daily_requests) || 0),
          day2_voice_seconds: Math.max(0, Number(body?.day2_voice_seconds ?? body?.daily_voice_seconds) || 0),
          day2_vision_scans: Math.max(0, Number(body?.day2_vision_scans ?? body?.daily_vision_scans) || 0),
          day2_requests: Math.max(0, Number(body?.day2_requests ?? body?.daily_requests) || 0),
          day3_voice_seconds: Math.max(0, Number(body?.day3_voice_seconds ?? body?.daily_voice_seconds) || 0),
          day3_vision_scans: Math.max(0, Number(body?.day3_vision_scans ?? body?.daily_vision_scans) || 0),
          day3_requests: Math.max(0, Number(body?.day3_requests ?? body?.daily_requests) || 0),
          enabled: body?.enabled !== false,
          sort_order: Number(body?.sort_order) || 10,
        },
      },
      { upsert: true, new: true }
    );
    return NextResponse.json({ ok: true, data: doc });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to save Dr. Sara plan.", 500);
  }
}

export async function DELETE(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  const code = req.nextUrl.searchParams.get("code") || "";
  if (!code || code === "free_trial") return jsonError("Cannot delete default free_trial plan.", 400);
  try {
    await connectToDatabase();
    await DrSaraPlan.deleteOne({ code });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to delete plan.", 500);
  }
}
