import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import LicenseSeat from "@/models/LicenseSeat";
import TelemetryIncident from "@/models/TelemetryIncident";
import TerminalHealth from "@/models/TerminalHealth";
import {
  TELEMETRY_CORS,
  authenticateTelemetryDevice,
  findPendingDiagnosticRequest,
} from "@/lib/diagnostics/pos-auth";
import {
  evaluateTerminalHealth,
  isAndroidAppVersion,
  isNewerSemver,
  CRASH_INCIDENT_CATEGORIES,
} from "@/lib/diagnostics/intelligence";
import { processCriticalIncidentAlert } from "@/lib/diagnostics/critical-alerts";
import { getPullSignalPublicUrl } from "@/lib/diagnostics/pull-signal";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: TELEMETRY_CORS });
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeNullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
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
      bucket: "heartbeat",
      limit: 12,
      windowMs: 60 * 60 * 1000, // max 12 heartbeats per seat per hour
    });
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: TELEMETRY_CORS }
      );
    }

    const { identity } = auth;
    const now = new Date();
    const appVersion = String(body.app_version || "unknown").slice(0, 40);
    const hostname = String(body.hostname || identity.seat.hostname || "").slice(0, 120) || null;
    const platform = String(body.platform || "desktop").slice(0, 32);
    const osRelease = body.os_release ? String(body.os_release).slice(0, 80) : null;

    let clockSkewSec = 0;
    if (body.client_time_iso) {
      const clientMs = Date.parse(String(body.client_time_iso));
      if (Number.isFinite(clientMs)) {
        clockSkewSec = Math.round((clientMs - now.getTime()) / 1000);
      }
    }

    const rawSync = body.sync && typeof body.sync === "object" ? body.sync : {};
    const rawBackup = body.backup && typeof body.backup === "object" ? body.backup : {};
    const rawStorage = body.storage && typeof body.storage === "object" ? body.storage : {};
    const rawPerf = body.performance && typeof body.performance === "object" ? body.performance : {};
    const rawIntegrity = body.integrity && typeof body.integrity === "object" ? body.integrity : {};

    const sync = {
      mode: String(rawSync.mode || "idle").slice(0, 24),
      connected: Boolean(rawSync.connected),
      peers: Math.max(0, Math.round(safeNum(rawSync.peers, 0))),
      health_state: String(rawSync.health_state || "connected_verified").slice(0, 40),
      pending_count: Math.max(0, Math.round(safeNum(rawSync.pending_count, 0))),
      review_count: Math.max(0, Math.round(safeNum(rawSync.review_count, 0))),
      quarantined_count: Math.max(0, Math.round(safeNum(rawSync.quarantined_count, 0))),
      main_app_version: rawSync.main_app_version ? String(rawSync.main_app_version).slice(0, 40) : null,
      last_error: rawSync.last_error ? String(rawSync.last_error).slice(0, 300) : null,
    };

    const backup = {
      local_status: rawBackup.local_status ? String(rawBackup.local_status).slice(0, 40) : null,
      last_local_backup_at: rawBackup.last_local_backup_at
        ? String(rawBackup.last_local_backup_at).slice(0, 40)
        : null,
      cloud_status: rawBackup.cloud_status ? String(rawBackup.cloud_status).slice(0, 40) : null,
      last_cloud_backup_at: rawBackup.last_cloud_backup_at
        ? String(rawBackup.last_cloud_backup_at).slice(0, 40)
        : null,
      last_error: rawBackup.last_error ? String(rawBackup.last_error).slice(0, 300) : null,
      low_disk: Boolean(rawBackup.low_disk),
    };

    const storage = {
      healthy: rawStorage.healthy !== false,
      safe_mode: Boolean(rawStorage.safe_mode),
      locked_collections: Array.isArray(rawStorage.locked_collections)
        ? rawStorage.locked_collections.slice(0, 30).map((s: any) => String(s).slice(0, 64))
        : [],
      critical_warnings_count: Math.max(0, Math.round(safeNum(rawStorage.critical_warnings_count, 0))),
      pending_journal_count: Math.max(0, Math.round(safeNum(rawStorage.pending_journal_count, 0))),
    };

    const performance = {
      avg_checkout_ms: safeNullableNum(rawPerf.avg_checkout_ms),
      max_checkout_ms: safeNullableNum(rawPerf.max_checkout_ms),
      slow_checkout_count: Math.max(0, Math.round(safeNum(rawPerf.slow_checkout_count, 0))),
      print_count: Math.max(0, Math.round(safeNum(rawPerf.print_count, 0))),
      slow_print_count: Math.max(0, Math.round(safeNum(rawPerf.slow_print_count, 0))),
      failed_print_count: Math.max(0, Math.round(safeNum(rawPerf.failed_print_count, 0))),
      crash_count_24h: Math.max(0, Math.round(safeNum(rawPerf.crash_count_24h, 0))),
    };

    const integrity = {
      products_count: Math.max(0, Math.round(safeNum(rawIntegrity.products_count, 0))),
      negative_stock_count: Math.max(0, Math.round(safeNum(rawIntegrity.negative_stock_count, 0))),
      invoices_24h: Math.max(0, Math.round(safeNum(rawIntegrity.invoices_24h, 0))),
      unresolved_cash_overrides: Math.max(0, Math.round(safeNum(rawIntegrity.unresolved_cash_overrides, 0))),
      cash_override_shortfall_total: Math.max(0, safeNum(rawIntegrity.cash_override_shortfall_total, 0)),
      stock_losses_24h: Math.max(0, Math.round(safeNum(rawIntegrity.stock_losses_24h, 0))),
      manual_adjustments_24h: Math.max(0, Math.round(safeNum(rawIntegrity.manual_adjustments_24h, 0))),
      fbr_pending: Math.max(0, Math.round(safeNum(rawIntegrity.fbr_pending, 0))),
      fbr_rejected: Math.max(0, Math.round(safeNum(rawIntegrity.fbr_rejected, 0))),
    };

    const freeDiskMb = safeNullableNum(body.free_disk_mb);
    const memoryMb = safeNullableNum(body.memory_mb);
    const uptimeSec = Math.max(0, Math.round(safeNum(body.uptime_sec, 0)));

    // Auto-resolve older-version open incidents once this seat upgrades to a newer hot update
    if (appVersion && appVersion !== "unknown") {
      const priorOpen: any[] = await TelemetryIncident.find({
        license_id: identity.license.id,
        machine_id: identity.seat.machine_id,
        status: { $in: ["open", "acknowledged"] },
        app_version: { $ne: appVersion },
      })
        .select("id app_version")
        .lean();
      const idsToResolve = priorOpen
        .filter((inc) => isNewerSemver(appVersion, inc.app_version))
        .map((inc) => inc.id);
      if (idsToResolve.length > 0) {
        await TelemetryIncident.updateMany(
          { id: { $in: idsToResolve } },
          {
            $set: {
              status: "resolved",
              resolved_by: "system-upgrade-auto-resolve",
              resolved_at: now,
              resolution_note: `Auto-resolved after upgrade to v${appVersion}`,
            },
          }
        ).catch(() => {});
      }
    }

    // Fetch ONLY active (seen in last 72h) same-platform sibling seats under the same license
    const activeSeatCutoff = new Date(Date.now() - 72 * 3600 * 1000);
    const selfIsAndroid = isAndroidAppVersion(appVersion, platform);
    const [siblingSeats, openCrashCount24h, diagnosticRequest] = await Promise.all([
      LicenseSeat.find({
        license_id: identity.license.id,
        machine_id: { $ne: identity.seat.machine_id },
        last_seen_at: { $gte: activeSeatCutoff },
      })
        .select("last_seen_version")
        .lean(),
      TelemetryIncident.countDocuments({
        license_id: identity.license.id,
        machine_id: identity.seat.machine_id,
        status: { $in: ["open", "acknowledged"] },
        severity: { $in: ["critical", "error"] },
        category: { $in: CRASH_INCIDENT_CATEGORIES },
        last_seen_at: { $gte: new Date(Date.now() - 24 * 3600 * 1000) },
      }),
      findPendingDiagnosticRequest(identity.license.id, identity.seat.machine_id).catch(
        () => null
      ),
    ]);

    const siblingVersions = (siblingSeats as any[])
      .map((s) => String(s?.last_seen_version || "").trim())
      .filter((v) => v && v !== "unknown" && isAndroidAppVersion(v) === selfIsAndroid);

    const evaluation = evaluateTerminalHealth({
      app_version: appVersion,
      role: identity.seat.role,
      server_clock_skew_sec: clockSkewSec,
      free_disk_mb: freeDiskMb,
      sibling_versions: siblingVersions,
      open_crash_count_24h: openCrashCount24h,
      sync,
      backup,
      storage,
      performance,
      integrity,
    });

    await Promise.all([
      TerminalHealth.findOneAndUpdate(
        {
          license_id: identity.license.id,
          machine_id: identity.seat.machine_id,
        },
        {
          $set: {
            client_id: identity.client_id,
            client_name: identity.client_name,
            project_id: identity.project_id,
            pharmacy_name: identity.pharmacy_name,
            license_key: identity.license.license_key,
            seat_id: identity.seat.id,
            terminal_number: identity.seat.terminal_number,
            role: identity.seat.role,
            hostname,
            platform,
            app_version: appVersion,
            os_release: osRelease,
            last_heartbeat_at: now,
            server_clock_skew_sec: clockSkewSec,
            uptime_sec: uptimeSec,
            free_disk_mb: freeDiskMb,
            memory_mb: memoryMb,
            sync,
            backup,
            storage,
            performance: {
              ...performance,
              crash_count_24h: openCrashCount24h,
            },
            integrity,
            health_score: evaluation.health_score,
            risk_level: evaluation.risk_level,
            active_findings: evaluation.active_findings,
          },
        },
        { upsert: true, new: true }
      ),
      LicenseSeat.updateOne(
        { id: identity.seat.id },
        {
          $set: {
            last_seen_at: now,
            ...(appVersion && appVersion !== "unknown" ? { last_seen_version: appVersion } : {}),
            ...(hostname ? { hostname } : {}),
          },
        }
      ).catch(() => {}),
    ]);

    // Auto-create & email critical heartbeat findings (BACKUP_QUARANTINED, STORAGE_LOCKED, SYNC_CONFLICT, CLOCK_TAMPER_SEVERE)
    const criticalFindings = evaluation.active_findings.filter(
      (f) =>
        f.severity === "critical" &&
        ["BACKUP_QUARANTINED", "STORAGE_LOCKED", "SYNC_CONFLICT", "CLOCK_TAMPER_SEVERE"].includes(f.code)
    );
    for (const f of criticalFindings.slice(0, 2)) {
      try {
        const cat =
          f.code === "BACKUP_QUARANTINED"
            ? "backup_error"
            : f.code === "SYNC_CONFLICT"
              ? "sync_error"
              : f.code === "CLOCK_TAMPER_SEVERE"
                ? "data_integrity"
                : "storage_lock";
        const dedupKey = crypto
          .createHash("sha256")
          .update(`${identity.license.id}|${identity.seat.machine_id}|hb|${f.code}`)
          .digest("hex");
        const existingInc: any = await TelemetryIncident.findOne({ dedup_key: dedupKey }).lean();
        let incId: string;
        let isNew = false;
        let reopened = false;
        if (existingInc) {
          incId = existingInc.id;
          reopened = existingInc.status === "resolved";
          await TelemetryIncident.updateOne(
            { dedup_key: dedupKey },
            {
              $inc: { occurrence_count: 1 },
              $set: {
                last_seen_at: now,
                severity: "critical",
                error_message: f.detail,
                ...(reopened ? { status: "open", resolved_at: null } : {}),
              },
            }
          );
        } else {
          isNew = true;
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
            hostname,
            platform,
            app_version: appVersion,
            severity: "critical",
            category: cat,
            risk_code: f.code,
            route: "heartbeat",
            error_name: f.title,
            error_message: f.detail,
            fingerprint: `hb_${f.code}`,
            occurrence_count: 1,
            first_seen_at: now,
            last_seen_at: now,
            status: "open",
            metadata: { source: "heartbeat", risk_code: f.code },
          });
          incId = created.id;
        }
        await processCriticalIncidentAlert({
          incidentId: incId,
          isNewIncident: isNew,
          reopenedFromResolved: reopened,
        }).catch(() => {});
      } catch {
        // non-fatal
      }
    }

    return NextResponse.json(
      {
        ok: true,
        server_time: now.toISOString(),
        health_score: evaluation.health_score,
        risk_level: evaluation.risk_level,
        diagnostic_request: diagnosticRequest,
        signal_url: getPullSignalPublicUrl(),
      },
      { headers: TELEMETRY_CORS }
    );
  } catch (e: any) {
    console.error("[telemetry/heartbeat] Error:", e);
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: TELEMETRY_CORS }
    );
  }
}
