import crypto from "node:crypto";
import connectToDatabase from "@/lib/db";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import { uploadBufferToR2 } from "@/lib/r2";

export const PULL_SIGNAL_OBJECT_KEY = "diagnostics/pending-pulls.json";

/**
 * Returns the public CDN URL for the tiny zero-PII pending-pulls signal file on R2.
 * POS clients poll this static CDN JSON instead of waking up Vercel Serverless / MongoDB.
 */
export function getPullSignalPublicUrl(): string | null {
  const base = String(process.env.R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/${PULL_SIGNAL_OBJECT_KEY}`;
}

/**
 * Deterministic one-way SHA-256 device hash (first 24 hex chars).
 * Reveals zero license keys, machine IDs, pharmacy names, or request reasons publicly.
 */
export function computePullSignalHash(licenseKey: string, machineId: string): string {
  return crypto
    .createHash("sha256")
    .update(`${String(licenseKey || "").trim()}:${String(machineId || "").trim()}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Rebuilds and publishes the tiny pending-pulls signal JSON in Cloudflare R2.
 * Safe & non-fatal: never blocks log pull creation or completion if R2 is momentarily unavailable.
 */
export async function publishPendingPullSignalsToR2(): Promise<{
  ok: boolean;
  pendingCount: number;
  url: string | null;
  error?: string;
}> {
  try {
    if (!process.env.R2_ENDPOINT || !process.env.R2_BUCKET_NAME) {
      return { ok: false, pendingCount: 0, url: null, error: "r2_not_configured" };
    }
    await connectToDatabase();
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const pendingRows: any[] = await DiagnosticLogRequest.find({
      status: "pending",
      requested_at: { $gte: cutoff },
    })
      .select("id license_key machine_id requested_at")
      .sort({ requested_at: -1 })
      .limit(200)
      .lean();

    const entries: Record<string, { id: string; t: number }> = {};
    for (const row of pendingRows) {
      if (!row?.license_key || !row?.machine_id) continue;
      const hash = computePullSignalHash(row.license_key, row.machine_id);
      if (!entries[hash]) {
        entries[hash] = {
          id: String(row.id),
          t: row.requested_at ? new Date(row.requested_at).getTime() : Date.now(),
        };
      }
    }

    const payload = Buffer.from(
      JSON.stringify({ v: 1, updatedAt: Date.now(), p: entries }),
      "utf8"
    );

    await uploadBufferToR2(
      PULL_SIGNAL_OBJECT_KEY,
      payload,
      "application/json",
      undefined,
      "public, max-age=30, s-maxage=30"
    );

    return {
      ok: true,
      pendingCount: Object.keys(entries).length,
      url: getPullSignalPublicUrl(),
    };
  } catch (err: any) {
    console.warn("[diagnostics/pull-signal] publish failed:", err?.message || err);
    return {
      ok: false,
      pendingCount: 0,
      url: getPullSignalPublicUrl(),
      error: String(err?.message || err),
    };
  }
}
