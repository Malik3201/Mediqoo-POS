import { addMonths, addYears } from "date-fns";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import BillingUsage from "@/models/BillingUsage";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import OwnerPortalState from "@/models/OwnerPortalState";
import {
  calculatePeriodDates,
  effectivePeriodEndMs,
  isRecurringBillingEnabled,
  resolveBillingModel,
} from "./billing";

export interface PerInvoiceReconcileResult {
  license_id: string;
  repairedPeriods: number;
  createdPeriods: number;
  scannedAnalyticsEvents: number;
  backfilledCount: number;
  duplicateCount: number;
  skippedCount: number;
  failedCount: number;
}

// Per-license in-memory throttle so read routes auto-heal & backfill at most once per minute
const lastReconcileAt = new Map<string, number>();
const inFlightReconcile = new Map<string, Promise<PerInvoiceReconcileResult>>();

/**
 * Ensures a `per_invoice` license has valid, non-gapped `LicenseBillingPeriod` coverage:
 * 1. Repairs legacy / cron-created periods missing `billing_model` or `rate_snapshot`
 *    in-place (NEVER deletes periods or modifies historical usage/payments).
 * 2. Closes any coverage gap for `targetDate` (default `now`), including post-renewal
 *    gaps where renewal previously created a future-dated period, or lifetime licenses.
 */
export async function ensureActivePerInvoicePeriod(
  license: any,
  session?: any,
  targetDate: Date = new Date()
): Promise<{ repairedPeriods: number; createdPeriods: number }> {
  if (!license || !isRecurringBillingEnabled(license.billing)) {
    return { repairedPeriods: 0, createdPeriods: 0 };
  }
  const model = resolveBillingModel(license.billing);
  if (model !== "per_invoice") {
    return { repairedPeriods: 0, createdPeriods: 0 };
  }

  const configuredRate = Number(license.billing?.rate_per_invoice || 0);
  const currency = license.billing?.currency || "PKR";
  const cycle = license.billing?.cycle === "yearly" ? "yearly" : "monthly";

  let repairedPeriods = 0;
  let createdPeriods = 0;

  const query = LicenseBillingPeriod.find({ license_id: license.id }).sort({ period_start: 1 });
  if (session) query.session(session);
  const existingPeriods: any[] = await query.lean();

  // Step 1: Repair broken cron-created periods whose billing_model was omitted/undefined
  // (NEVER touch periods explicitly marked "fixed" — those belong to a prior fixed-plan cycle!)
  for (const p of existingPeriods) {
    const missingModel = !p.billing_model;
    const missingRate =
      (p.billing_model === "per_invoice" || missingModel) &&
      (typeof p.rate_snapshot !== "number" || p.rate_snapshot <= 0) &&
      configuredRate > 0;

    if (missingModel || missingRate) {
      const updatePatch: Record<string, any> = {};
      if (missingModel) {
        updatePatch.billing_model = "per_invoice";
        updatePatch.amount_due = 0;
      }
      if (missingRate) {
        updatePatch.rate_snapshot = configuredRate;
      }
      await LicenseBillingPeriod.updateOne(
        { id: p.id },
        { $set: updatePatch },
        session ? { session } : undefined
      );
      p.billing_model = updatePatch.billing_model ?? p.billing_model;
      p.rate_snapshot = updatePatch.rate_snapshot ?? p.rate_snapshot;
      repairedPeriods++;
    }
  }

  // Step 2: Check whether targetDate is covered by ANY per_invoice period
  const targetMs = targetDate.getTime();
  const isCovered = existingPeriods.some((p) => {
    if (p.billing_model !== "per_invoice") return false;
    const s = new Date(p.period_start).getTime();
    const e = effectivePeriodEndMs(p.period_end);
    return targetMs >= s && targetMs <= e;
  });

  if (!isCovered) {
    const issuedAt = license.issued_at ? new Date(license.issued_at) : targetDate;
    const expiresAt = license.expires_at ? new Date(license.expires_at) : null;

    // Determine clean non-overlapping [periodStart, periodEnd] that covers targetDate
    let periodStart: Date;
    let periodEnd: Date;

    // Find the latest period that ended on or before targetDate
    const priorPeriods = existingPeriods.filter(
      (p) => effectivePeriodEndMs(p.period_end) < targetMs
    );
    const latestPrior = priorPeriods.length > 0 ? priorPeriods[priorPeriods.length - 1] : null;

    // Find the earliest period that starts strictly after targetDate
    const nextPeriods = existingPeriods.filter(
      (p) => new Date(p.period_start).getTime() > targetMs
    );
    const earliestNext = nextPeriods.length > 0 ? nextPeriods[0] : null;

    if (latestPrior) {
      periodStart = new Date(latestPrior.period_end);
    } else if (existingPeriods.length === 0) {
      periodStart = issuedAt <= targetDate ? issuedAt : targetDate;
    } else {
      periodStart = issuedAt <= targetDate ? issuedAt : targetDate;
    }

    if (earliestNext && new Date(earliestNext.period_start).getTime() > periodStart.getTime()) {
      periodEnd = new Date(earliestNext.period_start);
    } else if (expiresAt && effectivePeriodEndMs(expiresAt) >= targetMs) {
      periodEnd = expiresAt;
    } else {
      const calc = calculatePeriodDates(periodStart, cycle);
      periodEnd = calc.period_end;
      // Ensure periodEnd covers targetDate if targetDate is further ahead (e.g., lifetime or lapsed)
      while (effectivePeriodEndMs(periodEnd) < targetMs) {
        periodStart = new Date(periodEnd);
        periodEnd = cycle === "yearly" ? addYears(periodStart, 1) : addMonths(periodStart, 1);
      }
    }

    if (periodEnd.getTime() <= periodStart.getTime()) {
      periodEnd = cycle === "yearly" ? addYears(periodStart, 1) : addMonths(periodStart, 1);
    }

    try {
      await LicenseBillingPeriod.create(
        [
          {
            client_id: license.client_id,
            license_id: license.id,
            period_start: periodStart,
            period_end: periodEnd,
            due_at: periodEnd,
            amount_due: 0,
            currency,
            billing_model: "per_invoice",
            rate_snapshot: configuredRate,
            status: "unpaid",
          },
        ],
        session ? { session } : undefined
      );
      createdPeriods++;
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
    }
  }

  return { repairedPeriods, createdPeriods };
}

