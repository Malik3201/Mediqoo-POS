import { NextRequest } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Client from "@/models/Client";
import Project from "@/models/Project";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { rateLimit, clientIp } from "@/lib/ai/rate-limit";

export const TELEMETRY_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-license-key, x-machine-id",
};

export interface VerifiedTelemetryIdentity {
  license: {
    id: string;
    license_key: string;
    client_id: string | null;
    project_id: string | null;
    status: string;
    seats: number;
  };
  seat: {
    id: string;
    machine_id: string;
    terminal_number: number | null;
    role: "main" | "client";
    hostname: string | null;
  };
  client_id: string | null;
  client_name: string | null;
  project_id: string | null;
  pharmacy_name: string | null;
}

export interface PendingDiagnosticDirective {
  request_id: string;
  include_hours: number;
  include_prev_log: boolean;
  reason: string | null;
  requested_at: string;
}

export async function authenticateTelemetryDevice(
  req: NextRequest,
  body: Record<string, any>,
  opts: { bucket: string; limit: number; windowMs: number }
): Promise<
  | { ok: true; identity: VerifiedTelemetryIdentity }
  | { ok: false; status: number; error: string }
> {
  const licenseKey = String(
    body?.license_key || req.headers.get("x-license-key") || ""
  ).trim();
  const machineId = String(
    body?.machine_id || req.headers.get("x-machine-id") || ""
  ).trim();

  if (!licenseKey || !machineId) {
    return { ok: false, status: 400, error: "missing_license_or_machine_id" };
  }

  // Per-device + IP rate limiting to prevent accidental crash loops from flooding Vercel
  const ip = clientIp(req);
  const devRl = rateLimit(`diag:${opts.bucket}:${machineId}`, opts.limit, opts.windowMs);
  if (!devRl.ok) {
    return { ok: false, status: 429, error: "rate_limited" };
  }
  const ipRl = rateLimit(`diag:${opts.bucket}:ip:${ip}`, opts.limit * 4, opts.windowMs);
  if (!ipRl.ok) {
    return { ok: false, status: 429, error: "ip_rate_limited" };
  }

  await connectToDatabase();

  const license: any = await License.findOne({ license_key: licenseKey }).lean();
  if (!license) {
    return { ok: false, status: 401, error: "invalid_license" };
  }

  const seat: any = await LicenseSeat.findOne({
    license_id: license.id,
    machine_id: machineId,
  }).lean();
  if (!seat) {
    return { ok: false, status: 403, error: "unregistered_machine" };
  }

  const [client, project]: [any, any] = await Promise.all([
    license.client_id
      ? Client.findOne({ id: license.client_id }).select("id name").lean()
      : null,
    license.project_id
      ? Project.findOne({ id: license.project_id }).select("id name").lean()
      : null,
  ]);

  const role: "main" | "client" = seat.role === "client" ? "client" : "main";
  const pharmacyName =
    String(body?.pharmacy_name || "").trim() ||
    project?.name ||
    client?.name ||
    null;

  return {
    ok: true,
    identity: {
      license: {
        id: license.id,
        license_key: license.license_key,
        client_id: license.client_id || null,
        project_id: license.project_id || null,
        status: license.status || "active",
        seats: Number(license.seats || 1),
      },
      seat: {
        id: seat.id,
        machine_id: seat.machine_id,
        terminal_number:
          typeof seat.terminal_number === "number" ? seat.terminal_number : null,
        role,
        hostname: seat.hostname || null,
      },
      client_id: license.client_id || null,
      client_name: client?.name || null,
      project_id: license.project_id || null,
      pharmacy_name: pharmacyName,
    },
  };
}

/**
 * Fetches the newest pending Admin-initiated remote log pull for this exact terminal
 * (auto-expiring requests older than 48h). Runs in <5ms via compound index.
 */
export async function findPendingDiagnosticRequest(
  licenseId: string,
  machineId: string
): Promise<PendingDiagnosticDirective | null> {
  const now = Date.now();
  const cutoff = new Date(now - 48 * 3600 * 1000);
  const stuckUploadingCutoff = new Date(now - 2 * 60 * 1000);
  const reqDoc: any = await DiagnosticLogRequest.findOne({
    license_id: licenseId,
    machine_id: machineId,
    $or: [
      { status: "pending" },
      // Recover requests stranded in "uploading" when a pharmacy PC lost internet mid-upload
      { status: "uploading", updated_at: { $lt: stuckUploadingCutoff } },
    ],
  })
    .sort({ requested_at: -1 })
    .lean();

  if (!reqDoc) return null;

  if (reqDoc.requested_at && new Date(reqDoc.requested_at) < cutoff) {
    await DiagnosticLogRequest.updateOne(
      { id: reqDoc.id, status: { $in: ["pending", "uploading"] } },
      { $set: { status: "expired" } }
    ).catch(() => {});
    return null;
  }

  if (reqDoc.status === "uploading") {
    await DiagnosticLogRequest.updateOne(
      { id: reqDoc.id, status: "uploading", updated_at: { $lt: stuckUploadingCutoff } },
      { $set: { status: "pending", failure_reason: null } }
    ).catch(() => {});
  }

  return {
    request_id: reqDoc.id,
    include_hours: Number(reqDoc.include_hours ?? 24),
    include_prev_log: Boolean(reqDoc.include_prev_log),
    reason: reqDoc.reason || null,
    requested_at: new Date(reqDoc.requested_at || now).toISOString(),
  };
}
