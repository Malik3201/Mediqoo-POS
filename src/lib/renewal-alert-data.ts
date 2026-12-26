import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import Client from "@/models/Client";
import Project from "@/models/Project";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import BillingUsage from "@/models/BillingUsage";
import BillingAdjustment from "@/models/BillingAdjustment";
import LicensePayment from "@/models/LicensePayment";
import {
  getLicenseBillingSummary,
  isRecurringBillingEnabled,
  isSetupPayment,
  resolveBillingModel,
} from "@/lib/billing";
import { buildRenewalReminderMessage, RenewalAlertBillingItem } from "@/lib/renewal-message";
import {
  buildRenewalCopyUrl,
  formatPktDate,
  getAdminBaseUrl,
  getPktDayKey,
  getPktDaysDifference,
  normalizePakistanWhatsAppPhone,
} from "@/lib/renewal-copy-token";

export interface RenewalAlertSnapshot {
  licenseId: string;
  pharmacyName: string;
  projectName: string;
  clientName: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  licenseKey: string;
  seats: number;
  licenseStatus: string;
  expiresAtIso: string | null;
  expiryDayKey: string;
  expiryFormatted: string;
  daysUntilExpiry: number | null;
  currency: string;
  isRecurring: boolean;
  billingModel: "fixed" | "per_invoice" | "setup";
  billingModelLabel: string;
  setupType: "none" | "installation" | "lifetime";
  cycleLabel: string;
  rateDisplay: string;
  amountDue: number;
  payableAmount: number;
  unpaidInvoiceCount: number;
  unpaidPeriodCount: number;
  graceDays: number;
  reminderMessage: string;
  whatsappUrl: string | null;
  copyUrl: string;
  manageUrl: string;
}

/**
 * Builds an authoritative, customer-facing renewal alert snapshot for a license,
 * matching the exact calculations used in /billing and buildRenewalReminderMessage().
 */
