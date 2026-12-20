import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import TelemetryIncident, {
  type IncidentCategory,
  type IncidentSeverity,
} from "@/models/TelemetryIncident";
import TerminalHealth from "@/models/TerminalHealth";
import {
  TELEMETRY_CORS,
  authenticateTelemetryDevice,
  findPendingDiagnosticRequest,
} from "@/lib/diagnostics/pos-auth";
import { isBenignDiagnosticNoise, CRASH_INCIDENT_CATEGORIES } from "@/lib/diagnostics/intelligence";

const ALLOWED_CATEGORIES = new Set<IncidentCategory>([
  "react_crash",
  "unhandled_error",
  "electron_fatal",
  "checkout_slow",
  "checkout_error",
  "print_error",
  "sync_error",
  "backup_error",
  "storage_lock",
  "fbr_error",
]);

const ALLOWED_SEVERITIES = new Set<IncidentSeverity>(["critical", "error", "warning"]);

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
      bucket: "incident",
      limit: 40,
      windowMs: 60 * 60 * 1000, // max 40 incident reports per device per hour
    });
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: TELEMETRY_CORS }
      );
    }

    const { identity } = auth;
    const category: IncidentCategory = ALLOWED_CATEGORIES.has(body.category)
      ? body.category
      : "unhandled_error";
    const severity: IncidentSeverity = ALLOWED_SEVERITIES.has(body.severity)
      ? body.severity
      : category === "react_crash" || category === "electron_fatal" || category === "storage_lock"
        ? "critical"
        : "error";

    const errorName = String(body.error_name || "Error").slice(0, 120);
    const errorMessage = String(body.error_message || "Unknown POS error").slice(0, 2000);
    const metadata =
      body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
        ? body.metadata
        : {};

    // Drop harmless Chromium preview-abort noise (e.g. did-fail-load -3 / about:srcdoc) server-side
    // so older POS clients never trigger false Critical crash alarms.
    if (isBenignDiagnosticNoise(errorName, errorMessage, metadata)) {
      const diagnosticRequest = await findPendingDiagnosticRequest(
        identity.license.id,
        identity.seat.machine_id
      ).catch(() => null);
      return NextResponse.json(
        { ok: true, ignored: true, reason: "benign_browser_abort", diagnostic_request: diagnosticRequest },
        { headers: TELEMETRY_CORS }
      );
    }

    // Downgrade printer-not-configured setup warnings cleanly so they never show as Critical crashes.
    const isConfigWarning = /receipt printer is not configured|printer is not configured/i.test(errorMessage);
    const effectiveSeverity: IncidentSeverity = isConfigWarning ? "warning" : severity;
    const appVersion = String(body.app_version || "unknown").slice(0, 40);
    const route = body.route ? String(body.route).slice(0, 160) : null;
    const stackTrace = body.stack_trace ? String(body.stack_trace).slice(0, 12000) : null;
    const componentStack = body.component_stack
      ? String(body.component_stack).slice(0, 6000)
      : null;

    const rawFingerprint = String(
      body.fingerprint ||
        `${category}|${errorName}|${errorMessage.slice(0, 160)}|${route || ""}`
    ).slice(0, 300);
    const fingerprint = crypto
      .createHash("sha256")
      .update(rawFingerprint)
      .digest("hex")
      .slice(0, 24);
    const dedupKey = crypto
      .createHash("sha256")
      .update(
        `${identity.license.id}|${identity.seat.machine_id}|${category}|${fingerprint}|${appVersion}`
      )
      .digest("hex");

    const breadcrumbs = Array.isArray(body.breadcrumbs)
      ? body.breadcrumbs.slice(-30).map((b: any) => ({
          ts: String(b?.ts || new Date().toISOString()).slice(0, 40),
          type: String(b?.type || "info").slice(0, 32),
          message: String(b?.message || "").slice(0, 300),
        }))
      : [];

    const exactLogTail = Array.isArray(body.exact_log_tail)
      ? body.exact_log_tail
          .slice(-80)
          .map((line: any) => String(line ?? "").slice(0, 1000))
          .filter(Boolean)
      : [];

    const rawMetadataIgnored = metadata;
    void rawMetadataIgnored;

    const now = new Date();
    const existing: any = await TelemetryIncident.findOne({ dedup_key: dedupKey }).lean();

    let savedId: string;
    let deduped = false;

    if (existing) {
      deduped = true;
      savedId = existing.id;
      await TelemetryIncident.updateOne(
        { dedup_key: dedupKey },
        {
          $inc: { occurrence_count: 1 },
          $set: {
            last_seen_at: now,
            severity: effectiveSeverity,
            error_message: errorMessage,
            stack_trace: stackTrace || existing.stack_trace,
            component_stack: componentStack || existing.component_stack,
            breadcrumbs: breadcrumbs.length > 0 ? breadcrumbs : existing.breadcrumbs,
            exact_log_tail: exactLogTail.length > 0 ? exactLogTail : existing.exact_log_tail,
            metadata,
            pharmacy_name: identity.pharmacy_name || existing.pharmacy_name,
            hostname: String(body.hostname || identity.seat.hostname || existing.hostname || ""),
            ...(existing.status === "resolved" ? { status: "open", resolved_at: null } : {}),
          },
        }
      );
    } else {
      const created = await TelemetryIncident.create({
        dedup_key: dedupKey,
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
        hostname: String(body.hostname || identity.seat.hostname || "") || null,
        platform: String(body.platform || "desktop").slice(0, 32),
        app_version: appVersion,
        severity: effectiveSeverity,
        category,
        route,
        error_name: errorName,
        error_message: errorMessage,
        fingerprint,
        stack_trace: stackTrace,
        component_stack: componentStack,
        breadcrumbs,
        exact_log_tail: exactLogTail,
        metadata,
        occurrence_count: 1,
        first_seen_at: now,
        last_seen_at: now,
        status: "open",
      });
      savedId = created.id;
    }

    // Immediately bump crash counter on TerminalHealth ONLY for real critical crash incidents
    const isRealCrash =
      effectiveSeverity === "critical" &&
      (CRASH_INCIDENT_CATEGORIES as readonly string[]).includes(category);
    if (isRealCrash) {
      await TerminalHealth.updateOne(
        { license_id: identity.license.id, machine_id: identity.seat.machine_id },
        {
          $inc: { "performance.crash_count_24h": 1 },
          $set: { risk_level: "critical" },
        }
      ).catch(() => {});
    }

    const diagnosticRequest = await findPendingDiagnosticRequest(
      identity.license.id,
      identity.seat.machine_id
    ).catch(() => null);

    return NextResponse.json(
      {
        ok: true,
        id: savedId,
        deduped,
        diagnostic_request: diagnosticRequest,
      },
      { headers: TELEMETRY_CORS }
    );
  } catch (e: any) {
    console.error("[telemetry/incident] Error:", e);
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: TELEMETRY_CORS }
    );
  }
}
