import type { FleetRiskLevel, HealthFinding } from "@/models/TerminalHealth";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { deleteR2Object } from "@/lib/r2";

export interface RawHeartbeatEvaluationInput {
  app_version: string;
  role: "main" | "client";
  server_clock_skew_sec: number;
  free_disk_mb: number | null;
  sibling_versions?: string[];
  open_crash_count_24h?: number;
  sync: {
    mode: string;
    connected: boolean;
    peers: number;
    health_state: string;
    pending_count: number;
    review_count: number;
    quarantined_count: number;
    main_app_version: string | null;
    last_error: string | null;
  };
  backup: {
    local_status: string | null;
    last_local_backup_at: string | null;
    cloud_status: string | null;
    last_cloud_backup_at: string | null;
    last_error: string | null;
    low_disk: boolean;
  };
  storage: {
    healthy: boolean;
    safe_mode: boolean;
    locked_collections: string[];
    critical_warnings_count: number;
    pending_journal_count: number;
  };
  performance: {
    avg_checkout_ms: number | null;
    max_checkout_ms: number | null;
    slow_checkout_count: number;
    print_count: number;
    slow_print_count: number;
    failed_print_count: number;
    crash_count_24h: number;
  };
  integrity: {
    products_count: number;
    negative_stock_count: number;
    invoices_24h: number;
    unresolved_cash_overrides: number;
    cash_override_shortfall_total: number;
    stock_losses_24h: number;
    manual_adjustments_24h: number;
    fbr_pending: number;
    fbr_rejected: number;
  };
}

function hoursSince(iso: string | null | undefined, referenceNowMs: number = Date.now()): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return (referenceNowMs - ms) / 3600_000;
}

export function isAndroidAppVersion(version: string | null | undefined, platform?: string | null): boolean {
  const v = String(version || "").trim().toLowerCase();
  const p = String(platform || "").trim().toLowerCase();
  return v.includes("android") || p.includes("android");
}

