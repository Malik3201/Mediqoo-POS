import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { getPresignedUploadUrl } from "@/lib/r2";
import {
  TELEMETRY_CORS,
  authenticateTelemetryDevice,
} from "@/lib/diagnostics/pos-auth";

const MAX_DIAGNOSTIC_BUNDLE_BYTES = 10 * 1024 * 1024; // 10 MB gzipped ceiling (covers ~80+ MB raw logs)

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TELEMETRY_CORS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "invalid_json" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const auth = await authenticateTelemetryDevice(req, body, {
      bucket: "log-upload-session",
      limit: 6,
      windowMs: 60 * 60 * 1000, // max 6 log bundle uploads per seat per hour
    });
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: TELEMETRY_CORS }
      );
    }

    const { identity } = auth;
    const sizeBytes = Number(body.size_bytes || 0);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_DIAGNOSTIC_BUNDLE_BYTES) {
      return NextResponse.json(
        { error: "invalid_bundle_size", max_bytes: MAX_DIAGNOSTIC_BUNDLE_BYTES },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const sha256 = String(body.sha256 || "").trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(sha256)) {
      return NextResponse.json(
        { error: "invalid_sha256" },
        { status: 400, headers: TELEMETRY_CORS }
      );
    }

    const requestedId = String(body.request_id || "").trim();
    const appVersion = String(body.app_version || "unknown").slice(0, 40);
    const hostname = String(body.hostname || identity.seat.hostname || "").slice(0, 120) || null;
    const includeHours = Math.max(0, Math.min(720, Math.round(Number(body.include_hours ?? 24))));
    const includePrevLog = Boolean(body.include_prev_log);
    const reason = body.reason ? String(body.reason).slice(0, 300) : null;

    let reqDoc: any = null;
    if (requestedId) {
      reqDoc = await DiagnosticLogRequest.findOne({
        id: requestedId,
        license_id: identity.license.id,
        machine_id: identity.seat.machine_id,
        status: { $in: ["pending", "uploading"] },
      });
    }

    const clientSegment = (identity.client_id || "unassigned").replace(/[^a-zA-Z0-9_-]/g, "");
    const licenseSegment = identity.license.id.replace(/[^a-zA-Z0-9_-]/g, "");

    if (!reqDoc) {
      const newId = crypto.randomUUID();
      const r2Key = `diagnostics/${clientSegment}/${licenseSegment}/${newId}.json.gz`;
      reqDoc = await DiagnosticLogRequest.create({
        id: newId,
        client_id: identity.client_id,
        client_name: identity.client_name,
        project_id: identity.project_id,
        pharmacy_name: identity.pharmacy_name,
        license_id: identity.license.id,
        license_key: identity.license.license_key,
        seat_id: identity.seat.id,
        machine_id: identity.seat.machine_id,
        terminal_number: identity.seat.terminal_number,
        role: identity.seat.role,
        hostname,
        app_version: appVersion,
        trigger: body.trigger === "auto_critical" ? "auto_critical" : "pos_manual",
        status: "uploading",
        requested_by: String(body.operator_name || "POS Operator").slice(0, 120),
        reason: reason || "Manual diagnostic log upload from POS",
        include_hours: includeHours,
        include_prev_log: includePrevLog,
        r2_key: r2Key,
        size_bytes: sizeBytes,
        sha256,
        requested_at: new Date(),
        expires_at: new Date(Date.now() + 14 * 24 * 3600 * 1000),
      });
    } else {
      const r2Key =
        reqDoc.r2_key ||
        `diagnostics/${clientSegment}/${licenseSegment}/${reqDoc.id}.json.gz`;
      reqDoc.status = "uploading";
      reqDoc.r2_key = r2Key;
      reqDoc.size_bytes = sizeBytes;
      reqDoc.sha256 = sha256;
      reqDoc.app_version = appVersion;
      if (hostname) reqDoc.hostname = hostname;
      if (identity.pharmacy_name) reqDoc.pharmacy_name = identity.pharmacy_name;
      await reqDoc.save();
    }

    const uploadExpiresSec = 900; // 15 minutes
    const uploadUrl = await getPresignedUploadUrl(
      reqDoc.r2_key,
      "application/gzip",
      uploadExpiresSec,
      {
        "client-sha256": sha256,
        "license-id": identity.license.id,
        "machine-id": identity.seat.machine_id,
      }
    );

    return NextResponse.json(
      {
        ok: true,
        request_id: reqDoc.id,
        upload_url: uploadUrl,
        expires_at: new Date(Date.now() + uploadExpiresSec * 1000).toISOString(),
      },
      { headers: TELEMETRY_CORS }
    );
  } catch (e: any) {
    console.error("[telemetry/logs/upload-session] Error:", e);
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: TELEMETRY_CORS }
    );
  }
}
