import { addMonths, addYears, startOfDay, endOfDay } from "date-fns";

export type BillingCycle = "monthly" | "yearly";
export type BillingModel = "fixed" | "per_invoice";
export type BillingSetupType = "none" | "installation" | "lifetime";

const SETUP_PAYMENT_ACTIONS = new Set([
  "installation_activation",
  "lifetime_activation",
  "billing_activation",
]);

/**
 * True when recurring subscription/usage billing is enabled for the license.
 * Legacy docs where billing.enabled=true and recurring_enabled is undefined return true.
 */
export function isRecurringBillingEnabled(billing: any): boolean {
  return Boolean(billing?.enabled) && billing?.recurring_enabled !== false;
}

/**
 * True when a LicensePayment represents a one-time installation or lifetime setup fee
 * rather than a recurring subscription / per-invoice period settlement.
 */
export function isSetupPayment(payment: { action?: string | null; billing_period_id?: string | null }): boolean {
  return (
    payment?.billing_period_id === "one_time_setup" ||
    (typeof payment?.action === "string" && SETUP_PAYMENT_ACTIONS.has(payment.action))
  );
}

/**
 * Computes the next recurring payment due date by looking at the license expiry date.
 * Returns null if recurring billing is disabled.
 */
export function calculateNextPaymentDate(license: {
  expires_at?: Date | string | null;
  billing?: any;
}): Date | null {
  if (!isRecurringBillingEnabled(license?.billing)) {
    return null;
  }
  if (license?.expires_at) {
    const exp = new Date(license.expires_at);
    if (!isNaN(exp.getTime())) return exp;
  }
  const cycle = license?.billing?.cycle === "yearly" ? "yearly" : "monthly";
  return cycle === "yearly" ? addYears(new Date(), 1) : addMonths(new Date(), 1);
}

/** 
 * Canonical threshold for metering support.
 * Only POS versions >= this value support durable outbox and background sync.
 */
export const MIN_PER_INVOICE_POS_VERSION = "1.4.4";

export interface LicenseBillingState {
  expires_at?: Date | string | null;
  billing: {
    cycle: BillingCycle | string;
    grace_days: number;
  };
}

export interface RenewalOptions {
  extensionMonths?: number;
  customExpiryDate?: string | Date | null;
  isLifetime?: boolean;
}

export interface RenewalCalculationResult {
  renewalType: "fixed" | "custom" | "lifetime";
  baseDate: Date;
  newExpiry: Date | null;
  newGraceUntil: Date | null;
}

/**
 * Canonically calculates the grace_until date based on expiry and configured grace days.
 * If expiresAt is missing/null, returns null.
 * If graceDays <= 0, returns the expiry date.
 */
export function calculateGraceUntil(expiresAt: Date | string | null | undefined, graceDays: number | null | undefined): Date | null {
  if (!expiresAt) return null;
  const expiry = new Date(expiresAt);
  const days = typeof graceDays === "number" ? Math.max(0, graceDays) : 0;
  if (days === 0) return expiry;

  const graceUntil = new Date(expiry);
  graceUntil.setDate(graceUntil.getDate() + days);
  return graceUntil;
}

/**
 * Canonically calculates the next expiry and grace_until dates for a license renewal / extension.
 *
 * RENEWAL BASE DATE RULE:
 * 1. If current expiry is in the future (> today): extend FROM current expiry (preserving remaining days).
 * 2. If current expiry is already expired or missing (<= today): extension starts FROM TODAY.
 * 3. If customExpiryDate is specified: sets exact expiry to custom date.
 * 4. If isLifetime is specified: sets newExpiry to null and newGraceUntil to null.
 */
