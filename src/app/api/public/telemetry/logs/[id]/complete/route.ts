import { NextRequest, NextResponse } from "next/server";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { checkR2Object } from "@/lib/r2";
import {
  TELEMETRY_CORS,
  authenticateTelemetryDevice,
} from "@/lib/diagnostics/pos-auth";
import { publishPendingPullSignalsToR2 } from "@/lib/diagnostics/pull-signal";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TELEMETRY_CORS });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "invalid_json" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const auth = await authenticateTelemetryDevice(req, body, {
      bucket: "log-upload-complete",
      limit: 12,
      windowMs: 60 * 60 * 1000,
    });
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: TELEMETRY_CORS }
      );
    }

    const { identity } = auth;
    const reqDoc: any = await DiagnosticLogRequest.findOne({
      id,
      license_id: identity.license.id,
      machine_id: identity.seat.machine_id,
    });
    if (!reqDoc) {
      return NextResponse.json(
        { error: "request_not_found" },
        { status: 404, headers: TELEMETRY_CORS }
      );
    }

    if (body.failed === true) {
      reqDoc.status = "failed";
      reqDoc.failure_reason = String(body.failure_reason || "upload_failed").slice(0, 400);
      await reqDoc.save();
      return NextResponse.json({ ok: true, status: "failed" }, { headers: TELEMETRY_CORS });
    }

    if (!reqDoc.r2_key) {
      return NextResponse.json(
        { error: "missing_r2_key" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const head = await checkR2Object(reqDoc.r2_key);
    if (!head || head.size <= 0) {
      reqDoc.status = "failed";
      reqDoc.failure_reason = "r2_object_not_found_after_upload";
      await reqDoc.save();
      return NextResponse.json(
        { error: "r2_object_missing" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const now = new Date();
    reqDoc.status = "uploaded";
    reqDoc.size_bytes = head.size;
    reqDoc.uncompressed_bytes = Math.max(0, Math.round(Number(body.uncompressed_bytes || 0)));
    reqDoc.line_count = Math.max(0, Math.round(Number(body.line_count || 0)));
    reqDoc.error_line_count = Math.max(0, Math.round(Number(body.error_line_count || 0)));
    reqDoc.summary =
      body.summary && typeof body.summary === "object" && !Array.isArray(body.summary)
        ? body.summary
        : {};
    reqDoc.uploaded_at = now;
    reqDoc.expires_at = new Date(now.getTime() + 14 * 24 * 3600 * 1000);
    reqDoc.failure_reason = null;
    await reqDoc.save();
    await publishPendingPullSignalsToR2();

    return NextResponse.json(
      {
        ok: true,
        id: reqDoc.id,
        status: "uploaded",
        size_bytes: head.size,
      },
      { headers: TELEMETRY_CORS }
    );
  } catch (e: any) {
    console.error("[telemetry/logs/complete] Error:", e);
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: TELEMETRY_CORS }
    );
  }
}
