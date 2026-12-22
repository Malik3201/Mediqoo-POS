import { NextRequest, NextResponse } from "next/server";
import { verifyDeviceIdentity } from "@/lib/ai/license";
import { getDrSaraQuotaStatus, recordDrSaraUsage } from "@/lib/ai/dr-sara-quota";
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
  const rl = rateLimit(`dr-sara-usage:${clientIp(req)}`, 120, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "too_many_requests" }, { status: 429, headers: CORS });
  }
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400, headers: CORS });
  }

  const verified = await verifyDeviceIdentity(body?.license_key, body?.machine_id);
  if (!verified.ok) {
    return NextResponse.json({ ok: false, error: verified.error }, { status: verified.status, headers: CORS });
  }

  const licenseId = String(verified.identity.license.id);
  const clientId = String(verified.identity.license.client_id);

  try {
    await recordDrSaraUsage({
      licenseId,
      clientId,
      voiceSecondsDelta: body?.voice_seconds_delta,
      requestsDelta: body?.requests_delta,
      sessionStarted: Boolean(body?.session_started),
    });
    const status = await getDrSaraQuotaStatus(licenseId, clientId, "voice");
    return NextResponse.json(
      {
        ok: true,
        remaining_voice_seconds: status.remaining.voiceSeconds,
        remaining_vision_scans: status.remaining.visionScans,
        quota_exhausted: status.quotaExhausted,
        exhausted_message: status.exhaustedMessage,
      },
      { status: 200, headers: CORS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to record usage" },
      { status: 500, headers: CORS }
    );
  }
}