export function calculateRenewalDates(
  license: LicenseBillingState, 
  options?: RenewalOptions | Date
): RenewalCalculationResult {
  const graceDays = license.billing?.grace_days ?? 3;
  const now = startOfDay(new Date());

  // 1. Lifetime / No Expiry
  if (options && typeof options === "object" && !(options instanceof Date) && options.isLifetime) {
    return {
      renewalType: "lifetime",
      baseDate: now,
      newExpiry: null,
      newGraceUntil: null,
    };
  }

  // 2. Custom Exact Expiry Date
  if (options && typeof options === "object" && !(options instanceof Date) && options.customExpiryDate) {
    const customDate = endOfDay(new Date(options.customExpiryDate));
    if (isNaN(customDate.getTime())) {
      throw new Error("Invalid custom expiry date");
    }
    const newGraceUntil = calculateGraceUntil(customDate, graceDays);
    return {
      renewalType: "custom",
      baseDate: now,
      newExpiry: customDate,
      newGraceUntil,
    };
  }

  // 3. Extension duration (in months)
  let months = 1;
  if (options && typeof options === "object" && !(options instanceof Date) && typeof options.extensionMonths === "number") {
    months = Math.max(1, options.extensionMonths);
  } else if (license.billing?.cycle === "yearly") {
    months = 12;
  }

  // Determine base date:
  // If current expiry is in the future (> now): extend from current expiry.
  // If expired or missing: default extension starts from today.
  let baseDate = now;
  if (license.expires_at) {
    const currentExpiry = new Date(license.expires_at);
    if (currentExpiry.getTime() > now.getTime()) {
      baseDate = currentExpiry;
    }
  }

  // If a Date was passed directly (legacy support) AND it is in the future compared to baseDate
  if (options instanceof Date) {
    const passedDate = endOfDay(options);
    if (passedDate.getTime() > baseDate.getTime()) {
      const newGraceUntil = calculateGraceUntil(passedDate, graceDays);
      return {
        renewalType: "fixed",
        baseDate,
        newExpiry: passedDate,
        newGraceUntil,
      };
    }
  }

  const newExpiry = endOfDay(addMonths(baseDate, months));
  const newGraceUntil = calculateGraceUntil(newExpiry, graceDays);

  return {
    renewalType: "fixed",
    baseDate,
    newExpiry,
    newGraceUntil,
  };
}

/**
 * Calculates the period_start and period_end for a given base expiry date.
 */
export function calculatePeriodDates(baseDate: Date, cycle: BillingCycle | string) {
  const period_end = cycle === "yearly" ? addYears(baseDate, 1) : addMonths(baseDate, 1);
  return {
    period_start: baseDate,
    period_end,
    due_at: baseDate, // Payment is typically due at the start of the period
  };
}


// ============================================================================
// PER-INVOICE BILLING HELPERS
//
// These functions resolve billing cycles, rates, and version eligibility.
// They do NOT modify any existing fixed-billing behavior.
// ============================================================================

/**
 * Resolves the effective billing model for a license.
 * Returns "fixed" for licenses without model field (backward compat).
 */
export function resolveBillingModel(billing: { model?: string } | null | undefined): BillingModel {
  if (!billing || !billing.model || billing.model === "fixed") return "fixed";
  if (billing.model === "per_invoice") return "per_invoice";
  return "fixed"; // any unexpected value defaults to fixed
}

/**
 * Result of resolving a billing cycle for a usage event.
 */
export interface CycleResolutionResult {
  ok: true;
  period_id: string;
  period_start: Date;
  period_end: Date;
  rate_snapshot: number;
  billing_model: BillingModel;
}

export interface CycleResolutionError {
  ok: false;
  reason: "no_period_found" | "not_per_invoice" | "outside_legitimate_use";
}

/**
 * Resolves the authoritative billing period for a usage event's occurred_at timestamp.
 *
 * Rules:
 * 1. The authoritative cycle boundaries are LicenseBillingPeriod.period_start and period_end.
 * 2. Usage events during the grace window (after period_end, up to grace_until) belong to
 *    the period that just ended — the POS was legitimately usable.
 * 3. Late/offline events that arrive after a period is settled (paid/renewed) MUST be
 *    assigned to their original period based on occurred_at. The rate_snapshot from that
 *    original period applies — NOT the current/new cycle's rate.
 * 4. If no matching period is found, the event is rejected.
 *
 * @param occurredAt - When the invoice was finalized on POS
 * @param periods    - ALL billing periods for this license, sorted by period_start ASC
 * @param graceUntil - The license's grace_until at the time the period was active
 *                     (if available, used to extend the matching window)
 */
