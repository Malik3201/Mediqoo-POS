import connectToDatabase from "@/lib/db";
import CloudBackup from "@/models/CloudBackup";
import AuditLog from "@/models/AuditLog";
import { S3Client, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getStorageConfig } from "@/lib/storage/config";
import {
  evaluateServerBackupAnomaly,
  planTieredBackupRetention,
  type RetentionBackupRecord,
  type ServerBackupAnomalyResult,
  type TieredRetentionPlan,
} from "@/lib/cloud-backup-policy";

export {
  evaluateServerBackupAnomaly,
  planTieredBackupRetention,
  type RetentionBackupRecord,
  type ServerBackupAnomalyResult,
  type TieredRetentionPlan,
};

const MIN_VALID_BACKUP_BYTES = 64;

function getS3Client(): S3Client | null {
  if (!process.env.R2_ENDPOINT || !process.env.R2_BUCKET_NAME) {
    return null;
  }
  return new S3Client({
    region: "auto",
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
    },
  });
}

async function verifyObjectInR2(s3: S3Client, bucket: string, key: string): Promise<boolean> {
  try {
    const res = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return (res.ContentLength || 0) >= MIN_VALID_BACKUP_BYTES;
  } catch {
    return false;
  }
}

/**
 * Enforces tiered cloud backup retention for a specific license (5 recent + 7 daily + 4 weekly).
 * Independently verifies R2 objects before permitting any deletion, protects pinned/restore-active
 * backups, and guarantees quarantined snapshots NEVER evict verified healthy recovery points.
 */
export async function enforceBackupRetention(
  licenseId: string,
  existingS3?: S3Client | null
): Promise<{ kept: number; deleted: number; errors: number }> {
  await connectToDatabase();
  const config = await getStorageConfig();

  const backups = (await CloudBackup.find({
    license_id: licenseId,
    status: "uploaded",
  })
    .sort({ uploaded_at: -1, created_at: -1 })
    .lean()) as unknown as RetentionBackupRecord[];

  if (backups.length <= 2) {
    return { kept: backups.length, deleted: 0, errors: 0 };
  }

  const s3 = existingS3 || getS3Client();
  const bucketName = process.env.R2_BUCKET_NAME;
  if (!s3 || !bucketName) {
    return { kept: backups.length, deleted: 0, errors: 0 };
  }

  const healthyCandidates = backups.filter(
    (b) => b.verification_status !== "quarantined" && b.verification_status !== "rejected"
  );
  let r2VerifiedHealthyCount = 0;
  for (const b of healthyCandidates) {
    if (b.object_key && (await verifyObjectInR2(s3, bucketName, b.object_key))) {
      r2VerifiedHealthyCount++;
      if (r2VerifiedHealthyCount >= 2) break;
    }
  }
  if (r2VerifiedHealthyCount < 2) {
    return { kept: backups.length, deleted: 0, errors: 0 };
  }

  const plan = planTieredBackupRetention(backups, config, Date.now());

  for (const entry of plan.keep) {
    if ((entry.backup as any).retention_tier !== entry.tier) {
      await CloudBackup.updateOne(
        { id: entry.backup.id },
        { $set: { retention_tier: entry.tier } }
      ).catch(() => {});
    }
  }

  let deletedCount = 0;
  let errorCount = 0;

  for (const oldBackup of plan.deleteList) {
    try {
      if (oldBackup.object_key) {
        try {
          await s3.send(
            new DeleteObjectCommand({
              Bucket: bucketName,
              Key: oldBackup.object_key,
            })
          );
        } catch (s3Err: any) {
          console.warn(
            `Failed to delete R2 storage object for backup ${oldBackup.id} (${oldBackup.object_key}):`,
            s3Err?.message || s3Err
          );
          errorCount++;
          continue;
        }
      }

      await CloudBackup.updateOne(
        { id: oldBackup.id },
        {
          $set: {
            status: "deleted",
            deleted_at: new Date(),
          },
        }
      );

      try {
        await AuditLog.create({
          action: "cloud_backup_retention_deleted",
          entity_type: "cloud_backup",
          entity_id: oldBackup.id,
          metadata: {
            license_id: licenseId,
            client_id: oldBackup.client_id,
            object_key: oldBackup.object_key,
            size_bytes: oldBackup.size_bytes,
            created_at: oldBackup.created_at,
            uploaded_at: oldBackup.uploaded_at,
            reason: `Tiered retention policy enforced (${plan.keep.length} recovery points kept)`,
          },
        });
      } catch (auditErr) {
        console.warn("AuditLog creation failed for retention deletion:", auditErr);
      }

      deletedCount++;
    } catch (e: any) {
      console.error(`Error deleting old backup ${oldBackup.id}:`, e);
      errorCount++;
    }
  }

  try {
    const staleCutoff = new Date(Date.now() - config.backup_abandoned_upload_hours * 3600_000);
    await CloudBackup.updateMany(
      {
        license_id: licenseId,
        status: "pending_upload",
        created_at: { $lt: staleCutoff },
      },
      {
        $set: {
          status: "failed",
          failure_reason: "Upload session expired before completion",
        },
      }
    );
  } catch {}

  return {
    kept: plan.keep.length,
    deleted: deletedCount,
    errors: errorCount,
  };
}

/**
 * Maintenance job: Runs tiered retention cleanup across ALL licenses.
 */
export async function cleanupAllLicensesBackups(): Promise<{
  licensesProcessed: number;
  totalDeleted: number;
  totalKept: number;
  errors: number;
}> {
  await connectToDatabase();

  const licenseIds = await CloudBackup.distinct("license_id", {
    status: "uploaded",
  });

  const s3 = getS3Client();
  let totalDeleted = 0;
  let totalKept = 0;
  let totalErrors = 0;

  for (const licId of licenseIds) {
    if (!licId) continue;
    try {
      const res = await enforceBackupRetention(licId, s3);
      totalDeleted += res.deleted;
      totalKept += res.kept;
      totalErrors += res.errors;
    } catch (licErr) {
      console.error(`Retention cleanup failed for license ${licId}:`, licErr);
      totalErrors++;
    }
  }

  return {
    licensesProcessed: licenseIds.length,
    totalDeleted,
    totalKept,
    errors: totalErrors,
  };
}
