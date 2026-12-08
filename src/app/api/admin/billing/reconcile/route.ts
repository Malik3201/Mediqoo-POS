import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import {
  reconcilePerInvoiceUsageFromAnalytics,
  type PerInvoiceReconcileResult,
} from "@/lib/per-invoice-reconcile";

/**
 * POST /api/admin/billing/reconcile
 *
 * Super Admin endpoint to immediately repair corrupted/missing `per_invoice`
 * billing periods and safely backfill missing `BillingUsage` rows from
 * `AnalyticsEvent` (`sale.completed`) with zero double-counting.
 *
 * Body (optional): { license_id?: string }
 */
export async function POST(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await connectToDatabase();

    let body: { license_id?: string } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const filter: Record<string, any> = {
      "billing.enabled": true,
      "billing.model": "per_invoice",
    };
    if (body.license_id && typeof body.license_id === "string") {
      filter.id = body.license_id.trim();
    }

    const licenses = await License.find(filter).lean<any[]>();
    const perLicenseResults: PerInvoiceReconcileResult[] = [];

    for (const lic of licenses) {
      const res = await reconcilePerInvoiceUsageFromAnalytics(lic);
      perLicenseResults.push(res);
    }

    const totals = perLicenseResults.reduce(
      (acc, r) => ({
        licensesProcessed: acc.licensesProcessed + 1,
        repairedPeriods: acc.repairedPeriods + r.repairedPeriods,
        createdPeriods: acc.createdPeriods + r.createdPeriods,
        scannedAnalyticsEvents: acc.scannedAnalyticsEvents + r.scannedAnalyticsEvents,
        backfilledCount: acc.backfilledCount + r.backfilledCount,
        duplicateCount: acc.duplicateCount + r.duplicateCount,
        skippedCount: acc.skippedCount + r.skippedCount,
        failedCount: acc.failedCount + r.failedCount,
      }),
      {
        licensesProcessed: 0,
        repairedPeriods: 0,
        createdPeriods: 0,
        scannedAnalyticsEvents: 0,
        backfilledCount: 0,
        duplicateCount: 0,
        skippedCount: 0,
        failedCount: 0,
      }
    );

    return NextResponse.json({
      ok: true,
      totals,
      results: perLicenseResults,
    });
  } catch (err: any) {
    console.error("Admin billing reconcile error:", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to reconcile pay-per-invoice usage" },
      { status: 500 }
    );
  }
}
