import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import Client from "@/models/Client";
import Project from "@/models/Project";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import TerminalHealth, { type HealthFinding, type FleetRiskLevel } from "@/models/TerminalHealth";
import TelemetryIncident from "@/models/TelemetryIncident";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import {
  classifyVersionMismatchSeverity,
  isAndroidAppVersion,
  isBenignDiagnosticNoise,
  isGenuineCriticalIncident,
  CRASH_INCIDENT_CATEGORIES,
} from "@/lib/diagnostics/intelligence";

const ONLINE_THRESHOLD_MS = 2 * 3600 * 1000; // heartbeat runs every ~90m
const ACTIVE_SEAT_VERSION_WINDOW_MS = 72 * 3600 * 1000; // ignore retired/offline seats >72h old

export async function GET(req: NextRequest) {
  try {
    await requireAdminRequest(req);
    await connectToDatabase();

    const now = Date.now();
    const since24h = new Date(now - 24 * 3600 * 1000);

    const [clients, projects, licenses, seats, healthDocs, incidents, logRequests]: [
      any[],
      any[],
      any[],
      any[],
      any[],
      any[],
      any[],
    ] = await Promise.all([
      Client.find({}).select("id name contact_phone").lean(),
      Project.find({}).select("id name client_id").lean(),
      License.find({}).select("id license_key client_id project_id status seats").lean(),
      LicenseSeat.find({})
        .select("id license_id machine_id terminal_number role hostname last_seen_at last_seen_version location")
        .lean(),
      TerminalHealth.find({}).lean(),
      TelemetryIncident.find({})
        .sort({ last_seen_at: -1 })
        .limit(150)
        .lean(),
      DiagnosticLogRequest.find({})
        .sort({ requested_at: -1 })
        .limit(80)
        .lean(),
    ]);

    const clientById = new Map(clients.map((c) => [c.id, c]));
    const projectById = new Map(projects.map((p) => [p.id, p]));
    const licenseById = new Map(licenses.map((l) => [l.id, l]));
    const healthByKey = new Map(
      healthDocs.map((h) => [`${h.license_id}::${h.machine_id}`, h])
    );

    // Group ACTIVE (<=72h) seat versions per license + platform track (desktop vs android)
    // so Desktop v1.8.9 is NEVER flagged against Android v1.3.7-android or retired seats!
    const versionsByLicenseTrack = new Map<string, Set<string>>();
    for (const s of seats) {
      const h = healthByKey.get(`${s.license_id}::${s.machine_id}`);
      const lastSeenDate = h?.last_heartbeat_at || s.last_seen_at || null;
      const lastSeenMs = lastSeenDate ? new Date(lastSeenDate).getTime() : 0;
      if (!lastSeenMs || now - lastSeenMs > ACTIVE_SEAT_VERSION_WINDOW_MS) continue;
      const ver = String(h?.app_version || s.last_seen_version || "").trim();
      if (ver && ver !== "unknown") {
        const track = isAndroidAppVersion(ver, h?.platform) ? "android" : "desktop";
        const trackKey = `${s.license_id}::${track}`;
        if (!versionsByLicenseTrack.has(trackKey)) versionsByLicenseTrack.set(trackKey, new Set());
        versionsByLicenseTrack.get(trackKey)!.add(ver);
      }
    }

    // Open incidents per seat split accurately by real severity (WARNING never turns a seat red CRITICAL!)
    const openCriticalBySeat = new Map<string, number>();
    const openWarningBySeat = new Map<string, number>();
    for (const inc of incidents) {
      if (inc.status !== "open" && inc.status !== "acknowledged") continue;
      if (isBenignDiagnosticNoise(inc.error_name, inc.error_message, inc.metadata)) continue;
      const key = `${inc.license_id}::${inc.machine_id}`;
      const isRealCritical = isGenuineCriticalIncident(inc);
      if (isRealCritical) {
        openCriticalBySeat.set(key, (openCriticalBySeat.get(key) || 0) + 1);
      } else {
        openWarningBySeat.set(key, (openWarningBySeat.get(key) || 0) + 1);
      }
    }

    // Latest pending/uploaded log request per seat
    const latestReqBySeat = new Map<string, any>();
    for (const lr of logRequests) {
      const key = `${lr.license_id}::${lr.machine_id}`;
      if (!latestReqBySeat.has(key)) {
        latestReqBySeat.set(key, lr);
      }
    }

    const terminals = seats.map((s) => {
      const key = `${s.license_id}::${s.machine_id}`;
      const lic = licenseById.get(s.license_id);
      const client = lic?.client_id ? clientById.get(lic.client_id) : null;
      const project = lic?.project_id ? projectById.get(lic.project_id) : null;
      const h = healthByKey.get(key);
      const openCriticalCount = openCriticalBySeat.get(key) || 0;
      const openWarningCount = openWarningBySeat.get(key) || 0;
      const openIncCount = openCriticalCount + openWarningCount;
      const latestLogReq = latestReqBySeat.get(key) || null;

      const appVersion = String(h?.app_version || s.last_seen_version || "unknown");
      const seatIsAndroid = isAndroidAppVersion(appVersion, h?.platform);
      const seatTrack = seatIsAndroid ? "android" : "desktop";
      const lastSeenDate = h?.last_heartbeat_at || s.last_seen_at || null;
      const lastSeenMs = lastSeenDate ? new Date(lastSeenDate).getTime() : 0;
      const online = lastSeenMs > 0 && now - lastSeenMs <= ONLINE_THRESHOLD_MS;
      const isActiveRecently = lastSeenMs > 0 && now - lastSeenMs <= ACTIVE_SEAT_VERSION_WINDOW_MS;

      // Strip stale VERSION_MISMATCH and stale RECENT_CRASHES when no open critical crashes remain
      const findings: HealthFinding[] = Array.isArray(h?.active_findings)
        ? h.active_findings.filter(
            (f: HealthFinding) =>
              f.code !== "VERSION_MISMATCH" &&
              !(f.code === "RECENT_CRASHES" && openCriticalCount === 0)
          ).map((f: HealthFinding) =>
            f.code === "BACKUP_ERROR" && !/quarantin|corrupt|decrypt|enospc|disk full|drop/i.test(f.detail || "")
              ? { ...f, severity: "warning" as const }
              : f.code === "FBR_REJECTED" && !/\b([5-9]|\d{2,})\s+(live\s+)?fbr/i.test(f.title || "")
                ? { ...f, severity: "warning" as const }
                : f
          )
        : [];

      const trackVersions = versionsByLicenseTrack.get(`${s.license_id}::${seatTrack}`);
      if (isActiveRecently && trackVersions && trackVersions.size > 1) {
        const otherVersions = Array.from(trackVersions).filter((v) => v !== appVersion);
        if (otherVersions.length > 0) {
          const severity = classifyVersionMismatchSeverity(appVersion, otherVersions[0]);
          findings.push({
            code: "VERSION_MISMATCH",
            severity,
            category: "version",
            title: `${seatIsAndroid ? "Android" : "Desktop"} Multi-Seat Version Mismatch`,
            detail: `Active ${seatIsAndroid ? "Android" : "Desktop"} seats on this license are on mixed versions: ${Array.from(trackVersions)
              .map((v) => `v${v}`)
              .join(" vs ")}.`,
            recommended_action: "Update active seats of the same platform to the latest hot update.",
          });
        }
      }

      if (openCriticalCount > 0 && !findings.some((f) => f.code === "RECENT_CRASHES")) {
        findings.push({
          code: "OPEN_INCIDENTS",
          severity: "critical",
          category: "crash",
          title: `${openCriticalCount} Open Crash Issue${openCriticalCount > 1 ? "s" : ""}`,
          detail: "Unresolved critical crash reports are waiting in Crash Radar.",
          recommended_action: "Inspect Crash Radar tab for exact stack trace and log tail.",
        });
      } else if (openWarningCount > 0 && openCriticalCount === 0) {
        findings.push({
          code: "OPEN_WARNINGS",
          severity: "warning",
          category: "performance",
          title: `${openWarningCount} Warning / Setup Notice${openWarningCount > 1 ? "s" : ""}`,
          detail: "Non-crash warning(s) such as slow checkout or unconfigured printer.",
          recommended_action: "Review Crash & Error Radar tab and resolve after checking.",
        });
      }

      let riskLevel: FleetRiskLevel = "healthy";
      if (findings.some((f) => f.severity === "critical")) riskLevel = "critical";
      else if (findings.some((f) => f.severity === "suspicious")) riskLevel = "suspicious";
      else if (findings.some((f) => f.severity === "warning")) riskLevel = "warning";

      const healthScore =
        typeof h?.health_score === "number"
          ? openCriticalCount > 0
            ? Math.min(h.health_score, 65)
            : findings.length === 0
              ? 100
              : openWarningCount > 0 && findings.length === 1
                ? Math.max(h.health_score, 85)
                : h.health_score
          : findings.some((f) => f.severity === "critical")
            ? 75
            : findings.length > 0
              ? 90
              : 100;

      return {
        license_id: s.license_id,
        license_key: lic?.license_key || "",
        license_status: lic?.status || "active",
        license_seats: Number(lic?.seats || 1),
        client_id: lic?.client_id || null,
        client_name: client?.name || h?.client_name || "Unknown Client",
        client_phone: client?.contact_phone || null,
        pharmacy_name: h?.pharmacy_name || project?.name || client?.name || "Unnamed Pharmacy",
        seat_id: s.id,
        machine_id: s.machine_id,
        terminal_number: typeof s.terminal_number === "number" ? s.terminal_number : null,
        role: (s.role === "client" ? "client" : "main") as "main" | "client",
        hostname: h?.hostname || s.hostname || null,
        app_version: appVersion,
        platform: seatIsAndroid ? "android" : (h?.platform || "desktop"),
        os_release: h?.os_release || null,
        telemetry_connected: Boolean(h),
        online,
        last_seen_at: lastSeenDate ? new Date(lastSeenDate).toISOString() : null,
        server_clock_skew_sec: h?.server_clock_skew_sec ?? 0,
        free_disk_mb: h?.free_disk_mb ?? null,
        memory_mb: h?.memory_mb ?? null,
        sync: h?.sync ?? null,
        backup: h?.backup ?? null,
        storage: h?.storage ?? null,
        performance: h?.performance ?? null,
        integrity: h?.integrity ?? null,
        health_score: healthScore,
        risk_level: riskLevel,
        active_findings: findings,
        open_incidents_count: openIncCount,
        latest_log_request: latestLogReq
          ? {
              id: latestLogReq.id,
              status: latestLogReq.status,
              requested_at: latestLogReq.requested_at,
              uploaded_at: latestLogReq.uploaded_at,
              size_bytes: latestLogReq.size_bytes,
              error_line_count: latestLogReq.error_line_count,
            }
          : null,
      };
    });

    const riskWeight: Record<FleetRiskLevel, number> = {
      critical: 0,
      suspicious: 1,
      warning: 2,
      healthy: 3,
    };
    terminals.sort((a, b) => {
      const rw = riskWeight[a.risk_level] - riskWeight[b.risk_level];
      if (rw !== 0) return rw;
      if (a.health_score !== b.health_score) return a.health_score - b.health_score;
      return (b.last_seen_at || "").localeCompare(a.last_seen_at || "");
    });

    const openIncidents = incidents.filter(
      (i) =>
        (i.status === "open" || i.status === "acknowledged") &&
        !isBenignDiagnosticNoise(i.error_name, i.error_message, i.metadata)
    );
      const crashes24h = openIncidents.filter(
      (i) =>
        new Date(i.last_seen_at) >= since24h &&
        isGenuineCriticalIncident(i) &&
        (CRASH_INCIDENT_CATEGORIES as readonly string[]).includes(i.category)
    );

    const kpis = {
      total_terminals: terminals.length,
      telemetry_reporting_terminals: terminals.filter((t) => t.telemetry_connected).length,
      online_terminals: terminals.filter((t) => t.online).length,
      healthy_terminals: terminals.filter((t) => t.risk_level === "healthy").length,
      warning_terminals: terminals.filter((t) => t.risk_level === "warning").length,
      critical_terminals: terminals.filter((t) => t.risk_level === "critical").length,
      suspicious_terminals: terminals.filter((t) => t.risk_level === "suspicious").length,
      open_incidents: openIncidents.length,
      crashes_24h: crashes24h.reduce((s, i) => s + (Number(i.occurrence_count) || 1), 0),
      pending_log_requests: logRequests.filter(
        (r) => r.status === "pending" || r.status === "uploading"
      ).length,
      uploaded_log_bundles: logRequests.filter((r) => r.status === "uploaded").length,
    };

    // Flatten fleet-wide intelligence findings for the Intelligence Report tab
    const intelligenceFindings = terminals.flatMap((t) =>
      t.active_findings.map((f) => ({
        ...f,
        pharmacy_name: t.pharmacy_name,
        client_name: t.client_name,
        license_id: t.license_id,
        license_key: t.license_key,
        machine_id: t.machine_id,
        role: t.role,
        terminal_number: t.terminal_number,
        hostname: t.hostname,
        app_version: t.app_version,
        last_seen_at: t.last_seen_at,
      }))
    );

    return NextResponse.json({
      ok: true,
      generated_at: new Date().toISOString(),
      kpis,
      terminals,
      incidents,
      log_requests: logRequests,
      intelligence_findings: intelligenceFindings,
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/overview] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load fleet diagnostics" },
      { status: 500 }
    );
  }
}