function parseSemverTuple(version: string): [number, number, number] | null {
  const m = String(version || "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isBenignDiagnosticNoise(
  errorName: string | null | undefined,
  errorMessage: string | null | undefined,
  metadata?: any
): boolean {
  const combined = `${errorName || ""} ${errorMessage || ""} ${JSON.stringify(metadata || {})}`.toLowerCase();
  return (
    combined.includes("did-fail-load (-3)") ||
    (combined.includes("did-fail-load") && combined.includes('"code":-3')) ||
    combined.includes("about:srcdoc") ||
    combined.includes("err_aborted")
  );
}

export function isNewerSemver(newer: string | null | undefined, older: string | null | undefined): boolean {
  const a = parseSemverTuple(String(newer || ""));
  const b = parseSemverTuple(String(older || ""));
  if (!a || !b) return false;
  if (a[0] !== b[0]) return a[0] > b[0];
  if (a[1] !== b[1]) return a[1] > b[1];
  return a[2] > b[2];
}

export const CRASH_INCIDENT_CATEGORIES = ["react_crash", "electron_fatal", "unhandled_error"] as const;

const GENUINE_CRITICAL_TEXT_RE =
  /(corrupt|decrypt|safe mode|wal|quarantin|enospc|disk full|no space left|overwrite|record drop|dropped sharply|duplicate invoice|duplicate live invoice|batch.*drift|batches\.qty|schema.*reject|atomic.*fail|write fail|invariant|data loss|renderprocessgone|uncaughtexception|unhandledrejection|typeerror|referenceerror)/i;

export function isClientBlankNameStubIncident(input: {
  role?: string | null;
  error_name?: string | null;
  metadata?: Record<string, any> | null;
}): boolean {
  if (String(input.role || "") !== "client") return false;
  if (!/corruptproductnumbers/i.test(String(input.error_name || ""))) return false;
  const samples = Array.isArray(input.metadata?.samples) ? input.metadata!.samples : [];
  return (
    samples.length > 0 &&
    samples.every((s: unknown) => typeof s === "string" && /^[^:]+:\s*$/.test(s.trim()))
  );
}

export function isAuditWarningOnlyIncident(input: {
  role?: string | null;
  risk_code?: string | null;
  error_name?: string | null;
  error_message?: string | null;
  metadata?: Record<string, any> | null;
}): boolean {
  const rc = String(input.risk_code || "");
  const name = String(input.error_name || "");
  const msg = String(input.error_message || "");
  if (rc === "BATCH_STOCK_DRIFT" || /batchstockinvariantdrift/i.test(name)) return true;
  if (isClientBlankNameStubIncident({ role: input.role, error_name: name, metadata: input.metadata })) {
    return true;
  }
  if (/receipt printer is not configured|printer is not configured/i.test(msg)) return true;
  return false;
}

/**
 * Single source of truth determining whether a telemetry incident is genuinely CRITICAL
 * (worthy of turning a terminal red CRITICAL and sending an Admin SMTP email alert).
 * Benign aborts, missing printer setup, pre-existing batch drift audits, blank-name client stubs,
 * slow UI dialogs, and single transient warnings return FALSE here.
 */
export function isGenuineCriticalIncident(input: {
  role?: string | null;
  severity?: string | null;
  category?: string | null;
  error_name?: string | null;
  error_message?: string | null;
  risk_code?: string | null;
  metadata?: Record<string, any> | null;
}): boolean {
  if (isBenignDiagnosticNoise(input.error_name, input.error_message, input.metadata)) {
    return false;
  }
  const msg = `${input.error_name || ""} ${input.error_message || ""}`;
  if (/receipt printer is not configured|printer is not configured|slowcheckout|slowprintspooler/i.test(msg)) {
    return false;
  }
  if (isAuditWarningOnlyIncident(input)) {
    return false;
  }

  const cat = String(input.category || "");
  const sev = String(input.severity || "");
  if (sev === "warning") return false;

  if (cat === "data_integrity" || cat === "storage_lock") return true;
  if (cat === "react_crash" || cat === "electron_fatal") return true;
  if (cat === "unhandled_error" && sev === "critical") return true;
  if (cat === "backup_error" && /quarantin|corrupt|decrypt|enospc|disk full|record drop/i.test(msg)) {
    return true;
  }
  if (
    cat === "sync_error" &&
    (Number(input.metadata?.quarantinedCount || 0) > 0 ||
      Number(input.metadata?.reviewCount || 0) > 0 ||
      /quarantin|conflict|diverg|collision|overwrite|corrupt|schema.*reject|atomic.*fail/i.test(msg))
  ) {
    return true;
  }
  if (input.risk_code && sev === "critical") return true;
  if (sev === "critical" && GENUINE_CRITICAL_TEXT_RE.test(msg)) return true;

  return false;
}

export function classifyVersionMismatchSeverity(
  _versionA: string,
  _versionB: string
): "warning" {
  // Hot-update rollout lag between seats is an operational warning — never a red Critical crash alarm.
  return "warning";
}

/**
 * Deterministic Fleet Health & Suspicious Activity Rules Engine.
 * Zero AI token cost, zero side effects, sub-millisecond execution.
 */
export function evaluateTerminalHealth(input: RawHeartbeatEvaluationInput): {
  health_score: number;
  risk_level: FleetRiskLevel;
  active_findings: HealthFinding[];
} {
  const findings: HealthFinding[] = [];
  let score = 100;

  // ── 1. Crashes (Critical) ────────────────────────────────────────────────
  const crashes = Math.max(
    Number(input.performance.crash_count_24h || 0),
    Number(input.open_crash_count_24h || 0)
  );
  if (crashes > 0) {
    score -= Math.min(40, 20 + crashes * 5);
    findings.push({
      code: "RECENT_CRASHES",
      severity: "critical",
      category: "crash",
      title: `${crashes} Crash${crashes > 1 ? "es" : ""} in Last 24h`,
      detail: `Terminal reported ${crashes} unhandled crash/ErrorBoundary event(s) within 24 hours on v${input.app_version}.`,
      recommended_action: "Open Crash Radar to inspect exact stack trace & log lines, or pull full logs.",
    });
  }

  // ── 2. Storage Locks / Data Protection Safe Mode (Critical) ──────────────
  if (input.storage.safe_mode || !input.storage.healthy || input.storage.locked_collections.length > 0) {
    score -= 40;
    const lockedStr = input.storage.locked_collections.length
      ? input.storage.locked_collections.join(", ")
      : "storage health degraded";
    findings.push({
      code: "STORAGE_LOCKED",
      severity: "critical",
      category: "storage",
      title: "Data Protection Lock / Safe Mode Active",
      detail: `Affected: ${lockedStr}. Critical warnings: ${input.storage.critical_warnings_count}.`,
      recommended_action: "Pull full logs immediately and verify local backup recovery points before restarting.",
    });
  }

  // ── 3. Main ↔ Client Version Mismatch (Same-Platform Active Seats Only) ──
  // Never compare Desktop POS versions (e.g. v1.8.9) against Android Mobile POS (v1.3.7-android).
  const cleanSelfVer = String(input.app_version || "").trim();
  const selfIsAndroid = isAndroidAppVersion(cleanSelfVer);
  const cleanMainVer = String(input.sync.main_app_version || "").trim();
  const mainSamePlatform =
    Boolean(cleanMainVer) && isAndroidAppVersion(cleanMainVer) === selfIsAndroid;
  const mismatchPeers = (input.sibling_versions || []).filter(
    (v) =>
      v &&
      cleanSelfVer &&
      v !== cleanSelfVer &&
      isAndroidAppVersion(v) === selfIsAndroid
  );
  if (
    (input.role === "client" && mainSamePlatform && cleanSelfVer && cleanMainVer !== cleanSelfVer) ||
    mismatchPeers.length > 0
  ) {
    const compareTarget =
      input.role === "client" && mainSamePlatform && cleanMainVer !== cleanSelfVer
        ? cleanMainVer
        : mismatchPeers[0];
    const mismatchSeverity = classifyVersionMismatchSeverity(cleanSelfVer, compareTarget);
    score -= 8;
    findings.push({
      code: "VERSION_MISMATCH",
      severity: mismatchSeverity,
      category: "version",
      title: "Desktop Multi-Seat Version Mismatch",
      detail:
        input.role === "client" && mainSamePlatform && cleanMainVer !== cleanSelfVer
          ? `Client PC is running v${cleanSelfVer} while Main PC is on v${cleanMainVer}.`
          : `Active ${selfIsAndroid ? "Android" : "Desktop"} seats under this license are on different versions (this seat: v${cleanSelfVer}, peer: v${mismatchPeers.join(", v")}).`,
      recommended_action: "Update all Desktop seats of this pharmacy to the same hot update version.",
    });
  }

  // ── 4. Sync Conflicts / Stuck Outbox (Critical / Warning) ────────────────
  const conflicts =
    Number(input.sync.review_count || 0) + Number(input.sync.quarantined_count || 0);
  if (input.sync.health_state === "action_required" || conflicts > 0) {
    score -= 25;
    findings.push({
      code: "SYNC_CONFLICT",
      severity: "critical",
      category: "sync",
      title: `Sync Action Required (${conflicts} conflict item${conflicts === 1 ? "" : "s"})`,
      detail: `Sync state: ${input.sync.health_state}. Pending: ${input.sync.pending_count}, Review: ${input.sync.review_count}, Quarantined: ${input.sync.quarantined_count}.`,
      recommended_action: "Pull logs from both Main and Client seats and resolve pending sync review items.",
    });
  } else if (Number(input.sync.pending_count || 0) >= 5) {
    score -= 12;
    findings.push({
      code: "SYNC_OUTBOX_BACKLOG",
      severity: "warning",
      category: "sync",
      title: `Sync Outbox Backlog (${input.sync.pending_count} waiting)`,
      detail: `${input.sync.pending_count} offline operations are still waiting to sync with Main PC.`,
      recommended_action: "Verify LAN connectivity between Client PC and Main PC.",
    });
  }

  // ── 5. Backup Health (Main Seat Only — Critical / Warning) ───────────────
  if (input.role === "main") {
    // Backup timestamps are stamped using the POS PC's local clock; adjust reference `now`
    // when severe clock skew exists so wrong Windows dates flag CLOCK_SKEW instead of a fake stale backup.
    const skewSec = Number(input.server_clock_skew_sec || 0);
    const localRefNowMs = Math.abs(skewSec) > 600 ? Date.now() + skewSec * 1000 : Date.now();
    const localAgeH = hoursSince(input.backup.last_local_backup_at, localRefNowMs);
    const cloudAgeH = hoursSince(input.backup.last_cloud_backup_at, localRefNowMs);
    const backupIsSevere =
      input.backup.local_status === "quarantined" ||
      input.backup.cloud_status === "quarantined" ||
      /quarantin|corrupt|decrypt|enospc|disk full|drop/i.test(String(input.backup.last_error || ""));
    if (
      input.backup.local_status === "error" ||
      input.backup.local_status === "quarantined" ||
      input.backup.cloud_status === "error" ||
      input.backup.cloud_status === "quarantined"
    ) {
      score -= backupIsSevere ? 25 : 10;
      findings.push({
        code: backupIsSevere ? "BACKUP_QUARANTINED" : "BACKUP_ERROR",
        severity: backupIsSevere ? "critical" : "warning",
        category: "backup",
        title: backupIsSevere ? "Backup Quarantined / Corrupt Risk" : "Backup Upload Retry Needed",
        detail: `Local: ${input.backup.local_status || "unknown"}, Cloud: ${input.backup.cloud_status || "unknown"}${input.backup.last_error ? ` — ${input.backup.last_error}` : ""}.`,
        recommended_action: "Pull logs to inspect backup error and verify disk space / internet access.",
      });
    } else if (
      (localAgeH !== null && localAgeH > 48) ||
      (cloudAgeH !== null && cloudAgeH > 72)
    ) {
      score -= 12;
      findings.push({
        code: "BACKUP_STALE",
        severity: "warning",
        category: "backup",
        title: "Stale Backup (>48h Old)",
        detail: `Last local backup: ${localAgeH !== null ? `${Math.round(localAgeH)}h ago` : "never"}, Last cloud backup: ${cloudAgeH !== null ? `${Math.round(cloudAgeH)}h ago` : "never"}.`,
        recommended_action: "Check backup schedule and internet availability on Main PC.",
      });
    }
  }

  // ── 6. Low Disk & System Clock Skew (Warning) ────────────────────────────
  if (input.backup.low_disk || (input.free_disk_mb !== null && input.free_disk_mb < 500)) {
    score -= 15;
    findings.push({
      code: "LOW_DISK_SPACE",
      severity: "warning",
      category: "storage",
      title: "Low Disk Space on Terminal",
      detail: `Only ${input.free_disk_mb ?? "<500"} MB free disk space remaining. Backups and writes may fail.`,
      recommended_action: "Ask pharmacy owner to free up disk space on the POS drive.",
    });
  }

  const absSkewSec = Math.abs(Number(input.server_clock_skew_sec || 0));
  if (absSkewSec >= 43200) {
    const skewHours = Math.round(absSkewSec / 3600);
    score -= 25;
    findings.push({
      code: "CLOCK_TAMPER_SEVERE",
      severity: "critical",
      category: "security",
      title: `Severe PC Clock Skew (~${skewHours >= 48 ? `${Math.round(skewHours / 24)} days` : `${skewHours}h`} off)`,
      detail: `PC clock differs from server time by ${input.server_clock_skew_sec > 0 ? "+" : "-"}${skewHours}h. Financial invoice dates, daily closing, and sync ordering are at high risk.`,
      recommended_action: "Enable Windows Automatic Time Sync on this PC immediately and verify no deliberate backdating.",
    });
  } else if (absSkewSec > 600) {
    const skewMin = Math.round(absSkewSec / 60);
    score -= 10;
    findings.push({
      code: "CLOCK_SKEW",
      severity: "suspicious",
      category: "security",
      title: `System Clock Off by ~${skewMin} Minutes`,
      detail: `PC clock differs from server time by ${input.server_clock_skew_sec > 0 ? "+" : "-"}${skewMin} min. Can distort invoice timestamps, daily closing, and sync ordering.`,
      recommended_action: "Enable Windows Automatic Time Sync on this PC and confirm no deliberate backdating.",
    });
  }

  // ── 7. Performance: Slow Checkout & Slow/Failed Printing (Warning) ───────
  if (
    (input.performance.avg_checkout_ms !== null && input.performance.avg_checkout_ms >= 3000) ||
    input.performance.slow_checkout_count >= 2
  ) {
    score -= 15;
    findings.push({
      code: "SLOW_CHECKOUT",
      severity: "warning",
      category: "performance",
      title: "Slow Billing / Checkout Freeze Detected",
      detail: `Avg checkout: ${input.performance.avg_checkout_ms ?? "?"}ms, Max: ${input.performance.max_checkout_ms ?? "?"}ms, Slow checkouts (>4.5s): ${input.performance.slow_checkout_count}.`,
      recommended_action: "Pull logs to inspect printer spooler, disk IO, or background task contention.",
    });
  }

  if (input.performance.failed_print_count >= 2 || input.performance.slow_print_count >= 2) {
    score -= 12;
    findings.push({
      code: "PRINT_DEGRADED",
      severity: "warning",
      category: "performance",
      title: "Receipt Printing Failures / Slow Spooler",
      detail: `Failed prints: ${input.performance.failed_print_count}, Slow prints (>6s): ${input.performance.slow_print_count} out of ${input.performance.print_count}.`,
      recommended_action: "Inspect thermal printer driver/USB port and pull logs for exact print errors.",
    });
  }

  // ── 8. FBR Compliance Queue (Critical only on repeated live failures) ────
  if (input.integrity.fbr_rejected >= 5) {
    score -= 18;
    findings.push({
      code: "FBR_REJECTED",
      severity: "critical",
      category: "fbr",
      title: `${input.integrity.fbr_rejected} Live FBR Invoices Rejected`,
      detail: `Pending FBR queue: ${input.integrity.fbr_pending}, Rejected: ${input.integrity.fbr_rejected}.`,
      recommended_action: "Inspect FBR production token/HS codes and pull logs for exact FBR API rejection code.",
    });
  } else if (input.integrity.fbr_rejected > 0) {
    score -= 8;
    findings.push({
      code: "FBR_REJECTED",
      severity: "warning",
      category: "fbr",
      title: `${input.integrity.fbr_rejected} FBR Invoice(s) Rejected`,
      detail: `Pending FBR queue: ${input.integrity.fbr_pending}, Rejected: ${input.integrity.fbr_rejected}. Check item HS code / tax profile.`,
      recommended_action: "Open FBR settings on Main PC to review rejected invoice error details.",
    });
  } else if (input.integrity.fbr_pending >= 10) {
    score -= 8;
    findings.push({
      code: "FBR_QUEUE_BACKLOG",
      severity: "warning",
      category: "fbr",
      title: `${input.integrity.fbr_pending} FBR Invoices Pending`,
      detail: "Pending fiscal submissions are piling up in the FBR outbox.",
      recommended_action: "Verify FBR token and connectivity on Main PC.",
    });
  }

  // ── 9. Suspicious Activity & Financial Integrity Signals (Suspicious) ────
  if (
    input.integrity.unresolved_cash_overrides >= 3 ||
    input.integrity.cash_override_shortfall_total >= 5000
  ) {
    score -= 12;
    findings.push({
      code: "CASH_OVERRIDE_SPIKE",
      severity: "suspicious",
      category: "security",
      title: `Cash Payment Overrides (${input.integrity.unresolved_cash_overrides}) — Review`,
      detail: `${input.integrity.unresolved_cash_overrides} unresolved "Pay Anyway" till override(s) totaling Rs ${Math.round(input.integrity.cash_override_shortfall_total).toLocaleString()}. Usually happens when supplier/expense cash is paid without Opening Cash Capital — NOT a record corruption bug.`,
      recommended_action: "Ask pharmacy owner to confirm cash custody / add Opening Cash Capital in Cashbook if needed.",
    });
  }

  if (input.integrity.negative_stock_count > 0) {
    score -= 15;
    findings.push({
      code: "NEGATIVE_STOCK_DETECTED",
      severity: "suspicious",
      category: "security",
      title: `${input.integrity.negative_stock_count} Item(s) with Negative Stock`,
      detail: "One or more products have negative stock balance, indicating sync divergence or unrecorded purchase.",
      recommended_action: "Pull logs and inspect item movement history on Main PC.",
    });
  }

  if (input.integrity.stock_losses_24h >= 5) {
    score -= 10;
    findings.push({
      code: "HIGH_STOCK_LOSS_ACTIVITY",
      severity: "suspicious",
      category: "security",
      title: `Unusual Damage/Loss Entries (${input.integrity.stock_losses_24h} in 24h)`,
      detail: `${input.integrity.stock_losses_24h} stock write-off/damage records created in the last 24 hours.`,
      recommended_action: "Review Damage & Expiry register with pharmacy owner.",
    });
  }

  if (input.integrity.manual_adjustments_24h >= 10) {
    score -= 10;
    findings.push({
      code: "EXCESSIVE_MANUAL_ADJUSTMENTS",
      severity: "suspicious",
      category: "security",
      title: `Excessive Manual Stock Adjustments (${input.integrity.manual_adjustments_24h} in 24h)`,
      detail: `${input.integrity.manual_adjustments_24h} manual stock adjustments performed within 24 hours.`,
      recommended_action: "Audit stock adjustment history for potential unbilled stock removal.",
    });
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let riskLevel: FleetRiskLevel = "healthy";
  if (findings.some((f) => f.severity === "critical")) {
    riskLevel = "critical";
  } else if (findings.some((f) => f.severity === "suspicious")) {
    riskLevel = "suspicious";
  } else if (findings.some((f) => f.severity === "warning")) {
    riskLevel = "warning";
  }

  return {
    health_score: finalScore,
    risk_level: riskLevel,
    active_findings: findings,
  };
}

/**
 * Deletes expired diagnostic log bundles (>14 days) from Cloudflare R2
 * and marks stale >48h pending requests as expired.
 * Hooked into existing daily `runScheduledStorageMaintenance()` — 0 new Vercel crons!
 */
export async function recomputeTerminalHealthState(params: {
  TerminalHealthModel: any;
  TelemetryIncidentModel: any;
  LicenseSeatModel: any;
  license_id: string;
  machine_id: string;
}): Promise<void> {
  const doc: any = await params.TerminalHealthModel.findOne({
    license_id: params.license_id,
    machine_id: params.machine_id,
  });
  if (!doc) return;

  const since24h = new Date(Date.now() - 24 * 3600 * 1000);
  const activeSeatCutoff = new Date(Date.now() - 72 * 3600 * 1000);
  const selfIsAndroid = isAndroidAppVersion(doc.app_version, doc.platform);

  const [siblingSeats, openCrashCount24h] = await Promise.all([
    params.LicenseSeatModel.find({
      license_id: params.license_id,
      machine_id: { $ne: params.machine_id },
      last_seen_at: { $gte: activeSeatCutoff },
    })
      .select("last_seen_version")
      .lean(),
    params.TelemetryIncidentModel.countDocuments({
      license_id: params.license_id,
      machine_id: params.machine_id,
      status: { $in: ["open", "acknowledged"] },
      severity: { $in: ["critical", "error"] },
      category: { $in: CRASH_INCIDENT_CATEGORIES },
      last_seen_at: { $gte: since24h },
    }),
  ]);

  const siblingVersions = (siblingSeats as any[])
    .map((s) => String(s?.last_seen_version || "").trim())
    .filter((v) => v && v !== "unknown" && isAndroidAppVersion(v) === selfIsAndroid);

  const evalRes = evaluateTerminalHealth({
    app_version: doc.app_version || "unknown",
    role: doc.role === "client" ? "client" : "main",
    server_clock_skew_sec: doc.server_clock_skew_sec || 0,
    free_disk_mb: doc.free_disk_mb ?? null,
    sibling_versions: siblingVersions,
    open_crash_count_24h: openCrashCount24h,
    sync: doc.sync || { mode: "idle", connected: false, peers: 0, health_state: "connected_verified", pending_count: 0, review_count: 0, quarantined_count: 0, main_app_version: null, last_error: null },
    backup: doc.backup || { local_status: null, last_local_backup_at: null, cloud_status: null, last_cloud_backup_at: null, last_error: null, low_disk: false },
    storage: doc.storage || { healthy: true, safe_mode: false, locked_collections: [], critical_warnings_count: 0, pending_journal_count: 0 },
    performance: { ...(doc.performance || {}), crash_count_24h: openCrashCount24h },
    integrity: doc.integrity || { products_count: 0, negative_stock_count: 0, invoices_24h: 0, unresolved_cash_overrides: 0, cash_override_shortfall_total: 0, stock_losses_24h: 0, manual_adjustments_24h: 0, fbr_pending: 0, fbr_rejected: 0 },
  });

  doc.performance = { ...(doc.performance?.toObject ? doc.performance.toObject() : doc.performance || {}), crash_count_24h: openCrashCount24h };
  doc.health_score = evalRes.health_score;
  doc.risk_level = evalRes.risk_level;
  doc.active_findings = evalRes.active_findings;
  await doc.save();
}

export async function cleanupExpiredDiagnosticBundles(): Promise<{
  expiredPending: number;
  deletedR2Objects: number;
  failedDeletes: number;
}> {
  const now = new Date();
  const stalePendingCutoff = new Date(now.getTime() - 48 * 3600 * 1000);

  const expireRes = await DiagnosticLogRequest.updateMany(
    { status: "pending", requested_at: { $lt: stalePendingCutoff } },
    { $set: { status: "expired" } }
  );

  const expiredUploads: any[] = await DiagnosticLogRequest.find({
    status: "uploaded",
    r2_key: { $ne: null },
    r2_deleted_at: null,
    expires_at: { $lt: now },
  })
    .limit(200)
    .lean();

  let deletedR2Objects = 0;
  let failedDeletes = 0;

  for (const doc of expiredUploads) {
    try {
      await deleteR2Object(doc.r2_key);
      await DiagnosticLogRequest.updateOne(
        { id: doc.id },
        { $set: { status: "expired", r2_deleted_at: new Date() } }
      );
      deletedR2Objects++;
    } catch {
      failedDeletes++;
    }
  }

  return {
    expiredPending: expireRes.modifiedCount || 0,
    deletedR2Objects,
    failedDeletes,
  };
}
