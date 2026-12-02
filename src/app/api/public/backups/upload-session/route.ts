import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import CloudBackup from "@/models/CloudBackup";
import Client from "@/models/Client";
import { extractRequestGeo } from "@/lib/geo-location";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

// 250 MB encrypted file size limit
const MAX_UPLOAD_SIZE = 250 * 1024 * 1024;
// 30 Minutes TTL
const PRESIGNED_URL_EXPIRES_IN = 30 * 60;

export async function POST(req: NextRequest) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: CORS });
    }

    const {
      license_key,
      machine_id,
      backup_type,
      period_key,
      original_filename,
      format,
      backup_version,
      app_version,
      schema_version,
      source_created_at,
      size_bytes,
      checksum_sha256,
      terminal_role,
      terminal_number,
      idempotency_key,
      manifest_summary,
    } = body;

    if (!license_key || !machine_id) {
      return NextResponse.json({ error: "missing_credentials" }, { status: 400, headers: CORS });
    }

    if (!size_bytes || typeof size_bytes !== "number" || !Number.isFinite(size_bytes) || size_bytes < 64) {
      return NextResponse.json({ error: "missing_size" }, { status: 400, headers: CORS });
    }

    if (size_bytes > MAX_UPLOAD_SIZE) {
      return NextResponse.json({ error: "backup_too_large" }, { status: 413, headers: CORS });
    }

    if (!backup_type || !["manual", "auto", "continuous", "day_end", "weekly", "month_end"].includes(backup_type)) {
      return NextResponse.json({ error: "invalid_backup_type" }, { status: 400, headers: CORS });
    }

    if (format !== "aivrasol-backup" || !backup_version || !original_filename) {
      return NextResponse.json({ error: "invalid_format_metadata" }, { status: 400, headers: CORS });
    }

    // Strict checksum format validation if supplied (64-char hex SHA-256)
    const sanitizedChecksum =
      typeof checksum_sha256 === "string" && /^[a-f0-9]{64}$/i.test(checksum_sha256.trim())
        ? checksum_sha256.trim().toLowerCase()
        : undefined;

    // Strictly whitelist non-PII numeric manifest summary fields
    let sanitizedManifestSummary: Record<string, any> | undefined;
    if (manifest_summary && typeof manifest_summary === "object") {
      const numOrUndef = (v: unknown) =>
        typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined;
      sanitizedManifestSummary = {
        ...(numOrUndef(manifest_summary.total_records) !== undefined ? { total_records: numOrUndef(manifest_summary.total_records) } : {}),
        ...(numOrUndef(manifest_summary.products) !== undefined ? { products: numOrUndef(manifest_summary.products) } : {}),
        ...(numOrUndef(manifest_summary.invoices) !== undefined ? { invoices: numOrUndef(manifest_summary.invoices) } : {}),
        ...(numOrUndef(manifest_summary.purchases) !== undefined ? { purchases: numOrUndef(manifest_summary.purchases) } : {}),
        ...(numOrUndef(manifest_summary.customers) !== undefined ? { customers: numOrUndef(manifest_summary.customers) } : {}),
        ...(numOrUndef(manifest_summary.khata_payments) !== undefined ? { khata_payments: numOrUndef(manifest_summary.khata_payments) } : {}),
        ...(typeof manifest_summary.snapshot_checksum === "string" && /^[a-f0-9]{64}$/i.test(manifest_summary.snapshot_checksum)
          ? { snapshot_checksum: manifest_summary.snapshot_checksum.toLowerCase() }
          : {}),
        ...(typeof manifest_summary.authorized_reset === "boolean" ? { authorized_reset: manifest_summary.authorized_reset } : {}),
      };
    }

    const sanitizedIdemKey =
      typeof idempotency_key === "string" && idempotency_key.trim().length >= 8
        ? idempotency_key.trim().slice(0, 80)
        : undefined;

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

    // Security & Multi-seat Authority Guard: Peer/client seats cannot create cloud backup sessions
    if (seat.role === "client") {
      return NextResponse.json(
        { error: "main_terminal_required", message: "Only the Main POS terminal is authorized to upload cloud backups." },
        { status: 403, headers: CORS }
      );
    }

    // Silently update seat heartbeat and geolocation during backup upload
    try {
      const client = license.client_id
        ? await Client.findOne({ id: license.client_id }).lean()
        : null;
      const geo = extractRequestGeo(req, body?.location, client?.address || client?.name);
      const seatUpdate: Record<string, any> = { last_seen_at: new Date() };
      if (app_version && typeof app_version === "string") {
        seatUpdate.last_seen_version = app_version;
      }
      if (geo) {
        seatUpdate.location = geo;
        if (client && client.location?.source !== "admin_manual") {
          await Client.updateOne({ id: client.id }, { $set: { location: geo } });
        }
      }
      await LicenseSeat.updateOne({ _id: seat._id }, { $set: seatUpdate });
    } catch {
      // Never block cloud backup on telemetry
    }

    // 2. Feature Entitlement
    if (license.features?.cloud_backup !== true) {
      return NextResponse.json(
        { error: "feature_disabled", message: "Cloud Backup is not enabled for this license." },
        { status: 403, headers: CORS }
      );
    }

    // 3. Operational Status Validation
    // For uploads, we derive effective status to ensure they aren't blocked.
    // If active or grace -> allowed.
    let effective_status = license.status;
    const now = new Date();
    if (effective_status === "active" && license.expires_at) {
      if (now > new Date(license.expires_at)) {
        const graceUntil = license.grace_until ? new Date(license.grace_until) : new Date(license.expires_at);
        if (now > graceUntil) {
          effective_status = "blocked";
        } else {
          effective_status = "grace";
        }
      }
    }
    if (["blocked", "suspended", "revoked"].includes(effective_status)) {
      return NextResponse.json(
        { error: "license_inactive", message: `License is currently ${effective_status}. Backups cannot be uploaded.` },
        { status: 403, headers: CORS }
      );
    }

    // 4. Rate-limit abusive non-manual bursts per license (prevents broken loops flooding R2/DB)
    if (backup_type !== "manual") {
      const oneHourAgo = new Date(Date.now() - 60 * 60_000);
      const recentCount = await CloudBackup.countDocuments({
        license_id: license.id,
        created_at: { $gte: oneHourAgo },
      });
      if (recentCount >= 20) {
        return NextResponse.json(
          { error: "rate_limited", message: "Too many automated backup upload sessions in the past hour." },
          { status: 429, headers: CORS }
        );
      }
    }

    const s3 = new S3Client({
      region: "auto",
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      },
    });

    // 4b. Safe idempotent retry reuse: if a matching pending upload session exists from the last 25 min,
    // re-sign a fresh presigned URL for that SAME backup_id instead of spawning duplicate pending rows!
    if (sanitizedIdemKey && sanitizedChecksum) {
      const cutoff = new Date(Date.now() - 25 * 60_000);
      const existingPending = await CloudBackup.findOne({
        license_id: license.id,
        client_id: license.client_id,
        idempotency_key: sanitizedIdemKey,
        checksum_sha256: sanitizedChecksum,
        status: "pending_upload",
        created_at: { $gte: cutoff },
      }).lean();

      if (existingPending && existingPending.object_key) {
        const reuseCmd = new PutObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: existingPending.object_key,
          ContentType: "application/octet-stream",
          Metadata: { "client-sha256": sanitizedChecksum },
        });
        const uploadUrl = await getSignedUrl(s3, reuseCmd, { expiresIn: PRESIGNED_URL_EXPIRES_IN });
        return NextResponse.json(
          {
            ok: true,
            reused_session: true,
            backup_id: existingPending.id,
            upload_url: uploadUrl,
            expires_at: new Date(Date.now() + PRESIGNED_URL_EXPIRES_IN * 1000).toISOString(),
          },
          { headers: CORS }
        );
      }
    }

    // 5. Determine object key strictly from authenticated server license/client IDs (never client-controlled paths)
    const crypto = require("crypto");
    const backupId = crypto.randomUUID();
    const objectKey = `backups/${license.client_id}/${license.id}/${backupId}.aivrabak`;

    // 6. Check if scheduled idempotency applies
    if (backup_type !== "manual" && period_key) {
      const existing = await CloudBackup.findOne({
        license_id: license.id,
        backup_type,
        period_key,
        status: "uploaded",
      }).lean();
      if (existing) {
        return NextResponse.json({ error: "duplicate_period_backup" }, { status: 409, headers: CORS });
      }
    }

    // 7. Create Pending Metadata Record
    const normalizedRole = terminal_role === "child" ? "child" : "main";
    const backupRecord = await CloudBackup.create({
      id: backupId,
      client_id: license.client_id,
      license_id: license.id,
      backup_type,
      period_key: period_key || null,
      status: "pending_upload",
      verification_status: "pending",
      object_key: objectKey,
      original_filename: String(original_filename).slice(0, 200),
      format,
      backup_version,
      app_version,
      schema_version,
      created_at: new Date(),
      size_bytes,
      checksum_sha256: sanitizedChecksum,
      terminal_role: normalizedRole,
      terminal_number,
      source_created_at: source_created_at ? new Date(source_created_at) : undefined,
      ...(sanitizedIdemKey ? { idempotency_key: sanitizedIdemKey } : {}),
      ...(sanitizedManifestSummary ? { manifest_summary: sanitizedManifestSummary } : {}),
    });

    // 8. Generate Signed PUT URL
    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: objectKey,
      ContentType: "application/octet-stream",
      ...(sanitizedChecksum ? { Metadata: { "client-sha256": sanitizedChecksum } } : {}),
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: PRESIGNED_URL_EXPIRES_IN });

    return NextResponse.json({
      ok: true,
      backup_id: backupRecord.id,
      upload_url: uploadUrl,
      expires_at: new Date(Date.now() + PRESIGNED_URL_EXPIRES_IN * 1000).toISOString(),
    }, { headers: CORS });

  } catch (error: any) {
    // Only catch schema unique violation explicitly if period duplicate races
    if (error.code === 11000) {
      return NextResponse.json({ error: "duplicate_period_backup" }, { status: 409, headers: CORS });
    }
    console.error("Backup upload-session error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500, headers: CORS });
  }
}
