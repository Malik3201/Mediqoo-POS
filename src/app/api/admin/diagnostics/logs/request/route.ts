import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Client from "@/models/Client";
import Project from "@/models/Project";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { publishPendingPullSignalsToR2 } from "@/lib/diagnostics/pull-signal";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req);
    const body = await req.json().catch(() => ({}));

    const licenseId = String(body.license_id || "").trim();
    const machineId = String(body.machine_id || "").trim();
    if (!licenseId || !machineId) {
      return NextResponse.json(
        { error: "license_id and machine_id are required" },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const [license, seat]: [any, any] = await Promise.all([
      License.findOne({ id: licenseId }).lean(),
      LicenseSeat.findOne({ license_id: licenseId, machine_id: machineId }).lean(),
    ]);

    if (!license || !seat) {
      return NextResponse.json(
        { error: "License seat not found" },
        { status: 404 }
      );
    }

    // Reuse an already-pending request created within 10 minutes (refreshing its timestamp),
    // and recover any request stranded in "uploading" for >90s back to "pending" immediately.
    const recentPending: any = await DiagnosticLogRequest.findOne({
      license_id: licenseId,
      machine_id: machineId,
      status: { $in: ["pending", "uploading"] },
      requested_at: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
    });

    if (recentPending) {
      const updatedMs = recentPending.updated_at ? new Date(recentPending.updated_at).getTime() : 0;
      const isStuckUploading =
        recentPending.status === "uploading" && Date.now() - updatedMs > 90_000;
      if (recentPending.status === "pending" || isStuckUploading) {
        recentPending.status = "pending";
        recentPending.failure_reason = null;
        recentPending.requested_at = new Date();
        await recentPending.save();
        await publishPendingPullSignalsToR2();
        return NextResponse.json({
          ok: true,
          reused: true,
          recovered: isStuckUploading,
          request: recentPending.toJSON(),
        });
      }
      return NextResponse.json({
        ok: true,
        reused: true,
        request: recentPending.toJSON(),
      });
    }

    const [client, project]: [any, any] = await Promise.all([
      license.client_id ? Client.findOne({ id: license.client_id }).select("id name").lean() : null,
      license.project_id ? Project.findOne({ id: license.project_id }).select("id name").lean() : null,
    ]);

    const includeHours = Math.max(0, Math.min(720, Math.round(Number(body.include_hours ?? 24))));
    const includePrevLog = Boolean(body.include_prev_log);
    const reason = String(body.reason || "Admin remote diagnostic log inspection").slice(0, 300);

    const created = await DiagnosticLogRequest.create({
      client_id: license.client_id || null,
      client_name: client?.name || null,
      project_id: license.project_id || null,
      pharmacy_name: project?.name || client?.name || null,
      license_id: license.id,
      license_key: license.license_key,
      seat_id: seat.id,
      machine_id: seat.machine_id,
      terminal_number: typeof seat.terminal_number === "number" ? seat.terminal_number : null,
      role: seat.role === "client" ? "client" : "main",
      hostname: seat.hostname || null,
      app_version: seat.last_seen_version || null,
      trigger: "admin_request",
      status: "pending",
      requested_by: actor.email || actor.name,
      reason,
      include_hours: includeHours,
      include_prev_log: includePrevLog,
      requested_at: new Date(),
      expires_at: new Date(Date.now() + 14 * 24 * 3600 * 1000),
    });

    await publishPendingPullSignalsToR2();

    await recordAdminActivity({
      actor,
      action: "diagnostics.logs.request",
      entity_type: "diagnostic_log_request",
      entity_id: created.id,
      summary: `Requested remote logs from ${project?.name || client?.name || license.license_key} (${seat.role === "client" ? "Client" : "Main"} #${seat.terminal_number ?? "?"})`,
    });

    return NextResponse.json({
      ok: true,
      reused: false,
      request: created.toJSON(),
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/logs/request] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to request remote logs" },
      { status: 500 }
    );
  }
}
