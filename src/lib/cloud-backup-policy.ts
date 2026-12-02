/**
 * Pure, dependency-free Cloud Backup Anomaly Detection & Tiered Retention Policy helpers.
 * Re-exported by `cloud-backup-retention.ts` and directly testable without database connections.
 */

export interface RetentionBackupRecord {
  id: string;
  client_id?: string;
  license_id?: string;
  object_key?: string;
  backup_type?: string;
  status?: string;
  verification_status?: string;
  size_bytes?: number;
  created_at?: Date | string;
  uploaded_at?: Date | string;
  pinned?: boolean;
  restore_active_until?: Date | string | null;
  manifest_summary?: {
    total_records?: number;
    products?: number;
    invoices?: number;
    purchases?: number;
    customers?: number;
    khata_payments?: number;
    snapshot_checksum?: string;
    authorized_reset?: boolean;
  };
}

export interface ServerBackupAnomalyResult {
  suspicious: boolean;
  flags: string[];
  reason: string | null;
}

export interface TieredRetentionPolicyConfig {
  backup_min_verified_retained: number;
  backup_daily_retained: number;
  backup_weekly_retained: number;
}

export interface TieredRetentionPlan {
  keep: Array<{ backup: RetentionBackupRecord; tier: "recent" | "daily" | "weekly" | "pinned" | "quarantined" }>;
  deleteList: RetentionBackupRecord[];
}

const MAX_QUARANTINED_RETAINED = 2;

/**
 * Pure server-side anomaly detector comparing an incoming backup against the pharmacy's
 * previous verified healthy backup and internal structural counts (Section 17).
 */
export function evaluateServerBackupAnomaly(params: {
  incomingSizeBytes: number;
  incomingManifest?: RetentionBackupRecord["manifest_summary"] | null;
  previousHealthy?: RetentionBackupRecord | null;
  shrinkThresholdPct?: number;
}): ServerBackupAnomalyResult {
  const { incomingSizeBytes, incomingManifest, previousHealthy, shrinkThresholdPct = 50 } = params;
  const flags: string[] = [];
  const reasons: string[] = [];

  const authorizedReset = Boolean(incomingManifest?.authorized_reset);
  const ratioFloor = Math.max(0.1, Math.min(0.8, 1 - shrinkThresholdPct / 100));

  // 1. Structural internal inconsistencies inside incoming manifest (even without prior baseline)
  if (incomingManifest) {
    if (
      typeof incomingManifest.products === "number" &&
      typeof incomingManifest.purchases === "number" &&
      incomingManifest.products === 0 &&
      incomingManifest.purchases >= 3
    ) {
      flags.push("products_empty_with_purchases");
      reasons.push(`Products count is 0 while ${incomingManifest.purchases} purchases exist.`);
    }
    if (
      typeof incomingManifest.invoices === "number" &&
      typeof incomingManifest.khata_payments === "number" &&
      incomingManifest.invoices === 0 &&
      incomingManifest.khata_payments >= 3
    ) {
      flags.push("invoices_empty_with_khata_payments");
      reasons.push(`Completed invoices count is 0 while ${incomingManifest.khata_payments} customer payments exist.`);
    }
  }

  // 2. Compare against previous verified healthy recovery point (unless authorized Fresh Start/Reset)
  if (previousHealthy && !authorizedReset) {
    const prevSize = Number(previousHealthy.size_bytes || 0);
    if (prevSize >= 100_000 && incomingSizeBytes < Math.floor(prevSize * ratioFloor)) {
      const dropPct = Math.round((1 - incomingSizeBytes / prevSize) * 100);
      flags.push("backup_size_sharp_drop");
      reasons.push(`Backup size dropped by ${dropPct}% (${prevSize} B -> ${incomingSizeBytes} B).`);
    }

    const prevM = previousHealthy.manifest_summary;
    if (incomingManifest && prevM) {
      if (typeof prevM.products === "number" && typeof incomingManifest.products === "number") {
        if (prevM.products >= 10 && incomingManifest.products === 0) {
          flags.push("products_wiped");
          reasons.push(`Products dropped from ${prevM.products} to 0.`);
        } else if (prevM.products >= 20 && incomingManifest.products < Math.floor(prevM.products * ratioFloor)) {
          flags.push("products_sharp_drop");
          reasons.push(`Products dropped sharply from ${prevM.products} to ${incomingManifest.products}.`);
        }
      }

      if (typeof prevM.invoices === "number" && typeof incomingManifest.invoices === "number") {
        if (prevM.invoices >= 5 && incomingManifest.invoices === 0) {
          flags.push("invoices_wiped");
          reasons.push(`Invoices dropped from ${prevM.invoices} to 0.`);
        } else if (prevM.invoices >= 20 && incomingManifest.invoices < Math.floor(prevM.invoices * ratioFloor)) {
          flags.push("invoices_sharp_drop");
          reasons.push(`Invoices dropped sharply from ${prevM.invoices} to ${incomingManifest.invoices}.`);
        }
      }

      if (
        typeof prevM.total_records === "number" &&
        typeof incomingManifest.total_records === "number" &&
        prevM.total_records >= 30 &&
        incomingManifest.total_records < Math.floor(prevM.total_records * ratioFloor)
      ) {
        flags.push("total_records_sharp_drop");
        reasons.push(`Total records dropped from ${prevM.total_records} to ${incomingManifest.total_records}.`);
      }
    }
  }

  return {
    suspicious: flags.length > 0,
    flags,
    reason:
      reasons.length > 0
        ? `Backup requires review: unexpected reduction in stored records (${reasons.join(" ")})`
        : null,
  };
}

function toUtcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function toIsoWeekKey(d: Date): string {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((copy.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Pure deterministic tiered retention planner (Section 19):
 * - Recent tier: `backup_min_verified_retained` newest verified healthy backups (default 5)
 * - Daily tier: up to `backup_daily_retained` distinct calendar days (default 7)
 * - Weekly tier: up to `backup_weekly_retained` distinct ISO weeks (default 4)
 * - Pinned / restore-locked backups are always kept.
 * - Quarantined backups are kept separately (max 2) and NEVER count toward or evict healthy backups.
 * - Size-collapse safeguard: never auto-deletes a healthy backup >= 2x larger than the newest verified backup.
 */
export function planTieredBackupRetention(
  backupsNewestFirst: RetentionBackupRecord[],
  config: TieredRetentionPolicyConfig,
  nowMs: number = Date.now()
): TieredRetentionPlan {
  const recentLimit = Math.max(2, config.backup_min_verified_retained || 5);
  const dailyLimit = Math.max(0, config.backup_daily_retained ?? 7);
  const weeklyLimit = Math.max(0, config.backup_weekly_retained ?? 4);

  const healthy = backupsNewestFirst.filter(
    (b) => b.verification_status !== "quarantined" && b.verification_status !== "rejected"
  );
  const quarantined = backupsNewestFirst.filter((b) => b.verification_status === "quarantined");

  const keep: TieredRetentionPlan["keep"] = [];
  const deleteList: RetentionBackupRecord[] = [];

  if (healthy.length < 2) {
    for (const b of healthy) {
      keep.push({ backup: b, tier: b.pinned ? "pinned" : "recent" });
    }
  } else {
    const newestHealthySize = Number(healthy[0]?.size_bytes || 0);
    const coveredDays = new Set<string>();
    const coveredWeeks = new Set<string>();
    let recentCount = 0;
    let dailyCount = 0;
    let weeklyCount = 0;

    for (const b of healthy) {
      const ts = new Date(b.uploaded_at || b.created_at || nowMs);
      const dayKey = toUtcDayKey(ts);
      const weekKey = toIsoWeekKey(ts);
      const isPinned = Boolean(b.pinned);
      const isRestoreActive = Boolean(b.restore_active_until && new Date(b.restore_active_until).getTime() > nowMs);

      if (isPinned || isRestoreActive) {
        keep.push({ backup: b, tier: "pinned" });
        coveredDays.add(dayKey);
        coveredWeeks.add(weekKey);
        continue;
      }

      if (recentCount < recentLimit) {
        recentCount++;
        keep.push({ backup: b, tier: "recent" });
        coveredDays.add(dayKey);
        coveredWeeks.add(weekKey);
        continue;
      }

      if (dailyCount < dailyLimit && !coveredDays.has(dayKey)) {
        dailyCount++;
        coveredDays.add(dayKey);
        coveredWeeks.add(weekKey);
        keep.push({ backup: b, tier: "daily" });
        continue;
      }

      if (weeklyCount < weeklyLimit && !coveredWeeks.has(weekKey)) {
        weeklyCount++;
        coveredWeeks.add(weekKey);
        keep.push({ backup: b, tier: "weekly" });
        continue;
      }

      const bSize = Number(b.size_bytes || 0);
      if (bSize >= 100_000 && newestHealthySize > 0 && bSize >= newestHealthySize * 2) {
        keep.push({ backup: b, tier: "pinned" });
        continue;
      }

      deleteList.push(b);
    }
  }

  let qKept = 0;
  for (const q of quarantined) {
    const isPinned = Boolean(q.pinned);
    const isRestoreActive = Boolean(q.restore_active_until && new Date(q.restore_active_until).getTime() > nowMs);
    if (isPinned || isRestoreActive || qKept < MAX_QUARANTINED_RETAINED) {
      qKept++;
      keep.push({ backup: q, tier: "quarantined" });
    } else {
      deleteList.push(q);
    }
  }

  return { keep, deleteList };
}
