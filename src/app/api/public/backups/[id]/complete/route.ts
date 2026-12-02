import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import CloudBackup from "@/models/CloudBackup";
import AuditLog from "@/models/AuditLog";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getStorageConfig } from "@/lib/storage/config";
import {
  enforceBackupRetention,
  evaluateServerBackupAnomaly,
  type RetentionBackupRecord,
} from "@/lib/cloud-backup-retention";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const MIN_VALID_BACKUP_BYTES = 64;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: CORS });
    }

    const { license_key, machine_id } = body;
    const { id } = await params;

    if (!license_key || !machine_id) {
      return NextResponse.json({ error: "missing_credentials" }, { status: 400, headers: CORS });
    }

    await connectToDatabase();

    // 1. Authorize POS
    const license = await License.findOne({ license_key }).lean();
    if (!license) {
      return NextResponse.json({ error: "license_not_found" }, { status: 401, headers: CORS });
    }

    const seat = await LicenseSeat.findOne({ license_id: license.id, machine_id }).lean();
    if (!seat) {
      return NextResponse.json({ error: "unregistered_machine" }, { status: 401, headers: CORS });
    }

    // 2. Fetch Backup Record
    const backup = await CloudBackup.findOne({ id }).lean();
    if (!backup) {
      return NextResponse.json({ error: "backup_session_not_found" }, { status: 404, headers: CORS });
    }

    // 3. Verify Strict Multi-Pharmacy Ownership & Path Scoping
    const expectedPrefix = `backups/${license.client_id}/${license.id}/`;
    if (
      backup.license_id !== license.id ||
      backup.client_id !== license.client_id ||
      !String(backup.object_key || "").startsWith(expectedPrefix)
    ) {
      return NextResponse.json({ error: "unauthorized_backup_access" }, { status: 403, headers: CORS });
    }

    // 4. Idempotency Check
    if (backup.status === "uploaded") {
      return NextResponse.json(
        {
          ok: true,
          already_uploaded: true,
          backup_id: backup.id,
          size_bytes: backup.size_bytes,
          uploaded_at: backup.uploaded_at,
          verification_status: backup.verification_status || "verified",
          anomaly_reason: backup.anomaly_reason || null,
          anomaly_flags: backup.anomaly_flags || [],
        },
        { headers: CORS }
      );
    }

    // 5. Verify Object in Storage via HeadObject
    const s3 = new S3Client({
      region: "auto",
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      },
    });

    let headResponse;
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: backup.object_key,
      });
      headResponse = await s3.send(headCommand);
    } catch (headError: any) {
      console.error("HeadObject failed:", headError);
      return NextResponse.json(
        {
          error: "object_verification_failed",
          message: "Could not verify backup file in storage bucket. It may not have been uploaded.",
        },
        { status: 400, headers: CORS }
      );
    }

    // 6. Strict Size & Integrity Verification (reject truncated/partial uploads!)
    const actualSize = Number(headResponse.ContentLength || 0);
    const expectedSize = Number(backup.size_bytes || 0);
    if (actualSize < MIN_VALID_BACKUP_BYTES) {
      return NextResponse.json(
        { error: "empty_or_truncated_object", message: "Uploaded backup object is empty or truncated." },
        { status: 400, headers: CORS }
      );
    }
    if (expectedSize > 0 && Math.abs(actualSize - expectedSize) > 64) {
      return NextResponse.json(
        {
          error: "upload_size_mismatch",
          message: `Uploaded size (${actualSize} B) does not match expected archive size (${expectedSize} B).`,
        },
        { status: 400, headers: CORS }
      );
    }
    const r2Sha = headResponse.Metadata?.["client-sha256"];
    if (backup.checksum_sha256 && r2Sha && r2Sha.toLowerCase() !== String(backup.checksum_sha256).toLowerCase()) {
      return NextResponse.json(
        { error: "checksum_mismatch", message: "Uploaded object checksum metadata does not match backup session." },
        { status: 400, headers: CORS }
      );
    }

    // 7. Server-Side Suspicious Shrinkage & Record-Drop Detection (Section 17)
    const storageConfig = await getStorageConfig();
    const previousHealthy = (await CloudBackup.findOne({
      license_id: license.id,
      client_id: license.client_id,
      status: "uploaded",
      verification_status: { $nin: ["quarantined", "rejected"] },
      id: { $ne: backup.id },
    })
      .sort({ uploaded_at: -1, created_at: -1 })
      .lean()) as unknown as RetentionBackupRecord | null;

    const anomaly = evaluateServerBackupAnomaly({
      incomingSizeBytes: actualSize,
      incomingManifest: backup.manifest_summary || null,
      previousHealthy,
      shrinkThresholdPct: storageConfig.backup_shrink_drop_threshold_pct,
    });

    const now = new Date();
    const verificationStatus = anomaly.suspicious ? "quarantined" : "verified";

    // 8. Atomically mark uploaded with authoritative verification status
    const updated = await CloudBackup.findOneAndUpdate(
      { id, status: "pending_upload" },
      {
        $set: {
          status: "uploaded",
          uploaded_at: now,
          size_bytes: actualSize,
          verification_status: verificationStatus,
          ...(verificationStatus === "verified" ? { verified_at: now, retention_tier: "recent" } : { retention_tier: "quarantined" }),
          ...(anomaly.suspicious ? { anomaly_flags: anomaly.flags, anomaly_reason: anomaly.reason } : {}),
        },
      },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      const check = await CloudBackup.findOne({ id }).lean();
      if (check?.status === "uploaded") {
        return NextResponse.json(
          {
            ok: true,
            already_uploaded: true,
            backup_id: check.id,
            size_bytes: check.size_bytes,
            uploaded_at: check.uploaded_at,
            verification_status: check.verification_status || "verified",
            anomaly_reason: check.anomaly_reason || null,
            anomaly_flags: check.anomaly_flags || [],
          },
          { headers: CORS }
        );
      }
      return NextResponse.json({ error: "backup_state_conflict" }, { status: 409, headers: CORS });
    }

    if (anomaly.suspicious) {
      // Log prominent Super Admin audit event & NEVER evict healthy backups because of a quarantined upload!
      await AuditLog.create({
        action: "cloud_backup_anomaly_quarantined",
        entity_type: "cloud_backup",
        entity_id: updated.id,
        metadata: {
          license_id: license.id,
          client_id: license.client_id,
          incoming_size_bytes: actualSize,
          previous_healthy_size_bytes: previousHealthy?.size_bytes ?? null,
          anomaly_flags: anomaly.flags,
          anomaly_reason: anomaly.reason,
        },
      }).catch(() => {});
    } else {
      // 9. Enforce Tiered Retention ONLY when the new backup is verified healthy!
      try {
        await enforceBackupRetention(license.id, s3);
      } catch (retentionErr) {
        console.warn("Non-fatal retention cleanup error:", retentionErr);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        backup_id: updated.id,
        size_bytes: updated.size_bytes,
        uploaded_at: updated.uploaded_at,
        verification_status: verificationStatus,
        anomaly_reason: anomaly.reason,
        anomaly_flags: anomaly.flags,
      },
      { headers: CORS }
    );
  } catch (error: any) {
    console.error("Backup complete error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500, headers: CORS });
  }
}
