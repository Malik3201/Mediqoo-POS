import { NextRequest, NextResponse } from "next/server";
import { verifyDeviceIdentity } from "@/lib/ai/license";
import { getDrSaraQuotaStatus } from "@/lib/ai/dr-sara-quota";
import { clientIp, rateLimit } from "@/lib/ai/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(`dr-sara-status:${clientIp(req)}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "too_many_requests" },
      { status: 429, headers: CORS }
    );
  }
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400, headers: CORS });
  }

  const verified = await verifyDeviceIdentity(body?.license_key, body?.machine_id);
  if (!verified.ok) {
    return NextResponse.json(
      { ok: true, show_button: false, enabled: false, reason: verified.error },
      { status: 200, headers: CORS }
    );
  }

  try {
    const status = await getDrSaraQuotaStatus(
      String(verified.identity.license.id),
      String(verified.identity.license.client_id),
      "status"
    );
    return NextResponse.json(
      {
        ok: true,
        show_button: status.showButton,
        enabled: status.enabled,
        plan_code: status.planCode,
        plan_name: status.planName,
        is_free_trial: status.isFreeTrial,
        tier_day: status.tierDay,
        day_key: status.dayKey,
        billing_cycle_end: status.billingCycleEnd,
        plan_expired: status.planExpired,
        daily_limits: status.dailyLimits,
        bonus: status.bonus,
        used_today: status.usedToday,
        remaining: status.remaining,
        quota_exhausted: status.quotaExhausted,
        exhausted_reason: status.exhaustedReason,
        exhausted_message: status.exhaustedMessage,
      },
      { status: 200, headers: CORS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: "server_error", message: err?.message || "Failed to load Dr. Sara status." },
      { status: 500, headers: CORS }
    );
  }
}
