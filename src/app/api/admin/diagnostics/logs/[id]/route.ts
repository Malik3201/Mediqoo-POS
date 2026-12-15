import zlib from "node:zlib";
import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import DiagnosticLogRequest from "@/models/DiagnosticLogRequest";
import {
  downloadBufferFromR2,
  getPresignedDownloadUrl,
  deleteR2Object,
} from "@/lib/r2";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAdminRequest(req);
    const { id } = await context.params;
    const downloadOnly = req.nextUrl.searchParams.get("download") === "1";

    await connectToDatabase();
    const doc: any = await DiagnosticLogRequest.findOne({ id }).lean();
    if (!doc) {
      return NextResponse.json({ error: "log_request_not_found" }, { status: 404 });
    }
    if (doc.status !== "uploaded" || !doc.r2_key) {
      return NextResponse.json(
        { error: `Log bundle is not available yet (status: ${doc.status})` },
        { status: 400 }
      );
    }

    const safeName = `${(doc.pharmacy_name || doc.license_key || "pos")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .slice(0, 40)}-${doc.role || "main"}-logs.json.gz`;

    if (downloadOnly) {
      const url = await getPresignedDownloadUrl(doc.r2_key, safeName, 900);
      await recordAdminActivity({
        actor,
        action: "diagnostics.logs.download",
        entity_type: "diagnostic_log_request",
        entity_id: doc.id,
        summary: `Downloaded diagnostic log bundle for ${doc.pharmacy_name || doc.license_key}`,
      });
      return NextResponse.json({ ok: true, download_url: url, filename: safeName });
    }

    const gzBuf = await downloadBufferFromR2(doc.r2_key);
    let rawJsonText: string;
    try {
      rawJsonText = zlib.gunzipSync(gzBuf).toString("utf8");
    } catch {
      rawJsonText = gzBuf.toString("utf8");
    }

    let bundle: any;
    try {
      bundle = JSON.parse(rawJsonText);
    } catch {
      bundle = {
        format: "raw-text",
        mainLogLines: rawJsonText.split(/\r?\n/),
        prevLogLines: [],
        snapshot: {},
      };
    }

    const downloadUrl = await getPresignedDownloadUrl(doc.r2_key, safeName, 900).catch(
      () => null
    );

    return NextResponse.json({
      ok: true,
      request: doc,
      download_url: downloadUrl,
      bundle,
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/logs/GET] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load diagnostic logs" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAdminRequest(req);
    const { id } = await context.params;
    await connectToDatabase();

    const doc: any = await DiagnosticLogRequest.findOne({ id });
    if (!doc) {
      return NextResponse.json({ error: "log_request_not_found" }, { status: 404 });
    }

    if (doc.r2_key && !doc.r2_deleted_at) {
      await deleteR2Object(doc.r2_key).catch(() => {});
      doc.r2_deleted_at = new Date();
    }
    doc.status = doc.status === "pending" ? "cancelled" : "expired";
    await doc.save();

    await recordAdminActivity({
      actor,
      action: "diagnostics.logs.delete",
      entity_type: "diagnostic_log_request",
      entity_id: doc.id,
      summary: `Cancelled/deleted diagnostic log bundle for ${doc.pharmacy_name || doc.license_key}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[admin/diagnostics/logs/DELETE] Error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete diagnostic log request" },
      { status: 500 }
    );
  }
}
