import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import { rateLimit, clientIp } from "@/lib/ai/rate-limit";
import {
  TELEMETRY_CORS,
  findPendingDiagnosticRequest,
} from "@/lib/diagnostics/pos-auth";

// Cache active fleet size for 10 minutes per serverless instance so ping stays <15ms
let cachedActiveSeatCount = 0;
let cachedAtMs = 0;

async function resolveAdaptivePingSeconds(): Promise<number> {
  const now = Date.now();
  if (now - cachedAtMs > 10 * 60 * 1000) {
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
  if (cachedActiveSeatCount < 100) return 60;  // <= 60s automatic log pull while fleet < 100 online
  if (cachedActiveSeatCount < 300) return 180; // 3 min when 100..299 online
  return 600;                                  // 10 min at 300..1000+ online (Hobby-safe)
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
    const devRl = rateLimit(`diag:ping:${machineId}`, 90, 60 * 60 * 1000);
    if (!devRl.ok) {
      return NextResponse.json(
        { ok: true, diagnostic_request: null, next_ping_sec: 180 },
        { headers: TELEMETRY_CORS }
      );
    }
    const ipRl = rateLimit(`diag:ping:ip:${ip}`, 360, 60 * 60 * 1000);
    if (!ipRl.ok) {
      return NextResponse.json(
        { ok: true, diagnostic_request: null, next_ping_sec: 180 },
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