/**
 * Normalize a period_end / expires_at timestamp so that date-only midnight UTC
 * expiries (00:00:00.000Z) cover the entire expiry calendar day (23:59:59.999Z),
 * matching license-status/route.ts active-until-end-of-day semantics.
 */
export function effectivePeriodEndMs(periodEnd: Date | string): number {
  const d = new Date(periodEnd);
  const ms = d.getTime();
  if (isNaN(ms)) return 0;
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    return ms + 24 * 60 * 60 * 1000 - 1;
  }
  return ms;
}

export function resolveBillingPeriod(
  occurredAt: Date,
  periods: Array<{
    id: string;
    period_start: Date;
    period_end: Date;
    created_at?: Date;
    billing_model?: string;
    rate_snapshot?: number;
  }>,
  graceDays: number = 0,
  fallbackLicenseBilling?: { model?: string; rate_per_invoice?: number } | null,
): CycleResolutionResult | CycleResolutionError {
  const ts = occurredAt.getTime();

  const resolveModelForPeriod = (p: typeof periods[0]): BillingModel => {
    if (p.billing_model === "per_invoice" || p.billing_model === "fixed") {
      return p.billing_model;
    }
    // Legacy / cron-created periods missing billing_model inherit the license's configured model
    return resolveBillingModel(fallbackLicenseBilling);
  };

  const resolveRateForPeriod = (p: typeof periods[0]): number => {
    if (typeof p.rate_snapshot === "number" && p.rate_snapshot > 0 && isFinite(p.rate_snapshot)) {
      return p.rate_snapshot;
    }
    const fallbackRate = Number(fallbackLicenseBilling?.rate_per_invoice || 0);
    return isFinite(fallbackRate) && fallbackRate > 0 ? fallbackRate : 0;
  };

  const makeResult = (p: typeof periods[0]): CycleResolutionResult | CycleResolutionError => {
    const model = resolveModelForPeriod(p);
    if (model !== "per_invoice") {
      return { ok: false, reason: "not_per_invoice" };
    }
    return {
      ok: true,
      period_id: p.id,
      period_start: new Date(p.period_start),
      period_end: new Date(p.period_end),
      rate_snapshot: resolveRateForPeriod(p),
      billing_model: model,
    };
  };

  // ── Pass 1: Exact match — occurred_at within [period_start, effectiveEnd] ──
  // Collect all overlapping exact matches; prefer explicit per_invoice periods with valid rate
  // (so an overlapping broken cron period without billing_model/rate never shadows a valid period).
  let exactMatch: typeof periods[0] | null = null;
  const exactCandidates: Array<typeof periods[0]> = [];
  for (let i = periods.length - 1; i >= 0; i--) {
    const p = periods[i];
    const start = new Date(p.period_start).getTime();
    const end = effectivePeriodEndMs(p.period_end);
    if (ts >= start && ts <= end) {
      exactCandidates.push(p);
    }
  }
  if (exactCandidates.length > 0) {
    exactMatch =
      exactCandidates.find(
        (p) => p.billing_model === "per_invoice" && typeof p.rate_snapshot === "number" && p.rate_snapshot > 0
      ) ||
      exactCandidates.find((p) => resolveModelForPeriod(p) === "per_invoice") ||
      exactCandidates[0];
  }

  // ── Pass 2: Grace match — occurred_at within (period_end, period_end + grace] ──
  if (graceDays > 0) {
    for (let i = periods.length - 1; i >= 0; i--) {
      const p = periods[i];
      const end = effectivePeriodEndMs(p.period_end);
      const graceEnd = end + (graceDays * 24 * 60 * 60 * 1000);

      if (ts > end && ts <= graceEnd) {
        if (exactMatch) {
          const newPeriodCreated = exactMatch.created_at
            ? new Date(exactMatch.created_at).getTime()
            : new Date(exactMatch.period_start).getTime();

          if (ts >= newPeriodCreated) {
            return makeResult(exactMatch);
          }
        }
        return makeResult(p);
      }
    }
  }

  if (exactMatch) {
    return makeResult(exactMatch);
  }

  return { ok: false, reason: "no_period_found" };
}

