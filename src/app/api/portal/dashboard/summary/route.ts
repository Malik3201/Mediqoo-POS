import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/db";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import CloudExpense from "@/models/CloudExpense";
import Client from "@/models/Client";
import License from "@/models/License";
import Project from "@/models/Project";
import AnalyticsBootstrap from "@/models/AnalyticsBootstrap";
import HistoricalDailyAnalytics from "@/models/HistoricalDailyAnalytics";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import { deriveOperationalStatus, deriveBillingStatus } from "@/lib/status";
import {
  requirePortalSession,
  PortalAuthError,
  portalAuthErrorResponse,
} from "@/lib/portal-auth";
import {
  getClientDateRange,
  computeFinancialSummary,
  splitDateRange,
  historicalToFinancialSummary,
  mergeFinancialSummaries,
  ZERO_FINANCIAL_SUMMARY,
  type EventTypeAgg,
} from "@/lib/analytics";

/**
 * GET /api/portal/dashboard/summary
 *
 * Returns the financial summary for the authenticated portal user's client.
 * Includes both Historical bootstrap data and Live event data, split
 * perfectly at the cutover boundary per license.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requirePortalSession(req);
    await connectToDatabase();

    const clientId = user.client_id;
    const periodParam = req.nextUrl.searchParams.get("period") ?? "today";
    const licenseIdParam = req.nextUrl.searchParams.get("license_id");

    if (!["today", "7d", "30d"].includes(periodParam)) {
      return NextResponse.json({ error: "Invalid period. Use: today, 7d, 30d" }, { status: 400 });
    }
    const period = periodParam as "today" | "7d" | "30d";

    const client = await Client.findOne({ id: clientId }).select("timezone").lean<{ timezone?: string }>();
    const timezone = client?.timezone ?? "Asia/Karachi";
    const { start, end } = getClientDateRange(timezone, period);

    // 1. Resolve licenses
    let targetLicenses: string[] = [];
    if (licenseIdParam) {
      const licenseCheck = await License.findOne({ id: licenseIdParam, client_id: clientId }).lean();
      if (!licenseCheck) return NextResponse.json({ error: "License not found or access denied" }, { status: 403 });
      targetLicenses = [licenseIdParam];
    } else {
      const licenses = await License.find({ client_id: clientId }).select("id").lean<{ id: string }[]>();
      targetLicenses = licenses.map((l) => l.id);
    }

    // 2. Fetch bootstraps
    const bootstraps = await AnalyticsBootstrap.find({
      client_id: clientId,
      license_id: { $in: targetLicenses },
      status: "completed",
    }).lean();
    
    // We only care about the latest bootstrap version per license (usually 1, but handled just in case)
    const bootstrapMap = new Map<string, any>();
    for (const b of bootstraps) {
      const existing = bootstrapMap.get(b.license_id);
      if (!existing || b.bootstrap_version > existing.bootstrap_version) {
        bootstrapMap.set(b.license_id, b);
      }
    }

    let finalSummary = { ...ZERO_FINANCIAL_SUMMARY };

    // 3. Process each license to respect its exact cutover boundary
    for (const licId of targetLicenses) {
      const bootstrap = bootstrapMap.get(licId);
      let cutoffUtc = bootstrap ? bootstrap.bootstrap_cutoff_utc : null;
      if (!cutoffUtc) {
        const anyBootstrap = await AnalyticsBootstrap.findOne({ client_id: clientId, license_id: licId })
          .sort({ created_at: -1 })
          .lean<{ bootstrap_cutoff_utc?: Date }>();
        if (anyBootstrap?.bootstrap_cutoff_utc) {
          cutoffUtc = anyBootstrap.bootstrap_cutoff_utc;
        } else {
          const latestHist = await HistoricalDailyAnalytics.findOne({ client_id: clientId, license_id: licId })
            .sort({ date: -1 })
            .select("date")
            .lean<{ date?: string }>();
          if (latestHist?.date) {
            const parts = latestHist.date.split("-").map(Number);
            cutoffUtc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + 1));
          }
        }
      }
      
      const { historical, live } = splitDateRange(start, end, cutoffUtc, timezone);

      // --- Historical ---
      if (historical) {
        const histAgg = await HistoricalDailyAnalytics.aggregate([
          {
            $match: {
              client_id: clientId,
              license_id: licId,
              date: { $gte: historical.startDate, $lte: historical.endDate },
            },
          },
          {
            $group: {
              _id: null,
              gross_sales: { $sum: "$gross_sales" },
              discounts: { $sum: "$discounts" },
              net_sales: { $sum: "$net_sales" },
              sales_returns: { $sum: "$sales_returns" },
              cogs: { $sum: "$cogs" },
              cogs_reversed: { $sum: "$cogs_reversed" },
              gross_profit: { $sum: "$gross_profit" },
              net_profit: { $sum: "$net_profit" },
              expenses: { $sum: "$expenses" },
              purchases: { $sum: "$purchases" },
              cash_sales: { $sum: { $ifNull: ["$cash_sales", 0] } },
              credit_sales: { $sum: { $ifNull: ["$credit_sales", 0] } },
            },
          },
        ]);

        if (histAgg.length > 0) {
          const hSum = historicalToFinancialSummary(histAgg[0]);
          finalSummary = mergeFinancialSummaries(finalSummary, hSum);
        }
      }

      // --- Live ---
      if (live) {
        const liveStartBoundary = (historical && finalSummary.gross_sales > 0) ? live.start : start;
        const matchFilter = {
          client_id: clientId,
          license_id: licId,
          occurred_at: { $gte: liveStartBoundary, $lte: live.end },
        };

        // Helper to safely normalize numeric fields from both camelCase and snake_case
        const getNum = (camel: string, snake: string) => ({
          $convert: {
            input: { $ifNull: [`$payload.${camel}`, `$payload.${snake}`] },
            to: "double",
            onError: 0,
            onNull: 0
          }
        });

        // Helper to safely fallback string fields (like paymentMethod)
        const getStr = (camel: string, snake: string) => ({
          $ifNull: [`$payload.${camel}`, `$payload.${snake}`]
        });

        const eventAgg: EventTypeAgg[] = await AnalyticsEvent.aggregate([
          { $match: matchFilter },
          {
            $group: {
              _id: "$type",
              gross_sales: { $sum: getNum("grossSales", "gross_sales") },
              cogs: { $sum: getNum("cogs", "cogs") },
              return_amount: { $sum: getNum("returnAmount", "return_amount") },
              cogs_reversed: { $sum: getNum("cogsReversed", "cogs_reversed") },
              purchase_total: { $sum: getNum("purchaseTotal", "purchase_total") },
              cash_sales: {
                $sum: {
                  $cond: [
                    { $eq: [getStr("paymentMethod", "payment_method"), "cash"] },
                    getNum("netSales", "net_sales"),
                    0
                  ]
                }
              },
              credit_sales: {
                $sum: {
                  $cond: [
                    { $ne: [getStr("paymentMethod", "payment_method"), "cash"] },
                    getNum("netSales", "net_sales"),
                    0
                  ]
                }
              },
              count: { $sum: 1 },
            },
          },
        ]);

        const expenseAgg = await CloudExpense.aggregate([
          { $match: { ...matchFilter, is_deleted: false } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ]);

        const lSum = computeFinancialSummary(eventAgg, expenseAgg[0]?.total ?? 0);
        finalSummary = mergeFinancialSummaries(finalSummary, lSum);
      }
    }

    // 4. Determine last sync time
    const latestEvent = await AnalyticsEvent.findOne({ client_id: clientId })
      .sort({ occurred_at: -1 })
      .select("occurred_at")
      .lean<{ occurred_at: Date }>();
      
    const latestBootstrap = await AnalyticsBootstrap.findOne({ client_id: clientId, status: "completed" })
      .sort({ completed_at: -1 })
      .select("completed_at")
      .lean<{ completed_at: Date }>();
      
    let last_sync_at: string | null = null;
    const t1 = latestEvent?.occurred_at?.getTime() ?? 0;
    const t2 = latestBootstrap?.completed_at?.getTime() ?? 0;
    
    if (t1 > 0 || t2 > 0) {
      last_sync_at = new Date(Math.max(t1, t2)).toISOString();
    }
    
    // 5. Subscription info
    const subscriptions = [];
    const { resolveBillingModel, getLicenseBillingSummary } = await import("@/lib/billing");
    const { reconcileLicenseIfNeeded } = await import("@/lib/per-invoice-reconcile");
    const BillingUsage = (await import("@/models/BillingUsage")).default;
    const BillingAdjustment = (await import("@/models/BillingAdjustment")).default;
    const LicensePayment = (await import("@/models/LicensePayment")).default;

    for (const lic of targetLicenses) {
      const fullLic = await License.findOne({ id: lic }).populate({ path: "projects", select: "name", model: Project }).lean<any>();
      if (fullLic && fullLic.billing?.enabled) {
        const billingModel = resolveBillingModel(fullLic.billing);
        const effective_status = deriveOperationalStatus(fullLic);

        if (billingModel === "per_invoice") {
          await reconcileLicenseIfNeeded(fullLic).catch(() => {});
          const summary = await getLicenseBillingSummary(
            lic,
            { LicenseBillingPeriod, BillingUsage, BillingAdjustment, LicensePayment }
          );
          const currentPeriod: any = summary.currentPeriod;
          const billing_status = deriveBillingStatus(
            fullLic,
            currentPeriod,
            summary.unpaidPeriods.length > 0,
            summary.accountOutstanding
          );

          subscriptions.push({
            license_id: lic,
            project_name: fullLic.projects?.name || "Primary POS",
            effective_status,
            billing_status,
            billing_model: "per_invoice",
            cycle: fullLic.billing.cycle,
            rate_per_invoice: fullLic.billing.rate_per_invoice || 0,
            invoice_count: summary.accruedUsageCount,
            usage_amount: summary.accruedUsageAmount,
            outstanding: summary.accountOutstanding,
            amount: summary.accountOutstanding,
            currency: fullLic.billing.currency,
            expires_at: fullLic.expires_at,
            payment_status: summary.accountOutstanding > 0 ? "unpaid" : "paid",
            due_at: currentPeriod ? currentPeriod.due_at : null
          });
        } else {
          const currentPeriod = await LicenseBillingPeriod.findOne({
            license_id: lic,
            status: { $nin: ["paid", "waived"] }
          }).sort({ due_at: 1 }).lean();

          const billing_status = deriveBillingStatus(fullLic, currentPeriod);

          subscriptions.push({
            license_id: lic,
            project_name: fullLic.projects?.name || "Primary POS",
            effective_status,
            billing_status,
            billing_model: "fixed",
            cycle: fullLic.billing.cycle,
            amount: fullLic.billing.amount,
            currency: fullLic.billing.currency,
            expires_at: fullLic.expires_at,
            payment_status: currentPeriod ? currentPeriod.status : "paid",
            due_at: currentPeriod ? currentPeriod.due_at : null
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      period,
      timezone,
      last_sync_at,
      date_range: { start: start.toISOString(), end: end.toISOString() },
      summary: finalSummary,
      subscriptions,
    });
  } catch (err) {
    if (err instanceof PortalAuthError) return portalAuthErrorResponse(err);
    console.error("Dashboard summary error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
