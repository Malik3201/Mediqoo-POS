import { NextRequest, NextResponse } from "next/server";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import {
  getDiagnosticsAlertSettings,
  saveDiagnosticsAlertSettings,
} from "@/lib/diagnostics/alert-settings";
import { recordAdminActivity } from "@/lib/audit-logger";

export async function GET(req: NextRequest) {
  try {
    await requireAdminRequest(req);
    const settings = await getDiagnosticsAlertSettings();
    return NextResponse.json({
      ok: true,
      settings,
      smtp_configured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: err?.message || "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req);
    const body = await req.json().catch(() => ({}));
    const settings = await saveDiagnosticsAlertSettings({
      email_enabled: typeof body.email_enabled === "boolean" ? body.email_enabled : undefined,
      recipient_email: typeof body.recipient_email === "string" ? body.recipient_email : undefined,
      cooldown_minutes: body.cooldown_minutes !== undefined ? Number(body.cooldown_minutes) : undefined,
      ai_analysis_enabled:
        typeof body.ai_analysis_enabled === "boolean" ? body.ai_analysis_enabled : undefined,
    });

    await recordAdminActivity({
      actor,
      action: "diagnostics.settings.update",
      entity_type: "system_setting",
      entity_id: "diagnostics_alert_settings",
      summary: `Updated critical alert settings (email=${settings.email_enabled ? settings.recipient_email : "off"}, ai=${settings.ai_analysis_enabled})`,
    });

    return NextResponse.json({ ok: true, settings });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: err?.message || "Failed to save settings" }, { status: 500 });
  }
}
