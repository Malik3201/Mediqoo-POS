import {
  resolveBillingModel,
  resolveBillingPeriod,
  isWithinLegitimateUseWindow,
  isRecurringBillingEnabled,
} from "./billing";
import { ensureActivePerInvoicePeriod } from "./per-invoice-reconcile";
import LicenseBillingPeriod from "../models/LicenseBillingPeriod";
import BillingUsage from "../models/BillingUsage";

export type MeteringResult =
  | { status: "skipped"; reason?: string }
  | { status: "accepted"; billing_period_id: string; rate: number; amount: number }
  | { status: "duplicate"; billing_period_id: string }
  | { status: "rejected"; reason: string };

export interface MeteringArgs {
  license: any;
  seat?: any;
  invoiceUuid: string;
  invoiceNumber?: string;
  occurredAt: Date;
  receivedAt?: Date;
  terminalId?: string;
  terminalNumber?: number;
}

/**
 * Idempotently meters usage for a finalized invoice if the license is on per_invoice billing.
 * Uses a unique index on { license_id, invoice_uuid } to safely handle duplicates.
 *
 * Throws on unexpected DB/transient errors so callers can return HTTP 500 and POS retries cleanly
 * rather than marking valid invoices as permanent_failed.
 */
export async function meterFinalizedInvoiceUsage({
  license,
  seat,
  invoiceUuid,
  invoiceNumber,
  occurredAt,
  receivedAt,
  terminalId,
  terminalNumber,
}: MeteringArgs): Promise<MeteringResult> {
  // 1. Verify recurring billing is enabled and model is per_invoice
  if (!isRecurringBillingEnabled(license.billing)) {
    return { status: "skipped", reason: "billing_disabled" };
  }

  const billingModel = resolveBillingModel(license.billing);
  if (billingModel !== "per_invoice") {
    return { status: "skipped", reason: "not_per_invoice" };
  }

  // 2. Validate inputs
  if (!invoiceUuid || typeof invoiceUuid !== "string") {
    return { status: "rejected", reason: "missing_invoice_uuid" };
  }
  if (isNaN(occurredAt.getTime())) {
    return { status: "rejected", reason: "invalid_occurred_at" };
  }

  // 3. Fast-path duplicate check
  const existing = await BillingUsage.findOne({
    license_id: license.id,
    invoice_uuid: invoiceUuid,
  }).lean();

  if (existing) {
    return { status: "duplicate", billing_period_id: existing.billing_period_id };
  }

  // 4. Resolve legitimate use window and billing period
  // For backdated Historical Posted Invoices (Rule 43) entered while on an active per_invoice plan,
  // use receivedAt (or now) for period attribution if occurredAt predates license issuance.
  const issuedMs = license.issued_at ? new Date(license.issued_at).getTime() : 0;
  const CLOCK_SKEW_BUFFER_MS = 24 * 60 * 60 * 1000;
  const effectiveMatchDate =
    issuedMs > 0 && occurredAt.getTime() < issuedMs - CLOCK_SKEW_BUFFER_MS
      ? (receivedAt && !isNaN(receivedAt.getTime()) ? receivedAt : new Date())
      : occurredAt;

  let allPeriods = await LicenseBillingPeriod.find({
    license_id: license.id,
  })
    .sort({ period_start: 1 })
    .lean();

  const graceDays = license.billing?.grace_days ?? 0;

  let inWindow =
    allPeriods.length > 0 &&
    isWithinLegitimateUseWindow(effectiveMatchDate, license.issued_at, allPeriods, graceDays);
  let resolution = inWindow
    ? resolveBillingPeriod(effectiveMatchDate, allPeriods, graceDays, license.billing)
    : ({ ok: false, reason: "no_period_found" } as const);

  // Auto-heal broken cron periods or renewal coverage gaps ONCE for active per_invoice licenses!
  // Only auto-provision if the match date is NOT explicitly covered by a historical "fixed" period.
  const coveredByExplicitFixed =
    !resolution.ok && resolution.reason === "not_per_invoice" && allPeriods.some((p: any) => {
      if (p.billing_model !== "fixed") return false;
      const s = new Date(p.period_start).getTime();
      const e = new Date(p.period_end).getTime();
      const ts = effectiveMatchDate.getTime();
      return ts >= s && ts <= e;
    });

  if ((!inWindow || !resolution.ok) && !coveredByExplicitFixed && license.status !== "revoked") {
    const healed = await ensureActivePerInvoicePeriod(license, undefined, effectiveMatchDate);
    if (healed.repairedPeriods > 0 || healed.createdPeriods > 0) {
      allPeriods = await LicenseBillingPeriod.find({
        license_id: license.id,
      })
        .sort({ period_start: 1 })
        .lean();
      inWindow =
        allPeriods.length > 0 &&
        isWithinLegitimateUseWindow(effectiveMatchDate, license.issued_at, allPeriods, graceDays);
      resolution = inWindow
        ? resolveBillingPeriod(effectiveMatchDate, allPeriods, graceDays, license.billing)
        : ({ ok: false, reason: "no_period_found" } as const);
    }
  }

  if (allPeriods.length === 0) {
    return { status: "rejected", reason: "no_billing_periods" };
  }

  if (!inWindow) {
    return { status: "rejected", reason: "outside_legitimate_use" };
  }

  if (!resolution.ok) {
    return { status: "rejected", reason: resolution.reason };
  }

  // 5. Server determines rate and amount
  const rate =
    typeof resolution.rate_snapshot === "number" && resolution.rate_snapshot > 0 && isFinite(resolution.rate_snapshot)
      ? resolution.rate_snapshot
      : Number(license.billing?.rate_per_invoice || 0);
  if (typeof rate !== "number" || rate <= 0 || !isFinite(rate)) {
    return { status: "rejected", reason: "invalid_rate_snapshot" };
  }

  const unitCount = 1;
  const amount = unitCount * rate;

  // 6. Create BillingUsage idempotently
  try {
    await BillingUsage.create({
      client_id: license.client_id,
      license_id: license.id,
      invoice_uuid: invoiceUuid,
      invoice_number_snapshot: typeof invoiceNumber === "string" ? invoiceNumber.slice(0, 50) : "",
      terminal_id: terminalId || seat?.machine_id || "",
      terminal_number: typeof terminalNumber === "number" ? terminalNumber : (seat?.terminal_number || null),
      occurred_at: occurredAt,
      received_at: receivedAt && !isNaN(receivedAt.getTime()) ? receivedAt : new Date(),
      billing_period_id: resolution.period_id,
      billing_cycle_start: resolution.period_start,
      billing_cycle_end: resolution.period_end,
      unit_count: unitCount,
      rate_snapshot: rate,
      amount,
    });

    return {
      status: "accepted",
      billing_period_id: resolution.period_id,
      rate,
      amount,
    };
  } catch (err: any) {
    // 11000 = duplicate key error (race condition)
    if (err.code === 11000) {
      const dup = await BillingUsage.findOne({
        license_id: license.id,
        invoice_uuid: invoiceUuid,
      }).lean();
      return {
        status: "duplicate",
        billing_period_id: dup?.billing_period_id || resolution.period_id,
      };
    }
    throw err;
  }
}