/**
 * Validates whether an occurred_at timestamp falls within a legitimate use window
 * for the license (active, expiring, or grace period).
 */
export function isWithinLegitimateUseWindow(
  occurredAt: Date,
  issuedAt: Date | string | null | undefined,
  periods: Array<{ period_start: Date; period_end: Date }>,
  graceDays: number = 0,
): boolean {
  const ts = occurredAt.getTime();

  // Allow up to 24h clock skew / timezone difference on Day 1 relative to server issued_at
  const CLOCK_SKEW_BUFFER_MS = 24 * 60 * 60 * 1000;
  if (issuedAt) {
    const issued = new Date(issuedAt).getTime();
    if (ts < issued - CLOCK_SKEW_BUFFER_MS) return false;
  }

  // Must fall within at least one billing period + grace window (inclusive of end-of-day)
  for (const p of periods) {
    const start = new Date(p.period_start).getTime() - CLOCK_SKEW_BUFFER_MS;
    const end = effectivePeriodEndMs(p.period_end);
    const graceEnd = graceDays > 0
      ? end + (graceDays * 24 * 60 * 60 * 1000)
      : end;

    if (ts >= start && ts <= graceEnd) return true;
  }

  return false;
}

/**
 * Minimum POS app version required for per-invoice metering.
 * Compared using semver-compatible logic (major.minor.patch).
 *
 * Returns true if appVersion >= minVersion.
 * Returns false if versions cannot be parsed (fail-closed).
 */
export function isVersionEligible(
  appVersion: string | null | undefined,
  minVersion: string | null | undefined,
): boolean {
  if (!minVersion) return true; // no minimum set, allow
  if (!appVersion) return false; // no version reported, reject

  const parse = (v: string): number[] => {
    const parts = v.replace(/^v/, "").split(".").map(Number);
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  };

  try {
    const [aMaj, aMin, aPat] = parse(appVersion);
    const [mMaj, mMin, mPat] = parse(minVersion);

    if (aMaj !== mMaj) return aMaj > mMaj;
    if (aMin !== mMin) return aMin > mMin;
    return aPat >= mPat;
  } catch {
    return false; // unparseable = fail-closed
  }
}

/**
 * Derives the total outstanding amount for a per-invoice billing period.
 *
 * Outstanding = charges + adjustments(debit) - adjustments(credit+waiver) - payments
 *
 * This is ALWAYS derived, never stored as a mutable field.
 * Late usage can increase charges after payments were recorded.
 */
export function deriveOutstanding(
  totalUsageAmount: number,
  adjustments: Array<{ type: "credit" | "debit" | "waiver"; amount: number }>,
  totalPayments: number,
): number {
  let outstanding = totalUsageAmount;

  for (const adj of adjustments) {
    if (adj.type === "debit") {
      outstanding += adj.amount;
    } else {
      // credit and waiver both reduce outstanding
      outstanding -= adj.amount;
    }
  }

  outstanding -= totalPayments;

  // Can be negative (overpayment/excess credit) — that's a valid balance
  return outstanding;
}


// ============================================================================
// CANONICAL BILLING PERIOD + SUMMARY HELPERS
//
// These are the SINGLE authoritative functions for determining:
// 1. Which billing period is "current" (by date, NOT by payment status)
// 2. What the billing summary is for a license
//
// ALL surfaces must use these: admin table, admin detail, action modal,
// owner portal, POS license-status.
// ============================================================================

/**
 * Returns the current active billing period for a license.
 *
 * Rules:
 * 1. Prefer the period where period_start <= now < period_end
 * 2. If no exact match, use the most recent period where period_start <= now
 * 3. NEVER select a future period (period_start > now)
 * 4. A pre-created next period must NOT become current before its start date
 *
 * "Current" is a TIME concept, not a PAYMENT concept.
 * An unpaid period is not necessarily "current".
 * A future period is never "current" even if unpaid.
 */
