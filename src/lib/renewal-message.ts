import { differenceInDays, format, startOfDay } from "date-fns";

export interface RenewalAlertBillingItem {
  license: {
    id: string;
    license_key?: string | null;
    expires_at?: string | Date | null;
    projects?: {
      name?: string | null;
      branding?: {
        store_name?: string | null;
      } | null;
    } | null;
    clients?: {
      name?: string | null;
      contact_name?: string | null;
    } | null;
    billing?: {
      model?: "fixed" | "per_invoice" | string | null;
      amount?: number | null;
      rate_per_invoice?: number | null;
      currency?: string | null;
      cycle?: "monthly" | "yearly" | string | null;
    } | null;
  };
  isRecurring?: boolean;
  setupType?: string;
  setupFee?: number;
  totalUnpaidAmountDue?: number;
  totalUnpaidInvoiceCount?: number;
}

/**
 * Resolves the formatted charge description and payable amount label across
 * Fixed, Per-Invoice, and Installation/Lifetime billing models.
 */
function resolveRenewalCharges(item: RenewalAlertBillingItem) {
  const billing = item.license?.billing;
  const currency = (billing?.currency || "PKR").trim();
  const isRecurring = item.isRecurring !== false;
  const isPerInvoice = isRecurring && billing?.model === "per_invoice";
  const ratePerInvoice = Number(billing?.rate_per_invoice ?? 1);
  const fixedPlanAmount = Math.max(0, Number(billing?.amount || 0));
  const unpaidDue = Math.max(0, Number(item.totalUnpaidAmountDue || 0));
  const unpaidPeriodsOnly = (item as any).unpaidPeriods;
  const derivedUnpaidInvoices = Array.isArray(unpaidPeriodsOnly)
    ? unpaidPeriodsOnly.reduce((sum: number, bp: any) => sum + Number(bp?.invoice_count || 0), 0)
    : Number(item.totalUnpaidInvoiceCount || 0);
  const unpaidInvoices = Math.max(0, derivedUnpaidInvoices);
  const cycleAdjective = billing?.cycle === "yearly" ? "annual" : "monthly";

  if (!isRecurring) {
    const payable = unpaidDue > 0 ? unpaidDue : Math.max(0, Number(item.setupFee || 0));
    const setupLabel = item.setupType === "lifetime" ? "lifetime license" : "installation & setup";
    return {
      payable,
      currency,
      chargePhrase: `${setupLabel} charges (${currency} ${payable.toLocaleString()})`,
      feeDisplay: `${currency} ${payable.toLocaleString()}`,
    };
  }

  if (isPerInvoice) {
    if (unpaidDue > 0) {
      const countsMatchDue =
        unpaidInvoices > 0 && Math.abs(unpaidInvoices * ratePerInvoice - unpaidDue) < 1;
      const invoiceBreakdown = countsMatchDue
        ? `${unpaidInvoices.toLocaleString()} invoices @ ${currency} ${ratePerInvoice.toLocaleString()}/inv`
        : `${currency} ${ratePerInvoice.toLocaleString()}/inv`;
      return {
        payable: unpaidDue,
        currency,
        chargePhrase: `per-invoice renewal charges (${currency} ${ratePerInvoice.toLocaleString()}/invoice)`,
        feeDisplay: `${currency} ${unpaidDue.toLocaleString()} (${invoiceBreakdown})`,
      };
    }

    return {
      payable: 0,
      currency,
      chargePhrase: `per-invoice renewal charges (${currency} ${ratePerInvoice.toLocaleString()}/invoice)`,
      feeDisplay: `${currency} ${ratePerInvoice.toLocaleString()}/invoice (${currency} 0 pending)`,
    };
  }

  // Fixed monthly/yearly subscription
  const payable = unpaidDue > 0 ? unpaidDue : fixedPlanAmount;
  const planAmountForPhrase = fixedPlanAmount > 0 ? fixedPlanAmount : payable;
  return {
    payable,
    currency,
    chargePhrase: `fixed ${cycleAdjective} renewal charges (${currency} ${planAmountForPhrase.toLocaleString()})`,
    feeDisplay: `${currency} ${payable.toLocaleString()}`,
  };
}

/**
 * Formats a runtime expiry/urgency phrase based on current wall-clock time vs `expires_at`.
 */
