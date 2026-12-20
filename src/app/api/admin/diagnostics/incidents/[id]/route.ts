import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import TelemetryIncident, { type IncidentStatus } from "@/models/TelemetryIncident";
import TerminalHealth from "@/models/TerminalHealth";
import LicenseSeat from "@/models/LicenseSeat";
import { recomputeTerminalHealthState } from "@/lib/diagnostics/intelligence";

const ALLOWED_STATUS = new Set<IncidentStatus>([
  "open",
  "acknowledged",
  "resolved",
  "ignored",
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAdminRequest(req);
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));

    const status = String(body.status || "") as IncidentStatus;
    if (!ALLOWED_STATUS.has(status)) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }

    await connectToDatabase();
    const doc: any = await TelemetryIncident.findOne({ id });
    if (!doc) {
      return NextResponse.json({ error: "incident_not_found" }, { status: 404 });
    }

    doc.status = status;
    if (body.resolution_note !== undefined) {
      doc.resolution_note = String(body.resolution_note || "").slice(0, 1000) || null;
    }
    if (status === "resolved" || status === "ignored") {
      doc.resolved_by = actor.email || actor.name;
      doc.resolved_at = new Date();
    } else {
      doc.resolved_by = null;
      doc.resolved_at = null;
    }
    await doc.save();

    // Immediately recompute this terminal's live health so resolving clears Critical instantaneously
    await recomputeTerminalHealthState({
      TerminalHealthModel: TerminalHealth,
      TelemetryIncidentModel: TelemetryIncident,
      LicenseSeatModel: LicenseSeat,
      license_id: doc.license_id,
      machine_id: doc.machine_id,
    }).catch(() => {});

    await recordAdminActivity({
      actor,
      action: `diagnostics.incident.${status}`,
      entity_type: "telemetry_incident",
      entity_id: doc.id,
      summary: `Marked ${doc.pharmacy_name || doc.license_key} incident "${doc.error_message.slice(0, 80)}" as ${status}`,
    });

    return NextResponse.json({ ok: true, incident: doc.toJSON() });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/incidents/PATCH] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update incident" },
      { status: 500 }
    );
  }
}