export function getCurrentBillingPeriod(
  periods: Array<{
    id: string;
    period_start: Date | string;
    period_end: Date | string;
    status?: string;
    billing_model?: string;
    rate_snapshot?: number;
    [key: string]: any;
  }>,
  now: Date = new Date()
): typeof periods[0] | null {
  const nowMs = now.getTime();

  // Pass 1: Exact active period (period_start <= now < period_end)
  for (const p of periods) {
    const start = new Date(p.period_start).getTime();
    const end = new Date(p.period_end).getTime();
    if (nowMs >= start && nowMs < end) {
      return p;
    }
  }

  // Pass 2: Most recent period that started before now (handles gaps)
  let best: typeof periods[0] | null = null;
  for (const p of periods) {
    const start = new Date(p.period_start).getTime();
    if (start <= nowMs) {
      if (!best || start > new Date(best.period_start).getTime()) {
        best = p;
      }
    }
  }

  return best;
}

/**
 * Comprehensive billing summary for a per_invoice license.
 * Used by ALL surfaces to get a single consistent view.
 *
 * Requires database models to be passed in (keeps this function importable from any context).
 */
export async function getLicenseBillingSummary(
  licenseId: string,
  models: {
    LicenseBillingPeriod: any;
    BillingUsage: any;
    BillingAdjustment: any;
    LicensePayment: any;
  },
  now: Date = new Date()
) {
  const { LicenseBillingPeriod, BillingUsage, BillingAdjustment, LicensePayment } = models;

  // Load all periods and payments
  const allPeriods = await LicenseBillingPeriod.find({ license_id: licenseId })
    .sort({ period_start: 1 }).lean();
  const rawPayments = await LicensePayment.find({ license_id: licenseId }).lean();
  const recurringPayments = (rawPayments as any[]).filter((p: any) => !isSetupPayment(p));

  // Determine current period by TIME
  const currentPeriod = getCurrentBillingPeriod(allPeriods, now);

  // Categorize periods BY TIME, NOT BY PAYMENT STATUS
  const nowMs = now.getTime();
  const accruedPeriods = allPeriods.filter((p: any) =>
    new Date(p.period_start).getTime() <= nowMs
  );
  const futurePeriods = allPeriods.filter((p: any) =>
    new Date(p.period_start).getTime() > nowMs
  );
  const accruedPeriodIds = accruedPeriods.map((p: any) => p.id);
  const futurePeriodIds = futurePeriods.map((p: any) => p.id);

  // ── Per-period usage aggregation (use unit_count so all metered units match across all views) ──
  const usageByPeriodAgg = await BillingUsage.aggregate([
    { $match: { license_id: licenseId } },
    {
      $group: {
        _id: "$billing_period_id",
        count: { $sum: { $ifNull: ["$unit_count", 1] } },
        total: { $sum: "$amount" },
      },
    },
  ]);
  const usageByPeriod: Record<string, { count: number; total: number }> = {};
  let totalAllUsageCount = 0;
  let totalAllUsageAmount = 0;
  usageByPeriodAgg.forEach((u: any) => {
    usageByPeriod[u._id] = { count: u.count, total: u.total };
    totalAllUsageCount += u.count;
    totalAllUsageAmount += u.total;
  });

  // Include any period that has started OR already has recorded usage (prevents hiding metered bills)
  const effectiveAccruedPeriodIds = Array.from(
    new Set([
      ...accruedPeriodIds,
      ...Object.keys(usageByPeriod).filter((pid) => (usageByPeriod[pid]?.count || 0) > 0),
    ])
  );

  // ── Accrued usage (past+current periods + any period with metered usage) ──
  let accruedUsageCount = 0;
  let accruedUsageAmount = 0;
  for (const pid of effectiveAccruedPeriodIds) {
    const u = usageByPeriod[pid];
    if (u) {
      accruedUsageCount += u.count;
      accruedUsageAmount += u.total;
    }
  }
  // Safety invariant: never underreport below total metered BillingUsage for this license
  if (totalAllUsageCount > accruedUsageCount) {
    accruedUsageCount = totalAllUsageCount;
    accruedUsageAmount = totalAllUsageAmount;
  }

  // ── Adjustments on accrued periods + account-level adjustments (billing_period_id: null) ──
  const adjustments = await BillingAdjustment.find({
    license_id: licenseId,
    $or: [
      { billing_period_id: { $in: effectiveAccruedPeriodIds } },
      { billing_period_id: null },
      { billing_period_id: { $exists: false } },
    ],
  }).lean();
  const adjustmentDebits = (adjustments as any[])
    .filter((a: any) => a.type === "debit")
    .reduce((sum: number, a: any) => sum + a.amount, 0);
  const adjustmentCredits = (adjustments as any[])
    .filter((a: any) => a.type === "credit" || a.type === "waiver")
    .reduce((sum: number, a: any) => sum + a.amount, 0);

  // ── Payments applied to accrued balance (handles both single-period and multi-period allocations) ──
  const accruedIdSet = new Set(effectiveAccruedPeriodIds);
  const futureOnlyIdSet = new Set(futurePeriodIds.filter((id: string) => !accruedIdSet.has(id)));
  const isPaymentForAccrued = (p: any): boolean => {
    if (accruedIdSet.has(p.billing_period_id)) return true;
    if (Array.isArray(p.billing_period_ids) && p.billing_period_ids.some((id: string) => accruedIdSet.has(id))) {
      return true;
    }
    return !futureOnlyIdSet.has(p.billing_period_id);
  };
  const paymentsAppliedToAccrued = recurringPayments
    .filter(isPaymentForAccrued)
    .reduce((sum: number, p: any) => sum + (p.amount_paid || 0), 0);

  // Payments misallocated solely to future periods (informational)
  const paymentsMisallocatedToFuture = recurringPayments
    .filter((p: any) => !isPaymentForAccrued(p) && futureOnlyIdSet.has(p.billing_period_id))
    .reduce((sum: number, p: any) => sum + (p.amount_paid || 0), 0);

  // ── Account Outstanding ──
  // outstanding = accrued_charges + debits - credits - payments_on_accrued
  const accruedCharges = accruedUsageAmount + adjustmentDebits - adjustmentCredits;
  const accountOutstanding = Math.max(0, accruedCharges - paymentsAppliedToAccrued);

  // ── Derive effective status for each accrued period ──
  const paymentsByPeriod: Record<string, number> = {};
  recurringPayments.forEach((p: any) => {
    paymentsByPeriod[p.billing_period_id] = (paymentsByPeriod[p.billing_period_id] || 0) + (p.amount_paid || 0);
  });

  // For display: periods that actually still have unpaid balance or active unpaid status
  const unpaidPeriods = accruedPeriods.filter((p: any) => {
    const u = usageByPeriod[p.id];
    const paid = Math.max(Number(p.amount_paid || 0), paymentsByPeriod[p.id] || 0);
    if (u && u.total > paid) return true;
    return p.status !== "paid" && p.status !== "waived";
  });

  return {
    currentPeriod,
    nextPeriod: futurePeriods[0] || null,

    // Accrued usage (past+current periods, by TIME)
    accruedUsageCount,
    accruedUsageAmount,

    // Adjustments
    adjustmentDebits,
    adjustmentCredits,

    // Payments
    paymentsAppliedToAccrued,
    paymentsMisallocatedToFuture,

    // Account-level outstanding (ONE canonical number)
    accountOutstanding,

    // Period metadata
    allPeriods,
    accruedPeriods,
    unpaidPeriods,
    futurePeriods,

    // Per-period breakdown
    usageByPeriod,
    paymentsByPeriod,

    // Full payment history (includes setup + recurring receipts)
    paymentHistory: rawPayments,
  };
}

/**
 * Derives the effective financial status for a per_invoice billing period.
 * Does NOT trust stored status — computes from actual ledger data.
 */
export function deriveEffectiveStatus(
  usageAmount: number,
  paymentsApplied: number,
): "unpaid" | "partially_paid" | "paid" | "no_activity" {
  if (usageAmount <= 0 && paymentsApplied <= 0) return "no_activity";
  if (usageAmount <= 0 && paymentsApplied > 0) return "paid"; // overpayment edge
  if (paymentsApplied <= 0) return "unpaid";
  if (paymentsApplied < usageAmount) return "partially_paid";
  return "paid";
}
