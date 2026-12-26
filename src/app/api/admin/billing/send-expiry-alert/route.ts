import { NextRequest, NextResponse } from "next/server";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { buildRenewalAlertSnapshot } from "@/lib/renewal-alert-data";
import { sendAdminExpiry2DayAlert } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await requireSuperAdminRequest(req);
    const body = await req.json().catch(() => ({}));
    const licenseId = String(body?.license_id || "").trim();
    const isTest = body?.is_test !== false;

    if (!licenseId) {
      return NextResponse.json({ ok: false, error: "license_id is required" }, { status: 400 });
    }

    const snapshot = await buildRenewalAlertSnapshot(licenseId, new Date());
    if (!snapshot) {
      return NextResponse.json({ ok: false, error: "License not found" }, { status: 404 });
    }

    const result = await sendAdminExpiry2DayAlert({
      snapshot,
      isTest,
    });

    if (!result.sent) {
      return NextResponse.json(
        { ok: false, error: result.error || "Failed to send expiry alert email" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      recipient: result.recipient,
      pharmacy_name: snapshot.pharmacyName,
      days_until_expiry: snapshot.daysUntilExpiry,
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error("[admin/billing/send-expiry-alert]", err?.message);
    return NextResponse.json(
      { ok: false, error: err?.message || "Unexpected error" },
      { status: 500 }
    );
  }
}
