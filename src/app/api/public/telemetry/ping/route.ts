import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import { rateLimit, clientIp } from "@/lib/ai/rate-limit";
import {
  TELEMETRY_CORS,
  findPendingDiagnosticRequest,
} from "@/lib/diagnostics/pos-auth";
import { getPullSignalPublicUrl } from "@/lib/diagnostics/pull-signal";

// Cache active fleet size for 15 min so ping stays ultra-fast (<5ms).
// Never drop the entire fleet down to 12s when 1 pharmacy has a pending pull —
// targeted pull-log signals are published directly to R2 CDN (zero Vercel CPU).
let cachedActiveSeatCount = 0;
let cachedAtMs = 0;

async function resolveAdaptivePingSeconds(): Promise<number> {
  const now = Date.now();
  if (now - cachedAtMs > 15 * 60 * 1000) {
    try {
      const cutoff = new Date(now - 2 * 3600 * 1000);
      cachedActiveSeatCount = await LicenseSeat.countDocuments({
        last_seen_at: { $gte: cutoff },
      });
      cachedAtMs = now;
    } catch {
      // keep previous cached value
    }
  }
  // Safe fallback intervals for older POS builds that don't yet poll R2 signal JSON:
  if (cachedActiveSeatCount < 50) return 120;  // 2 min (was 30s / 12s burst)
  if (cachedActiveSeatCount < 150) return 180; // 3 min
  return 300;                                  // 5 min at 150+ online
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TELEMETRY_CORS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const licenseKey = String(body?.license_key || req.headers.get("x-license-key") || "").trim();
    const machineId = String(body?.machine_id || req.headers.get("x-machine-id") || "").trim();
    if (!licenseKey || !machineId) {
      return NextResponse.json(
        { error: "missing_license_or_machine_id" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const ip = clientIp(req);
    const devRl = rateLimit(`diag:ping:${machineId}`, 300, 60 * 60 * 1000);
    if (!devRl.ok) {
      return NextResponse.json(
        { ok: true, diagnostic_request: null, next_ping_sec: 60 },
        { headers: TELEMETRY_CORS }
      );
    }
    const ipRl = rateLimit(`diag:ping:ip:${ip}`, 1200, 60 * 60 * 1000);
    if (!ipRl.ok) {
      return NextResponse.json(
        { ok: true, diagnostic_request: null, next_ping_sec: 60 },
        { headers: TELEMETRY_CORS }
      );
    }

    await connectToDatabase();

    const license: any = await License.findOne({ license_key: licenseKey })
      .select("id")
      .lean();
    if (!license) {
      return NextResponse.json(
        { error: "invalid_license" },
        { status: 401, headers: TELEMETRY_CORS }
      );
    }

    const seat: any = await LicenseSeat.findOne({
      license_id: license.id,
      machine_id: machineId,
    })
      .select("id machine_id")
      .lean();
    if (!seat) {
      return NextResponse.json(
        { error: "unregistered_machine" },
        { status: 403, headers: TELEMETRY_CORS }
      );
    }

    const [diagnosticRequest, nextPingSec] = await Promise.all([
      findPendingDiagnosticRequest(license.id, seat.machine_id).catch(() => null),
      resolveAdaptivePingSeconds(),
    ]);

    return NextResponse.json(
      {
        ok: true,
        diagnostic_request: diagnosticRequest,
        next_ping_sec: nextPingSec,
        signal_url: getPullSignalPublicUrl(),
      },
      { headers: TELEMETRY_CORS }
    );
  } catch (e: any) {
    console.error("[telemetry/ping] Error:", e);
    return NextResponse.json(
      { ok: false, error: "internal_error", next_ping_sec: 180 },
      { status: 500, headers: TELEMETRY_CORS }
    );
  }
}
