import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import TelemetryIncident from "@/models/TelemetryIncident";
import { analyzeDiagnosticIncident } from "@/lib/diagnostics/ai-advisor";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdminRequest(req);
    const { id } = await context.params;
    await connectToDatabase();

    const doc: any = await TelemetryIncident.findOne({ id });
    if (!doc) {
      return NextResponse.json({ error: "incident_not_found" }, { status: 404 });
    }

    const diagnosis = await analyzeDiagnosticIncident(
      {
        category: doc.category,
        risk_code: doc.risk_code,
        severity: doc.severity,
        error_name: doc.error_name,
        error_message: doc.error_message,
        route: doc.route,
        app_version: doc.app_version,
        role: doc.role,
        pharmacy_name: doc.pharmacy_name,
        stack_trace: doc.stack_trace,
        component_stack: doc.component_stack,
        breadcrumbs: doc.breadcrumbs,
        exact_log_tail: doc.exact_log_tail,
        metadata: doc.metadata,
      },
      { useAi: true, timeoutMs: 14000 }
    );

    doc.ai_diagnosis = diagnosis;
    await doc.save();

    return NextResponse.json({
      ok: true,
      ai_diagnosis: diagnosis,
      incident: doc.toJSON(),
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/incidents/analyze] Error:", err);
    return NextResponse.json(
      { error: err?.message || "AI analysis failed" },
      { status: 500 }
    );
  }
}
