import TelemetryIncident, { type IncidentAiDiagnosis } from "@/models/TelemetryIncident";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import Client from "@/models/Client";
import Project from "@/models/Project";
import License from "@/models/License";
import { getDiagnosticsAlertSettings } from "@/lib/diagnostics/alert-settings";
import { analyzeDiagnosticIncident } from "@/lib/diagnostics/ai-advisor";
import { sendCriticalDiagnosticsAlertEmail } from "@/lib/email";
import { publishPendingPullSignalsToR2 } from "@/lib/diagnostics/pull-signal";

export interface TriggerCriticalAlertParams {
  incidentId: string;
  reopenedFromResolved?: boolean;
  isNewIncident?: boolean;
  forceEmail?: boolean;
}

/**
 * Orchestrates post-detection handling for GENUINE CRITICAL incidents only:
 * 1. Runs AI Root-Cause Advisor (with instant deterministic rules fallback) and persists `ai_diagnosis`.
 * 2. Auto-queues a background `auto_critical` full log bundle pull (deduped 30m) so exact logs arrive in R2.
 * 3. Sends a cooldown-protected professional HTML SMTP email alert to Admin (never spams inbox).
 */
export async function processCriticalIncidentAlert(
  params: TriggerCriticalAlertParams
): Promise<{
  analyzed: boolean;
  emailSent: boolean;
  logPullQueued: boolean;
  diagnosis?: IncidentAiDiagnosis | null;
  emailError?: string | null;
}> {
  const incident: any = await TelemetryIncident.findOne({ id: params.incidentId });
  if (!incident) {
    return { analyzed: false, emailSent: false, logPullQueued: false };
  }

  const settings = await getDiagnosticsAlertSettings();

  // Check email cooldown before spending AI/SMTP cycles
  const now = Date.now();
  const lastSentMs = incident.alert_email?.sent_at
    ? new Date(incident.alert_email.sent_at).getTime()
    : 0;
  const cooldownMs = settings.cooldown_minutes * 60 * 1000;
  let fleetSuppressed = false;
  let shouldEmail =
    settings.email_enabled &&
    Boolean(settings.recipient_email) &&
    (Boolean(params.forceEmail) ||
      Boolean(params.isNewIncident) ||
      Boolean(params.reopenedFromResolved) ||
      !lastSentMs ||
      now - lastSentMs >= cooldownMs);

  // Fleet-wide storm guard: if the exact same risk_code/error_name already emailed >= 2 times
  // across the fleet within 60 minutes, keep saving incidents + AI diagnosis without flooding inbox.
  if (shouldEmail && !params.forceEmail) {
    try {
      const fleetWindow = new Date(now - 60 * 60 * 1000);
      const recentSameEmails = await TelemetryIncident.countDocuments({
        id: { $ne: incident.id },
        "alert_email.sent": true,
        "alert_email.sent_at": { $gte: fleetWindow },
        ...(incident.risk_code
          ? { risk_code: incident.risk_code }
          : { error_name: incident.error_name }),
      });
      if (recentSameEmails >= 2) {
        shouldEmail = false;
        fleetSuppressed = true;
      }
    } catch {
      // non-fatal
    }
  }

  // 1. Auto-queue full log bundle pull if none queued recently (30m window)
  let logPullQueued = false;
  try {
    const recentReq = await DiagnosticLogRequest.findOne({
      license_id: incident.license_id,
      machine_id: incident.machine_id,
      status: { $in: ["pending", "uploading"] },
      requested_at: { $gte: new Date(now - 30 * 60 * 1000) },
    })
      .select("id")
      .lean();
    if (!recentReq) {
      await DiagnosticLogRequest.create({
        client_id: incident.client_id || null,
        client_name: incident.client_name || null,
        project_id: incident.project_id || null,
        pharmacy_name: incident.pharmacy_name || null,
        license_id: incident.license_id,
        license_key: incident.license_key,
        seat_id: incident.seat_id || null,
        machine_id: incident.machine_id,
        terminal_number: incident.terminal_number ?? null,
        role: incident.role === "client" ? "client" : "main",
        hostname: incident.hostname || null,
        app_version: incident.app_version || null,
        trigger: "auto_critical",
        status: "pending",
        requested_by: "system-critical-alert",
        reason: `Auto-pulled on CRITICAL: ${String(incident.error_name || incident.category).slice(0, 80)}`,
        include_hours: 24,
        include_prev_log: true,
        requested_at: new Date(),
        expires_at: new Date(now + 14 * 24 * 3600 * 1000),
      });
      logPullQueued = true;
      await publishPendingPullSignalsToR2();
    }
  } catch {
    // non-fatal
  }

  // 2. Analyze with AI Advisor (or reuse recent diagnosis within cooldown if not forcing email)
  let diagnosis: IncidentAiDiagnosis | null = incident.ai_diagnosis || null;
  let analyzed = false;
  if (params.forceEmail || params.isNewIncident || params.reopenedFromResolved || !diagnosis || shouldEmail) {
    diagnosis = await analyzeDiagnosticIncident(
      {
        category: incident.category,
        risk_code: incident.risk_code,
        severity: incident.severity,
        error_name: incident.error_name,
        error_message: incident.error_message,
        route: incident.route,
        app_version: incident.app_version,
        role: incident.role,
        pharmacy_name: incident.pharmacy_name,
        stack_trace: incident.stack_trace,
        component_stack: incident.component_stack,
        breadcrumbs: incident.breadcrumbs,
        exact_log_tail: incident.exact_log_tail,
        metadata: incident.metadata,
      },
      { useAi: settings.ai_analysis_enabled, timeoutMs: 14000 }
    );
    incident.ai_diagnosis = diagnosis;
    analyzed = true;
  }

  // 3. Send SMTP email alert to Admin (only when cooldown permits)
  let emailSent = false;
  let emailError: string | null = null;
  if (shouldEmail) {
    let clientPhone: string | null = null;
    let clientName = incident.client_name || null;
    let pharmacyName = incident.pharmacy_name || null;
    try {
      const lic: any = await License.findOne({ id: incident.license_id })
        .select("client_id project_id")
        .lean();
      const [client, project]: [any, any] = await Promise.all([
        lic?.client_id ? Client.findOne({ id: lic.client_id }).select("name contact_phone").lean() : null,
        lic?.project_id ? Project.findOne({ id: lic.project_id }).select("name").lean() : null,
      ]);
      clientName = client?.name || clientName;
      clientPhone = client?.contact_phone || null;
      pharmacyName = pharmacyName || project?.name || client?.name || incident.license_key;
    } catch {
      // non-fatal
    }

    const seatLabel = `${incident.role === "client" ? "Client" : "Main"} #${incident.terminal_number ?? (incident.role === "client" ? 2 : 1)}`;
    const sendRes = await sendCriticalDiagnosticsAlertEmail({
      to: settings.recipient_email,
      pharmacyName: pharmacyName || "Unknown Pharmacy",
      clientName,
      clientPhone,
      licenseKey: incident.license_key,
      seatLabel,
      hostname: incident.hostname,
      appVersion: incident.app_version,
      route: incident.route,
      category: incident.category,
      riskCode: incident.risk_code,
      severity: incident.severity,
      errorName: incident.error_name,
      errorMessage: incident.error_message,
      occurrenceCount: Number(incident.occurrence_count || 1),
      timestamp: incident.last_seen_at || new Date(),
      stackTrace: incident.stack_trace,
      exactLogTail: incident.exact_log_tail,
      aiDiagnosis: diagnosis,
      logPullQueued,
    });

    const prevCount = Number(incident.alert_email?.alert_count || 0);
    incident.alert_email = {
      sent: sendRes.sent,
      sent_at: sendRes.sent ? new Date() : incident.alert_email?.sent_at || null,
      recipient: settings.recipient_email,
      error: sendRes.error || null,
      last_attempt_at: new Date(),
      alert_count: sendRes.sent ? prevCount + 1 : prevCount,
    };
    emailSent = sendRes.sent;
    emailError = sendRes.error || null;
  } else if (fleetSuppressed) {
    emailError = "fleet_cooldown_suppressed";
    incident.alert_email = {
      sent: Boolean(incident.alert_email?.sent),
      sent_at: incident.alert_email?.sent_at || null,
      recipient: settings.recipient_email,
      error: "fleet_cooldown_suppressed",
      last_attempt_at: new Date(),
      alert_count: Number(incident.alert_email?.alert_count || 0),
    };
  }

  await incident.save().catch(() => {});
  return { analyzed, emailSent, logPullQueued, diagnosis, emailError };
}