export async function buildRenewalAlertSnapshot(
  licenseId: string,
  now: Date = new Date()
): Promise<RenewalAlertSnapshot | null> {
  await connectToDatabase();

  const license: any = await License.findOne({ id: licenseId }).lean();
  if (!license) return null;

  const [client, project]: [any, any] = await Promise.all([
    license.client_id ? Client.findOne({ id: license.client_id }).lean() : Promise.resolve(null),
    license.project_id ? Project.findOne({ id: license.project_id }).lean() : Promise.resolve(null),
  ]);

  const billing = license.billing || {};
  const currency = String(billing.currency || "PKR").trim();
  const isRecurring = isRecurringBillingEnabled(billing);
  const resolvedModel = resolveBillingModel(billing);
  const setupType: "none" | "installation" | "lifetime" =
    billing.setup_type === "installation" || billing.setup_type === "lifetime"
      ? billing.setup_type
      : "none";

  const setupFee =
    setupType === "lifetime"
      ? Math.max(0, Number(billing.lifetime_amount || 0))
      : setupType === "installation"
      ? Math.max(0, Number(billing.installation_charges || 0))
      : 0;
  const setupPaid = Math.max(0, Number(billing.setup_paid_amount || 0));
  const setupOutstanding = setupType !== "none" ? Math.max(0, setupFee - setupPaid) : 0;

  let totalUnpaidAmountDue = 0;
  let totalUnpaidInvoiceCount = 0;
  let unpaidPeriods: any[] = [];

  if (!isRecurring) {
    totalUnpaidAmountDue = setupOutstanding;
  } else if (resolvedModel === "per_invoice") {
    const summary = await getLicenseBillingSummary(
      license.id,
      { LicenseBillingPeriod, BillingUsage, BillingAdjustment, LicensePayment },
      now
    );
    totalUnpaidAmountDue = Math.max(0, Math.round(Number(summary.accountOutstanding || 0) * 100) / 100);
    unpaidPeriods = (summary.unpaidPeriods || []).map((bp: any) => ({
      ...bp,
      invoice_count: Number(summary.usageByPeriod?.[bp.id]?.count || 0),
    }));
    totalUnpaidInvoiceCount = unpaidPeriods.reduce(
      (sum: number, bp: any) => sum + Number(bp.invoice_count || 0),
      0
    );
  } else {
    const [periods, payments]: [any[], any[]] = await Promise.all([
      LicenseBillingPeriod.find({ license_id: license.id }).sort({ period_start: 1 }).lean(),
      LicensePayment.find({ license_id: license.id }).lean(),
    ]);
    const nowMs = now.getTime();
    const accrued = periods.filter((p) => new Date(p.period_start).getTime() <= nowMs);
    const paidByPeriod = new Map<string, number>();
    for (const p of payments) {
      if (isSetupPayment(p)) continue;
      if (p.billing_period_id) {
        paidByPeriod.set(
          p.billing_period_id,
          (paidByPeriod.get(p.billing_period_id) || 0) + Number(p.amount_paid || 0)
        );
      }
    }
    for (const bp of accrued) {
      if (bp.status === "paid" || bp.status === "waived") continue;
      const paid = Math.max(Number(bp.amount_paid || 0), paidByPeriod.get(bp.id) || 0);
      const out = Math.max(0, Number(bp.amount_due || 0) - paid);
      if (out > 0) {
        totalUnpaidAmountDue += out;
        unpaidPeriods.push(bp);
      }
    }
    totalUnpaidAmountDue = Math.round(totalUnpaidAmountDue * 100) / 100;
  }

  const pharmacyName = String(
    project?.branding?.store_name || project?.name || client?.name || "Pharmacy"
  ).trim();
  const projectName = String(project?.name || pharmacyName).trim();
  const clientName = String(client?.name || pharmacyName).trim();
  const contactName = String(client?.contact_name || "").trim();
  const contactPhone = String(client?.contact_phone || "").trim();
  const contactEmail = String(client?.contact_email || "").trim();
  const address = String(client?.address || "").trim();

  const fixedAmount = Math.max(0, Number(billing.amount || 0));
  const ratePerInvoice = Number(billing.rate_per_invoice ?? 1);
  const cycleLabel = billing.cycle === "yearly" ? "Yearly" : "Monthly";
  const payableAmount =
    !isRecurring
      ? totalUnpaidAmountDue > 0
        ? totalUnpaidAmountDue
        : setupFee
      : resolvedModel === "per_invoice"
      ? totalUnpaidAmountDue
      : totalUnpaidAmountDue > 0
      ? totalUnpaidAmountDue
      : fixedAmount;

  const billingModel: "fixed" | "per_invoice" | "setup" = !isRecurring
    ? "setup"
    : resolvedModel === "per_invoice"
    ? "per_invoice"
    : "fixed";

  const billingModelLabel = !isRecurring
    ? setupType === "lifetime"
      ? "Lifetime License"
      : "One-Time Installation"
    : resolvedModel === "per_invoice"
    ? "Pay Per Invoice"
    : `Fixed ${cycleLabel}`;

  const rateDisplay = !isRecurring
    ? `${currency} ${setupFee.toLocaleString()} (One-Time)`
    : resolvedModel === "per_invoice"
    ? `${currency} ${ratePerInvoice.toLocaleString()} / invoice`
    : `${currency} ${fixedAmount.toLocaleString()} / ${billing.cycle === "yearly" ? "year" : "month"}`;

  const alertItem: RenewalAlertBillingItem & { unpaidPeriods?: any[] } = {
    license: {
      id: license.id,
      license_key: license.license_key,
      expires_at: license.expires_at || null,
      projects: {
        name: project?.name || null,
        branding: project?.branding || null,
      },
      clients: {
        name: client?.name || null,
        contact_name: client?.contact_name || null,
      },
      billing: {
        model: resolvedModel,
        amount: fixedAmount,
        rate_per_invoice: ratePerInvoice,
        currency,
        cycle: billing.cycle || "monthly",
      },
    },
    isRecurring,
    setupType,
    setupFee,
    totalUnpaidAmountDue,
    totalUnpaidInvoiceCount,
    unpaidPeriods,
  };

  const reminderMessage = buildRenewalReminderMessage(alertItem, now);
  const waDigits = normalizePakistanWhatsAppPhone(contactPhone);
  const whatsappUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(reminderMessage)}`
    : null;

  const expiresAtIso = license.expires_at ? new Date(license.expires_at).toISOString() : null;
  const expiryDayKey = license.expires_at ? getPktDayKey(license.expires_at) : "none";
  const expiryFormatted = formatPktDate(license.expires_at);
  const daysUntilExpiry = license.expires_at ? getPktDaysDifference(license.expires_at, now) : null;
  const copyUrl = buildRenewalCopyUrl(license.id, license.expires_at || now);
  const manageUrl = `${getAdminBaseUrl()}/billing`;

  return {
    licenseId: license.id,
    pharmacyName,
    projectName,
    clientName,
    contactName,
    contactPhone,
    contactEmail,
    address,
    licenseKey: String(license.license_key || ""),
    seats: Math.max(1, Number(license.seats || 1)),
    licenseStatus: String(license.status || "active"),
    expiresAtIso,
    expiryDayKey,
    expiryFormatted,
    daysUntilExpiry,
    currency,
    isRecurring,
    billingModel,
    billingModelLabel,
    setupType,
    cycleLabel,
    rateDisplay,
    amountDue: totalUnpaidAmountDue,
    payableAmount,
    unpaidInvoiceCount: totalUnpaidInvoiceCount,
    unpaidPeriodCount: unpaidPeriods.length,
    graceDays: Math.max(0, Number(billing.grace_days ?? 3)),
    reminderMessage,
    whatsappUrl,
    copyUrl,
    manageUrl,
  };
}