/**
 * Safely reconciles missing `BillingUsage` records from `AnalyticsEvent` (`sale.completed`)
 * for a `per_invoice` license.
 *
 * Zero double-counting guarantee:
 * - `AnalyticsEvent.source_record_id` is the exact POS `Invoice.id` UUID.
 * - `BillingUsage` enforces a unique MongoDB index on `{ license_id: 1, invoice_uuid: 1 }`.
 * - Existing metered rows are skipped cleanly; historical `fixed` periods are respected.
 */
export async function reconcilePerInvoiceUsageFromAnalytics(
  license: any
): Promise<PerInvoiceReconcileResult> {
  const base: PerInvoiceReconcileResult = {
    license_id: license?.id || "",
    repairedPeriods: 0,
    createdPeriods: 0,
    scannedAnalyticsEvents: 0,
    backfilledCount: 0,
    duplicateCount: 0,
    skippedCount: 0,
    failedCount: 0,
  };

  if (!license || !isRecurringBillingEnabled(license.billing)) return base;
  if (resolveBillingModel(license.billing) !== "per_invoice") return base;

  const rate = Number(license.billing?.rate_per_invoice || 0);
  if (!Number.isFinite(rate) || rate <= 0) return base;

  // Step 1: Repair broken periods and ensure active window is covered
  const ensured = await ensureActivePerInvoicePeriod(license);
  base.repairedPeriods += ensured.repairedPeriods;
  base.createdPeriods += ensured.createdPeriods;

  // Step 2: Check Fresh Start / data reset cutoff if present
  const portalState = await OwnerPortalState.findOne({ license_id: license.id })
    .select("last_data_reset_at")
    .lean<any>();
  const resetCutoff: Date | null = portalState?.last_data_reset_at
    ? new Date(portalState.last_data_reset_at)
    : null;

  // Step 3: Load all existing metered invoice UUIDs for fast O(1) filtering
  const existingUuids = new Set<string>(
    (await BillingUsage.distinct("invoice_uuid", { license_id: license.id })) as string[]
  );

  // Determine earliest per_invoice period start (so prior fixed-plan periods aren't billed)
  const periods = await LicenseBillingPeriod.find({ license_id: license.id })
    .sort({ period_start: 1 })
    .lean<any[]>();
  const hasExplicitFixedPeriod = periods.some((p) => p.billing_model === "fixed");
  const earliestPerInvoicePeriod = periods.find((p) => p.billing_model === "per_invoice");

  const eventQuery: Record<string, any> = {
    license_id: license.id,
    type: "sale.completed",
  };

  // Respect resetCutoff if set; if license switched from fixed -> per_invoice, only scan from earliest per_invoice start
  const lowerBounds: Date[] = [];
  if (resetCutoff && !isNaN(resetCutoff.getTime())) {
    lowerBounds.push(resetCutoff);
  }
  if (hasExplicitFixedPeriod && earliestPerInvoicePeriod?.period_start) {
    lowerBounds.push(new Date(earliestPerInvoicePeriod.period_start));
  }
  if (lowerBounds.length > 0) {
    const maxLower = new Date(Math.max(...lowerBounds.map((d) => d.getTime())));
    eventQuery.occurred_at = { $gte: maxLower };
  }

  const saleEvents = await AnalyticsEvent.find(eventQuery)
    .select("source_record_id occurred_at received_at seat_id terminal_number payload.invoice_number")
    .sort({ occurred_at: 1 })
    .lean<any[]>();

  base.scannedAnalyticsEvents = saleEvents.length;

  const missingEvents = saleEvents.filter(
    (ev) => typeof ev.source_record_id === "string" && ev.source_record_id.length > 0 && !existingUuids.has(ev.source_record_id)
  );
  if (missingEvents.length === 0) {
    return base;
  }

  // Lazy import avoids circular dependency with metering.ts
  const { meterFinalizedInvoiceUsage } = await import("./metering");

  for (const ev of missingEvents) {
    const invoiceUuid = String(ev.source_record_id);
    if (existingUuids.has(invoiceUuid)) {
      base.duplicateCount++;
      continue;
    }

    const occurredAt = new Date(ev.occurred_at || ev.received_at || Date.now());
    const receivedAt = ev.received_at ? new Date(ev.received_at) : undefined;

    try {
      const res = await meterFinalizedInvoiceUsage({
        license,
        invoiceUuid,
        invoiceNumber:
          typeof ev.payload?.invoice_number === "string" ? ev.payload.invoice_number : undefined,
        occurredAt,
        receivedAt,
        terminalId: ev.seat_id || "",
        terminalNumber: typeof ev.terminal_number === "number" ? ev.terminal_number : undefined,
      });

      if (res.status === "accepted") {
        existingUuids.add(invoiceUuid);
        base.backfilledCount++;
      } else if (res.status === "duplicate") {
        existingUuids.add(invoiceUuid);
        base.duplicateCount++;
      } else if (res.status === "skipped") {
        base.skippedCount++;
      } else {
        base.failedCount++;
      }
    } catch {
      base.failedCount++;
    }
  }

  return base;
}

/**
 * Throttled auto-reconcile safe to invoke on Admin Billing & Owner Portal reads.
 * Repairs corrupted periods and backfills missing AnalyticsEvent sales automatically
 * without adding DB pressure on repeated page loads.
 */
export async function reconcileLicenseIfNeeded(
  license: any,
  minIntervalMs: number = 60_000
): Promise<PerInvoiceReconcileResult | null> {
  if (!license?.id || !isRecurringBillingEnabled(license.billing)) return null;
  if (resolveBillingModel(license.billing) !== "per_invoice") return null;

  const now = Date.now();
  const last = lastReconcileAt.get(license.id) || 0;
  if (minIntervalMs > 0 && now - last < minIntervalMs) {
    return null;
  }

  const existing = inFlightReconcile.get(license.id);
  if (existing) return existing;

  const run = reconcilePerInvoiceUsageFromAnalytics(license)
    .then((res) => {
      lastReconcileAt.set(license.id, Date.now());
      return res;
    })
    .finally(() => {
      inFlightReconcile.delete(license.id);
    });

  inFlightReconcile.set(license.id, run);
  return run;
}