function resolveRuntimeExpiryStatusPhrase(
  expiresAtRaw: string | Date | null | undefined,
  pharmacyName: string,
  chargePhrase: string,
  payable: number,
  currency: string,
  now: Date
): string {
  if (!expiresAtRaw) {
    return `Your AivraSol POS software license for ${pharmacyName} has an outstanding balance of ${currency} ${payable.toLocaleString()}. To avoid any service interruption, please clear your ${chargePhrase}.`;
  }

  const expiryDate = new Date(expiresAtRaw);
  if (Number.isNaN(expiryDate.getTime())) {
    return `Your AivraSol POS software license for ${pharmacyName} requires renewal. To avoid any service interruption, please clear your ${chargePhrase} to renew your license.`;
  }

  const todayStart = startOfDay(now);
  const expiryStart = startOfDay(expiryDate);
  const daysDiff = differenceInDays(expiryStart, todayStart);
  const formattedDate = format(expiryDate, "dd/MM/yyyy");

  if (daysDiff < 0) {
    const daysAgo = Math.abs(daysDiff);
    const agoText = `${daysAgo} ${daysAgo === 1 ? "day" : "days"} ago`;
    return `Your AivraSol POS software license for ${pharmacyName} expired ${agoText} (on ${formattedDate}). To avoid any service interruption and restore uninterrupted operations, please clear your ${chargePhrase} to renew your license.`;
  }

  if (daysDiff === 0) {
    const msRemaining = expiryDate.getTime() - now.getTime();
    const hoursRemaining = Math.ceil(msRemaining / (60 * 60 * 1000));
    const todayDetail =
      msRemaining <= 0
        ? `expired earlier today (${formattedDate})`
        : hoursRemaining > 1
        ? `is expiring today (in ~${hoursRemaining} hours, on ${formattedDate})`
        : `is expiring today (${formattedDate})`;
    return `Your AivraSol POS software license for ${pharmacyName} ${todayDetail}. To avoid any service interruption, please clear your ${chargePhrase} to renew your license.`;
  }

  if (daysDiff === 1) {
    return `Your AivraSol POS software license for ${pharmacyName} is expiring in 1 day (tomorrow, ${formattedDate}). To avoid any service interruption, please clear your ${chargePhrase} to renew your license.`;
  }

  if (daysDiff <= 30) {
    return `Your AivraSol POS software license for ${pharmacyName} is expiring in ${daysDiff} days (on ${formattedDate}). To avoid any service interruption, please clear your ${chargePhrase} to renew your license.`;
  }

  return `Your AivraSol POS software license for ${pharmacyName} has a pending due of ${currency} ${payable.toLocaleString()} (license valid until ${formattedDate}). To avoid any service interruption, please clear your ${chargePhrase}.`;
}

/**
 * Generates a polite, ready-to-send renewal reminder paragraph for pharmacy owners.
 */
export function buildRenewalReminderMessage(
  item: RenewalAlertBillingItem,
  now: Date = new Date()
): string {
  const pharmacyName = (
    item.license?.projects?.branding?.store_name ||
    item.license?.projects?.name ||
    item.license?.clients?.name ||
    "your pharmacy"
  ).trim();

  const rawContact = (item.license?.clients?.contact_name || "").trim();
  const rawClient = (item.license?.clients?.name || "").trim();
  const ownerName =
    rawContact ||
    (rawClient && rawClient.toLowerCase() !== pharmacyName.toLowerCase()
      ? rawClient
      : "Valued Partner");

  const licenseKey = (item.license?.license_key || "—").trim();
  const { payable, currency, chargePhrase, feeDisplay } = resolveRenewalCharges(item);
  const statusParagraph = resolveRuntimeExpiryStatusPhrase(
    item.license?.expires_at,
    pharmacyName,
    chargePhrase,
    payable,
    currency,
    now
  );

  return [
    "Assalamu Alaikum,",
    "",
    `Dear ${ownerName},`,
    statusParagraph,
    "",
    `License: ${licenseKey}`,
    "Easypaisa: 03201051856",
    "Name: Abdur Rehman",
    `Fee: ${feeDisplay}`,
    "",
    "Kindly share the payment screenshot after transfer so we can renew your license promptly.",
    "",
    "Thank you for choosing AivraSol.",
  ].join("\n");
}
