"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Printer,
  Download,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Building2,
  KeyRound,
  CreditCard,
  Mail,
  Loader2,
  X,
} from "lucide-react";
import {
  VOUCHER_TERMS_TITLE,
  VOUCHER_SATISFACTION_TERM,
  VOUCHER_CONFIDENTIALITY_TERM,
  getVoucherHeaderMeta,
  hasAcceptanceTerms,
  formatRecurringPlanSummary,
  formatVoucherProviderName,
} from "@/lib/voucher-presentation";

interface RenewalVoucherModalProps {
  open: boolean;
  onClose: () => void;
  voucherId?: string | null;
  initialVoucher?: any | null;
}

// Handwritten cursive fountain-pen vector paths representing the signature of Abdulrehman
export const ABDULREHMAN_SIGNATURE_PATHS = {
  mainStroke:
    "M 16 44 C 21 20, 31 6, 38 8 C 44 10, 39 34, 34 44 C 33 46, 42 26, 49 23 C 54 21, 52 36, 57 36 C 62 36, 67 11, 63 9 C 59 7, 56 35, 64 36 C 70 37, 75 23, 72 21 C 68 19, 67 35, 74 36 C 79 36, 82 26, 85 35 C 88 36, 94 11, 90 9 C 86 7, 84 35, 92 36 C 96 25, 102 24, 105 34 C 108 35, 114 24, 110 22 C 106 20, 105 35, 113 35 C 118 35, 124 10, 120 8 C 116 6, 115 35, 121 35 C 125 25, 129 25, 132 35 C 135 25, 140 25, 143 34 C 146 25, 151 25, 154 34 C 158 35, 164 24, 160 22 C 156 20, 155 35, 163 35 C 168 25, 173 25, 177 34 C 181 25, 187 26, 192 35 C 197 37, 206 31, 214 22",
  crossAndFlourish:
    "M 12 27 C 46 22, 92 19, 134 17 M 22 49 C 72 41, 146 38, 208 41 C 216 42, 188 49, 154 52",
  dots: "M 172 54 L 175 54 M 183 53 L 186 53",
};

function fmtDate(d: any): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function fmtDateTime(d: any): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtMoney(currency: string, val: any): string {
  const n = Number(val || 0);
  return `${currency || "PKR"} ${n.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function buildVoucherDisplay(voucher: any) {
  const currency =
    voucher?.financial_snapshot?.currency || voucher?.currency || "PKR";
  const lic = voucher?.license_snapshot || {};
  const per = voucher?.period_snapshot || {};
  const fin = voucher?.financial_snapshot || {};
  const pay = voucher?.payment_snapshot || {};
  const setup = voucher?.setup_snapshot || null;
  const headerMeta = getVoucherHeaderMeta(voucher);
  const showTerms = hasAcceptanceTerms(voucher);
  const planSummary = formatRecurringPlanSummary(voucher);

  const installCharge = Number(
    fin.installation_charge ?? setup?.installation_charges ?? 0
  );
  const lifetimeCharge = Number(
    fin.lifetime_charge ?? setup?.lifetime_amount ?? 0
  );
  const planCharge = Number(fin.plan_charge ?? 0);
  const usageCharge = Number(fin.invoice_overage_charge ?? 0);

  const recurringEnabled = setup
    ? Boolean(setup.recurring_enabled)
    : !headerMeta.isActivation;
  const nextPayDateRaw =
    setup?.next_payment_date ||
    (recurringEnabled && !per.is_lifetime
      ? per.new_expiry || voucher?.new_expiry
      : null);

  const nextPaymentLabel = !recurringEnabled
    ? "None (No Recurring Schedule)"
    : nextPayDateRaw
    ? fmtDate(nextPayDateRaw)
    : "Per License Expiry";

  return {
    currency,
    lic,
    per,
    fin,
    pay,
    setup,
    headerMeta,
    showTerms,
    planSummary,
    installCharge,
    lifetimeCharge,
    planCharge,
    usageCharge,
    recurringEnabled,
    nextPaymentLabel,
  };
}

function getStatusBadgeInfo(status?: string) {
  switch (status) {
    case "paid":
      return {
        label: "Paid",
        className:
          "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300",
        printBg: "#DCFCE7",
        printFg: "#15803D",
      };
    case "partially_paid":
      return {
        label: "Partially Paid",
        className:
          "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300",
        printBg: "#FEF3C7",
        printFg: "#B45309",
      };
    case "payment_pending":
      return {
        label: "Payment Pending",
        className:
          "bg-red-50 text-red-700 border-red-300 dark:bg-red-950/40 dark:text-red-300",
        printBg: "#FEE2E2",
        printFg: "#B91C1C",
      };
    case "unpaid":
    default:
      return {
        label: "Unpaid (Extension Only)",
        className:
          "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300",
        printBg: "#F1F5F9",
        printFg: "#475569",
      };
  }
}

export function RenewalVoucherModal({
  open,
  onClose,
  voucherId,
  initialVoucher,
}: RenewalVoucherModalProps) {
  const [voucher, setVoucher] = useState<any | null>(initialVoucher || null);
  const [loading, setLoading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialVoucher) {
      setVoucher(initialVoucher);
      setError(null);
      return;
    }
    if (!voucherId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/admin/vouchers/${encodeURIComponent(voucherId)}`)
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load voucher");
        }
        return res.json();
      })
      .then((data) => {
        if (!cancelled) {
          setVoucher(data.voucher);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Error loading voucher");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, voucherId, initialVoucher]);

  const handleDownloadPdf = () => {
    if (!voucher) return;
    const id = voucher.id || voucher.voucher_number || voucher.invoice_number;
    window.open(
      `/api/admin/vouchers/${encodeURIComponent(id)}?format=pdf`,
      "_blank"
    );
  };

  const handleSendEmail = async () => {
    if (!voucher) return;
    const id = voucher.id || voucher.voucher_number || voucher.invoice_number;
    setSendingEmail(true);
    try {
      const res = await fetch(
        `/api/admin/vouchers/${encodeURIComponent(id)}/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to email voucher to client.");
        return;
      }
      toast.success(
        `Official PDF voucher emailed to ${data.email || "client"}`
      );
      setVoucher((prev: any) =>
        prev
          ? {
              ...prev,
              email_status: "sent",
              email_sent_at: new Date().toISOString(),
            }
          : prev
      );
    } catch (err: any) {
      toast.error(err?.message || "Network error sending email");
    } finally {
      setSendingEmail(false);
    }
  };

  const handlePrint = () => {
    if (!voucher) return;
    const {
      currency,
      lic,
      per,
      fin,
      pay,
      headerMeta,
      showTerms,
      planSummary,
      installCharge,
      lifetimeCharge,
      planCharge,
      usageCharge,
      recurringEnabled,
      nextPaymentLabel,
    } = buildVoucherDisplay(voucher);
    const st = getStatusBadgeInfo(voucher.status);
    const voucherNo =
      voucher.voucher_number || voucher.invoice_number || voucher.id;

    const printWindow = window.open("", "_blank", "width=900,height=950");
    if (!printWindow) return;

    const financialRowsHtml = [
      installCharge > 0
        ? `<tr><td>Software Installation &amp; Onboarding Charges</td><td class="right">${fmtMoney(currency, installCharge)}</td></tr>`
        : "",
      lifetimeCharge > 0
        ? `<tr><td>Lifetime Software License Settlement (Perpetual Use)</td><td class="right">${fmtMoney(currency, lifetimeCharge)}</td></tr>`
        : "",
      lic.billing_model === "per_invoice" && (usageCharge > 0 || !headerMeta.isActivation)
        ? `<tr><td>Metered POS Invoice Usage (${fin.usage_invoice_count || 0} invoices @ ${fmtMoney(currency, fin.usage_rate || 0)}/invoice)</td><td class="right">${fmtMoney(currency, fin.invoice_overage_charge ?? (!installCharge && !lifetimeCharge ? fin.subtotal : 0) ?? 0)}</td></tr>`
        : planCharge > 0 || (!installCharge && !lifetimeCharge && (!headerMeta.isActivation || !recurringEnabled))
        ? `<tr><td>Subscription / Plan Charge (${lic.plan_label || planSummary || "Standard Cycle"})</td><td class="right">${fmtMoney(currency, planCharge || (!installCharge && !lifetimeCharge ? (fin.subtotal ?? 0) : 0))}</td></tr>`
        : "",
      recurringEnabled && headerMeta.isActivation
        ? `<tr><td>Configured Recurring Billing (${planSummary} • Next Due: ${nextPaymentLabel})</td><td class="right" style="color:#475569;">Scheduled</td></tr>`
        : "",
    ]
      .filter(Boolean)
      .join("");

    const termsBlockHtml = showTerms
      ? `<div style="margin-top: 12px; padding: 9px 12px; border: 1px solid #cbd5e1; border-left: 3px solid #EA580C; border-radius: 6px; background: #FFF7ED;">
          <div style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #0f172a; margin-bottom: 4px;">${VOUCHER_TERMS_TITLE}</div>
          <div style="font-size: 9px; line-height: 1.4; color: #334155; margin-bottom: 3px;">${VOUCHER_SATISFACTION_TERM}</div>
          <div style="font-size: 9px; line-height: 1.4; color: #334155;">${VOUCHER_CONFIDENTIALITY_TERM}</div>
        </div>`
      : "";

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>AivraSolPOS Voucher - ${voucherNo}</title>
  <style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    body { margin: 0; padding: 0; color: #0f172a; background: #fff; font-size: 12px; line-height: 1.45; }
    .voucher-sheet { position: relative; overflow: hidden; max-width: 780px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
    .top-bar { display: flex; height: 7px; width: 100%; }
    .top-bar-dark { width: 72%; background: #0C0E12; }
    .top-bar-orange { width: 28%; background: #EA580C; }
    .sheet-inner { position: relative; padding: 24px 28px; }
    .watermark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0; transform: rotate(-18deg); }
    .watermark-lockup { display: flex; align-items: center; gap: 14px; opacity: 0.085; }
    .watermark-lockup img { width: 320px; height: auto; object-fit: contain; }
    .watermark-div { width: 3px; height: 48px; background: #EA580C; border-radius: 99px; }
    .watermark-pos { font-size: 52px; font-weight: 800; color: #EA580C; letter-spacing: -0.03em; line-height: 1; }
    .content-layer { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 16px; }
    .brand-lockup { display: inline-flex; align-items: center; gap: 10px; }
    .brand-lockup img { height: 28px; width: auto; object-fit: contain; }
    .brand-div { width: 1.5px; height: 24px; background: #d6d3d1; border-radius: 99px; }
    .brand-pos { font-size: 25px; font-weight: 800; color: #EA580C; letter-spacing: -0.03em; line-height: 1; }
    .doc-title { font-size: 15px; font-weight: 700; color: #0f172a; text-align: right; }
    .doc-sub { font-size: 11px; color: #64748b; text-align: right; margin-top: 2px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; background: ${st.printBg}; color: ${st.printFg}; margin-top: 8px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
    .box { background: rgba(248, 250, 252, 0.28); border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; }
    .box-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #EA580C; margin-bottom: 6px; }
    .section-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #0f172a; margin: 16px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .kv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 20px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; background: rgba(255, 255, 255, 0.25); }
    .kv-row { display: flex; justify-content: space-between; font-size: 11.5px; padding: 2px 0; }
    .kv-key { color: #475569; }
    .kv-val { font-weight: 600; color: #0f172a; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }
    th { background: rgba(241, 245, 249, 0.5); color: #0f172a; border-top: 1px solid #cbd5e1; border-bottom: 2px solid #EA580C; text-align: left; padding: 8px 12px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    th.right, td.right { text-align: right; }
    td { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; background: transparent; }
    tr.total-row td { background: rgba(248, 250, 252, 0.4); font-weight: 700; }
    tr.paid-row td { background: rgba(255, 247, 237, 0.72); color: #C2410C; font-weight: 700; }
    tr.balance-row td { font-weight: 700; }
    .sig-row { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 18px; padding-top: 10px; }
    .sig-box { text-align: center; min-width: 220px; }
    .sig-line { border-top: 1.5px solid #334155; padding-top: 4px; font-size: 10.5px; font-weight: 700; color: #0f172a; }
    .sig-sub { font-size: 9.5px; color: #EA580C; font-weight: 600; }
    .footer { margin-top: 14px; padding-top: 10px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 10px; color: #64748b; }
    .disclaimer { margin-top: 6px; font-size: 9.5px; color: #64748b; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 5px; padding: 6px 10px; }
  </style>
</head>
<body>
  <div class="voucher-sheet">
    <div class="top-bar"><div class="top-bar-dark"></div><div class="top-bar-orange"></div></div>
    <div class="sheet-inner">
    <div class="watermark">
      <div class="watermark-lockup">
        <img src="/aivrasol-watermark-orange.png" alt="" />
        <div class="watermark-div"></div>
        <div class="watermark-pos">POS</div>
      </div>
    </div>
    <div class="content-layer">
      <div class="header">
        <div>
          <div class="brand-lockup">
            <img src="/aivrasol-wordmark-orange.png" alt="AivraSol" />
            <span class="brand-div"></span>
            <span class="brand-pos">POS</span>
          </div>
          <div style="font-size: 9.5px; font-weight: 700; letter-spacing: 0.12em; color: #64748B; text-transform: uppercase; margin-top: 5px;">Official Digital Voucher</div>
        </div>
        <div style="text-align: right;">
          <div class="doc-title">${headerMeta.title}</div>
          <div class="doc-sub">${headerMeta.subtitle}</div>
          <div style="margin-top: 6px; font-size: 12px;"><strong>Voucher #:</strong> ${voucherNo}</div>
          <div style="font-size: 11px; color: #64748b;">Issued: ${fmtDateTime(voucher.issued_at)}</div>
          <div class="badge">${st.label}</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="box">
          <div class="box-label">Issued By (Provider)</div>
          <div style="font-weight: 700; font-size: 13px; margin-bottom: 4px;">${formatVoucherProviderName(voucher.seller_snapshot?.name)}</div>
          <div>Support: ${voucher.seller_snapshot?.email || "support@aivrasol.com"}</div>
          <div>Website: ${voucher.seller_snapshot?.website || "www.aivrasol.com"}</div>
          <div>Location: ${voucher.seller_snapshot?.address || "Pakistan"}</div>
        </div>
        <div class="box">
          <div class="box-label">Pharmacy / License Holder</div>
          <div style="font-weight: 700; font-size: 13px; margin-bottom: 4px;">${voucher.client_snapshot?.name || "Pharmacy Client"}</div>
          <div>Contact: ${voucher.client_snapshot?.contact_name || "—"}</div>
          <div>Phone / Email: ${[voucher.client_snapshot?.phone, voucher.client_snapshot?.email].filter(Boolean).join(" • ") || "—"}</div>
          <div>Address: ${voucher.client_snapshot?.address || "—"}</div>
          <div style="font-size: 10.5px; color: #64748b; margin-top: 2px;">Tenant Ref: ${voucher.client_snapshot?.id || voucher.client_id}</div>
        </div>
      </div>

      <div class="section-title">Subscription &amp; License Details</div>
      <div class="kv-grid">
        <div class="kv-row"><span class="kv-key">Product:</span><span class="kv-val">${lic.product_name || "AivraSol Pharmacy POS"}</span></div>
        <div class="kv-row"><span class="kv-key">${headerMeta.isActivation ? "License Expiry:" : "Previous Expiry:"}</span><span class="kv-val">${headerMeta.isActivation ? (per.is_lifetime ? "Lifetime / Never" : fmtDate(per.new_expiry || voucher.new_expiry)) : per.previous_expiry ? fmtDate(per.previous_expiry) : "Initial / None"}</span></div>
        <div class="kv-row"><span class="kv-key">License Key:</span><span class="kv-val" style="font-family: monospace;">${lic.license_key_masked || lic.license_key || "—"}</span></div>
        <div class="kv-row"><span class="kv-key">${headerMeta.isActivation ? "Next Payment Date:" : "New Authoritative Expiry:"}</span><span class="kv-val" style="color: #EA580C;">${headerMeta.isActivation ? nextPaymentLabel : per.is_lifetime ? "Lifetime / Never" : fmtDate(per.new_expiry || voucher.new_expiry)}</span></div>
        <div class="kv-row"><span class="kv-key">Plan / Billing Model:</span><span class="kv-val">${planSummary}</span></div>
        <div class="kv-row"><span class="kv-key">${headerMeta.isActivation ? "Recurring Schedule:" : "Renewal Period:"}</span><span class="kv-val">${headerMeta.isActivation ? (recurringEnabled ? "Enabled" : "Not Required") : `${fmtDate(per.renewal_start)} → ${per.is_lifetime ? "Lifetime" : fmtDate(per.renewal_end || per.new_expiry)}`}</span></div>
        <div class="kv-row"><span class="kv-key">Allowed Terminals:</span><span class="kv-val">${lic.allowed_seats || 1} POS Seat(s)</span></div>
        <div class="kv-row"><span class="kv-key">${headerMeta.isActivation ? "Activation Scope:" : "Extension Duration:"}</span><span class="kv-val">${per.extension_duration_label || "Standard Cycle"}</span></div>
        <div class="kv-row"><span class="kv-key">Deployment:</span><span class="kv-val">${lic.project_name || "AivraSol Pharmacy POS"}</span></div>
        <div class="kv-row"><span class="kv-key">${headerMeta.isActivation ? "License Status:" : "Status After Renewal:"}</span><span class="kv-val" style="color: #15803D;">${lic.status_after_renewal || "Active"}</span></div>
      </div>

      <div class="section-title">Financial Breakdown</div>
      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th class="right">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${financialRowsHtml}
          ${
            Number(fin.arrears_included || 0) > 0
              ? `<tr><td>Arrears / Previous Balance Included</td><td class="right">${fmtMoney(currency, fin.arrears_included)}</td></tr>`
              : ""
          }
          <tr><td>Subtotal</td><td class="right">${fmtMoney(currency, fin.subtotal ?? voucher.subtotal ?? 0)}</td></tr>
          ${
            Number(fin.discount || 0) > 0
              ? `<tr><td>Discount / Waiver</td><td class="right">- ${fmtMoney(currency, fin.discount)}</td></tr>`
              : ""
          }
          ${
            Number(fin.tax || 0) > 0
              ? `<tr><td>Tax</td><td class="right">${fmtMoney(currency, fin.tax)}</td></tr>`
              : ""
          }
          <tr class="total-row"><td>Total Payable</td><td class="right">${fmtMoney(currency, fin.total_payable ?? voucher.total_due ?? 0)}</td></tr>
          <tr class="paid-row"><td>Amount Paid</td><td class="right">${fmtMoney(currency, fin.amount_paid ?? voucher.amount_paid ?? 0)}</td></tr>
          <tr class="balance-row"><td>Remaining Balance</td><td class="right">${fmtMoney(currency, fin.remaining_balance ?? voucher.balance ?? 0)}</td></tr>
        </tbody>
      </table>

      <div class="section-title">Payment &amp; Settlement Details</div>
      <div class="kv-grid">
        <div class="kv-row"><span class="kv-key">Payment Method:</span><span class="kv-val">${pay.payment_method || voucher.payment_method || "—"}</span></div>
        <div class="kv-row"><span class="kv-key">Payment Date:</span><span class="kv-val">${pay.paid_at ? fmtDateTime(pay.paid_at) : "No Payment Recorded"}</span></div>
        <div class="kv-row"><span class="kv-key">Transaction / Reference ID:</span><span class="kv-val">${pay.transaction_reference || voucher.payment_reference || "—"}</span></div>
        <div class="kv-row"><span class="kv-key">Processed By:</span><span class="kv-val">${pay.processed_by || "Super Admin"}</span></div>
        <div class="kv-row" style="grid-column: span 2;"><span class="kv-key">Remarks / Notes:</span><span class="kv-val">${pay.notes || "—"}</span></div>
      </div>

      ${termsBlockHtml}

      <div class="sig-row">
        <div style="font-size: 10.5px; color: #475569;">
          <div style="font-weight: 700; color: #EA580C; text-transform: uppercase; letter-spacing: 0.05em;">Digital Verification Record</div>
          <div style="font-family: monospace; margin-top: 2px;">Hash: ${voucher.verification_hash || voucherNo}</div>
          <div style="color: #64748b;">support@aivrasol.com • www.aivrasol.com</div>
        </div>
        <div class="sig-box">
          <svg viewBox="0 0 230 62" width="185" height="50" style="display: block; margin: 0 auto -4px;">
            <path d="${ABDULREHMAN_SIGNATURE_PATHS.mainStroke}" fill="none" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
            <path d="${ABDULREHMAN_SIGNATURE_PATHS.crossAndFlourish}" fill="none" stroke="#EA580C" stroke-width="1.6" stroke-linecap="round" />
            <path d="${ABDULREHMAN_SIGNATURE_PATHS.dots}" fill="none" stroke="#EA580C" stroke-width="2.4" stroke-linecap="round" />
          </svg>
          <div class="sig-line">Authorized &amp; Verified Signature</div>
          <div class="sig-sub">AivraSolPOS Billing &amp; Licensing Authority</div>
        </div>
      </div>

      <div class="footer">
        <div class="disclaimer">
          <strong>Disclaimer:</strong> This payment voucher is a digital receipt issued by AivraSolPOS for subscription and license verification only and is not valid for banking, tax, or official financial institution purposes.
        </div>
      </div>
    </div>
    </div>
  </div>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 250); };
  </script>
</body>
</html>`;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const display = voucher ? buildVoucherDisplay(voucher) : null;
  const currency = display?.currency || "PKR";
  const lic = display?.lic || {};
  const per = display?.per || {};
  const fin = display?.fin || {};
  const pay = display?.pay || {};
  const headerMeta = display?.headerMeta || getVoucherHeaderMeta(voucher);
  const showTerms = display?.showTerms || false;
  const planSummary = display?.planSummary || "";
  const installCharge = display?.installCharge || 0;
  const lifetimeCharge = display?.lifetimeCharge || 0;
  const planCharge = display?.planCharge || 0;
  const usageCharge = display?.usageCharge || 0;
  const recurringEnabled = display?.recurringEnabled ?? false;
  const nextPaymentLabel = display?.nextPaymentLabel || "—";
  const st = getStatusBadgeInfo(voucher?.status);
  const voucherNo =
    voucher?.voucher_number || voucher?.invoice_number || voucher?.id;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl max-h-[92svh] flex flex-col p-0 sm:p-0 gap-0 overflow-hidden [&>button]:hidden">
        <DialogHeader className="px-4 sm:px-5 py-3 border-b border-white/10 border-t-4 border-t-[#EA580C] bg-[#0C0E12] text-white shrink-0 space-y-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <DialogTitle className="text-sm sm:text-base font-semibold flex items-center gap-2 min-w-0 text-white">
              <ShieldCheck className="h-5 w-5 text-[#FB923C] shrink-0" />
              <span className="truncate">{headerMeta.title}</span>
            </DialogTitle>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {voucher && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs gap-1.5 bg-white text-slate-900 hover:bg-stone-100"
                    disabled={sendingEmail}
                    onClick={handleSendEmail}
                  >
                    {sendingEmail ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5" />
                    )}
                    {voucher.email_status === "sent" ? "Resend Email" : "Email Client"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs gap-1.5 bg-white text-slate-900 hover:bg-stone-100"
                    onClick={handlePrint}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </Button>
                  <Button
                    size="sm"
                    className="h-8 text-xs gap-1.5 bg-[#EA580C] hover:bg-[#C2410C] text-white"
                    onClick={handleDownloadPdf}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </Button>
                </>
              )}
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-zinc-300 hover:text-white hover:bg-white/10"
                onClick={onClose}
                aria-label="Close voucher"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 bg-[#F6F5F3] dark:bg-slate-950">
          {loading ? (
            <div className="py-20 text-center text-sm text-muted-foreground animate-pulse">
              Loading official AivraSolPOS voucher…
            </div>
          ) : error ? (
            <div className="py-16 text-center space-y-2">
              <AlertCircle className="h-8 w-8 text-destructive mx-auto" />
              <div className="text-sm font-medium text-destructive">{error}</div>
            </div>
          ) : !voucher ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No voucher selected.
            </div>
          ) : (
            <div className="relative bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
              {/* Top Obsidian & Orange Split Accent */}
              <div className="flex h-2 relative z-10">
                <div className="w-[72%] bg-[#0C0E12]" />
                <div className="w-[28%] bg-[#EA580C]" />
              </div>

              {/* Full-Page Pure Orange AivraSol | POS Watermark */}
              <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
                <div className="flex -rotate-[18deg] items-center gap-3 opacity-[0.08]">
                  <img
                    src="/aivrasol-watermark-orange.png"
                    alt=""
                    aria-hidden="true"
                    className="w-[240px] sm:w-[340px] h-auto object-contain"
                  />
                  <span className="h-9 sm:h-12 w-[3px] rounded-full bg-[#EA580C]" />
                  <span className="font-display text-4xl sm:text-5xl font-extrabold leading-none tracking-[-0.03em] text-[#EA580C]">
                    POS
                  </span>
                </div>
              </div>

              <div className="relative z-10 p-4 sm:p-6 space-y-5 sm:space-y-6">
                {/* 1. Brand Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-200 dark:border-slate-800">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2.5">
                      <img
                        src="/aivrasol-wordmark-orange.png"
                        alt="AivraSol"
                        className="h-7 sm:h-8 w-auto object-contain"
                      />
                      <span className="h-6 w-[1.5px] rounded-full bg-stone-300" />
                      <span className="font-display text-[26px] sm:text-[30px] font-extrabold leading-none tracking-[-0.03em] text-[#EA580C]">
                        POS
                      </span>
                    </div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Official Digital Voucher
                    </p>
                  </div>

                  <div className="sm:text-right space-y-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {headerMeta.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {headerMeta.subtitle}
                    </div>
                    <div className="pt-1 flex sm:justify-end items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded">
                        {voucherNo}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-xs font-semibold ${st.className}`}
                      >
                        {st.label}
                      </Badge>
                      {voucher.email_status === "sent" && (
                        <Badge
                          variant="outline"
                          className="text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300"
                        >
                          Emailed
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Issued: {fmtDateTime(voucher.issued_at)}
                    </div>
                  </div>
                </div>

                {/* 2. Issuer & Pharmacy / License Holder */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/25 dark:bg-slate-950/30 p-4 text-xs space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#EA580C] flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      Issued By (Provider)
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {formatVoucherProviderName(voucher.seller_snapshot?.name)}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Support:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {voucher.seller_snapshot?.email || "support@aivrasol.com"}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Website:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {voucher.seller_snapshot?.website || "www.aivrasol.com"}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Address:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {voucher.seller_snapshot?.address || "Pakistan"}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/25 dark:bg-slate-950/30 p-4 text-xs space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#EA580C] flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5" />
                      Pharmacy / License Holder
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {voucher.client_snapshot?.name || "Pharmacy Client"}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Owner / Contact:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {voucher.client_snapshot?.contact_name || "—"}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Phone / Email:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {[
                          voucher.client_snapshot?.phone,
                          voucher.client_snapshot?.email,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      Address:{" "}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {voucher.client_snapshot?.address || "—"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Tenant ID: {voucher.client_snapshot?.id || voucher.client_id}
                    </div>
                  </div>
                </div>

                {/* 3. Subscription & License Details */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-[#EA580C]" />
                    Subscription &amp; License Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 rounded-lg border border-slate-200 dark:border-slate-800 p-4 text-xs bg-transparent">
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">Product:</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {lic.product_name || "AivraSol Pharmacy POS"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">
                        {headerMeta.isActivation ? "License Expiry:" : "Previous Expiry:"}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {headerMeta.isActivation
                          ? per.is_lifetime
                            ? "Lifetime / Never"
                            : fmtDate(per.new_expiry || voucher.new_expiry)
                          : per.previous_expiry
                          ? fmtDate(per.previous_expiry)
                          : "Initial / None"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">License Key:</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {lic.license_key_masked || lic.license_key || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">
                        {headerMeta.isActivation ? "Next Payment Date:" : "New Expiry Date:"}
                      </span>
                      <span className="font-bold text-[#EA580C]">
                        {headerMeta.isActivation
                          ? nextPaymentLabel
                          : per.is_lifetime
                          ? "Lifetime / Never"
                          : fmtDate(per.new_expiry || voucher.new_expiry)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">Plan / Billing Model:</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {planSummary}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                      <span className="text-slate-500">
                        {headerMeta.isActivation ? "Recurring Schedule:" : "Renewal Window:"}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {headerMeta.isActivation
                          ? recurringEnabled
                            ? "Enabled"
                            : "Not Required"
                          : `${fmtDate(per.renewal_start)} → ${
                              per.is_lifetime
                                ? "Lifetime"
                                : fmtDate(per.renewal_end || per.new_expiry)
                            }`}
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Allowed Terminals:</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {lic.allowed_seats || 1} POS Seat(s)
                      </span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">
                        {headerMeta.isActivation ? "Activation Scope:" : "Extension Duration:"}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {per.extension_duration_label || "Standard Cycle"} (
                        <span className="text-emerald-600">
                          {lic.status_after_renewal || "Active"}
                        </span>
                        )
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Financial Breakdown */}
                <div className="space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 text-[#EA580C]" />
                    Financial Breakdown
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-100/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 border-b-2 border-[#EA580C]">
                          <th className="py-2.5 px-4 text-left font-bold uppercase tracking-wider text-[10px]">
                            Description
                          </th>
                          <th className="py-2.5 px-4 text-right font-bold uppercase tracking-wider text-[10px]">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {installCharge > 0 && (
                          <tr>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              Software Installation &amp; Onboarding Charges
                            </td>
                            <td className="py-2.5 px-4 text-right font-medium">
                              {fmtMoney(currency, installCharge)}
                            </td>
                          </tr>
                        )}
                        {lifetimeCharge > 0 && (
                          <tr>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              Lifetime Software License Settlement (Perpetual Use)
                            </td>
                            <td className="py-2.5 px-4 text-right font-medium">
                              {fmtMoney(currency, lifetimeCharge)}
                            </td>
                          </tr>
                        )}
                        {lic.billing_model === "per_invoice" &&
                        (usageCharge > 0 || !headerMeta.isActivation) ? (
                          <tr>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              Metered POS Invoice Usage (
                              {fin.usage_invoice_count || 0} invoices @{" "}
                              {fmtMoney(currency, fin.usage_rate || 0)}/invoice)
                            </td>
                            <td className="py-2.5 px-4 text-right font-medium">
                              {fmtMoney(
                                currency,
                                fin.invoice_overage_charge ??
                                  (!installCharge && !lifetimeCharge
                                    ? fin.subtotal
                                    : 0) ??
                                  0
                              )}
                            </td>
                          </tr>
                        ) : (
                          (planCharge > 0 ||
                            (!installCharge &&
                              !lifetimeCharge &&
                              (!headerMeta.isActivation || !recurringEnabled))) && (
                            <tr>
                              <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                                Subscription / Plan Charge (
                                {lic.plan_label || planSummary || "Standard Cycle"})
                              </td>
                              <td className="py-2.5 px-4 text-right font-medium">
                                {fmtMoney(
                                  currency,
                                  planCharge ||
                                    (!installCharge && !lifetimeCharge
                                      ? fin.subtotal ?? 0
                                      : 0)
                                )}
                              </td>
                            </tr>
                          )
                        )}
                        {recurringEnabled && headerMeta.isActivation && (
                          <tr className="bg-slate-50/40 dark:bg-slate-800/20">
                            <td className="py-2 px-4 text-slate-600 dark:text-slate-300">
                              Configured Recurring Schedule ({planSummary} • Next Due:{" "}
                              <span className="font-semibold text-[#EA580C]">
                                {nextPaymentLabel}
                              </span>
                              )
                            </td>
                            <td className="py-2 px-4 text-right text-slate-500 font-medium">
                              Scheduled
                            </td>
                          </tr>
                        )}
                        {Number(fin.arrears_included || 0) > 0 && (
                          <tr>
                            <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                              Arrears / Previous Balance Included
                            </td>
                            <td className="py-2.5 px-4 text-right font-medium">
                              {fmtMoney(currency, fin.arrears_included)}
                            </td>
                          </tr>
                        )}
                        <tr>
                          <td className="py-2 px-4 text-slate-500">Subtotal</td>
                          <td className="py-2 px-4 text-right font-medium">
                            {fmtMoney(currency, fin.subtotal ?? voucher.subtotal ?? 0)}
                          </td>
                        </tr>
                        {Number(fin.discount || 0) > 0 && (
                          <tr>
                            <td className="py-2 px-4 text-slate-500">
                              Discount / Waiver
                            </td>
                            <td className="py-2 px-4 text-right font-medium text-emerald-600">
                              - {fmtMoney(currency, fin.discount)}
                            </td>
                          </tr>
                        )}
                        {Number(fin.tax || 0) > 0 && (
                          <tr>
                            <td className="py-2 px-4 text-slate-500">Tax</td>
                            <td className="py-2 px-4 text-right font-medium">
                              {fmtMoney(currency, fin.tax)}
                            </td>
                          </tr>
                        )}
                        <tr className="bg-slate-50/35 dark:bg-slate-800/30 font-bold">
                          <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100">
                            Total Payable
                          </td>
                          <td className="py-2.5 px-4 text-right text-slate-900 dark:text-slate-100">
                            {fmtMoney(
                              currency,
                              fin.total_payable ?? voucher.total_due ?? 0
                            )}
                          </td>
                        </tr>
                        <tr className="bg-orange-50/60 dark:bg-orange-950/25 font-bold text-[#C2410C]">
                          <td className="py-2.5 px-4">Amount Paid</td>
                          <td className="py-2.5 px-4 text-right">
                            {fmtMoney(
                              currency,
                              fin.amount_paid ?? voucher.amount_paid ?? 0
                            )}
                          </td>
                        </tr>
                        <tr className="font-bold">
                          <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                            Remaining Balance
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right ${
                              Number(
                                fin.remaining_balance ?? voucher.balance ?? 0
                              ) > 0
                                ? "text-red-600"
                                : "text-slate-900 dark:text-slate-100"
                            }`}
                          >
                            {fmtMoney(
                              currency,
                              fin.remaining_balance ?? voucher.balance ?? 0
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 5. Payment Details */}
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/25 dark:bg-slate-950/30 p-4 text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Method:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {pay.payment_method || voucher.payment_method || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Date:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {pay.paid_at
                        ? fmtDateTime(pay.paid_at)
                        : "No Payment Recorded"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Transaction / Ref ID:</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {pay.transaction_reference ||
                        voucher.payment_reference ||
                        "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Processed By:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {pay.processed_by || "Super Admin"}
                    </span>
                  </div>
                  {(pay.notes || pay.override_reason) && (
                    <div className="sm:col-span-2 pt-1 border-t border-slate-200 dark:border-slate-800 flex justify-between">
                      <span className="text-slate-500">Remarks / Notes:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {pay.notes || pay.override_reason}
                      </span>
                    </div>
                  )}
                </div>

                {showTerms && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#EA580C] bg-orange-50/40 dark:bg-orange-950/20 p-3.5 space-y-1.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      {VOUCHER_TERMS_TITLE}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {VOUCHER_SATISFACTION_TERM}
                    </p>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {VOUCHER_CONFIDENTIALITY_TERM}
                    </p>
                  </div>
                )}

                {/* 6. Digital Verification & Handwritten Signature Block */}
                <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#EA580C]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Digital Verification Record
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      Verification ID: {voucher.verification_hash || voucherNo}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      support@aivrasol.com • www.aivrasol.com
                    </div>
                  </div>

                  <div className="flex flex-col items-center sm:items-end">
                    <div className="text-center min-w-[215px]">
                      <svg
                        viewBox="0 0 230 62"
                        className="w-44 h-12 mx-auto -mb-1 select-none"
                        aria-label="Verified Signature"
                      >
                        <path
                          d={ABDULREHMAN_SIGNATURE_PATHS.mainStroke}
                          fill="none"
                          stroke="#0f172a"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={ABDULREHMAN_SIGNATURE_PATHS.crossAndFlourish}
                          fill="none"
                          stroke="#EA580C"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        <path
                          d={ABDULREHMAN_SIGNATURE_PATHS.dots}
                          fill="none"
                          stroke="#EA580C"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="border-t border-slate-700 pt-1 text-[11px] font-bold text-slate-900 dark:text-slate-100">
                        Authorized &amp; Verified Signature
                      </div>
                      <div className="text-[10px] font-semibold text-[#EA580C]">
                        AivraSolPOS Billing &amp; Licensing Authority
                      </div>
                    </div>
                  </div>
                </div>

                {/* 7. Non-Banking Digital Receipt Disclaimer */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="rounded-lg bg-slate-50/90 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-2 text-center text-[10.5px] text-slate-600 dark:text-slate-400">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      Disclaimer:
                    </span>{" "}
                    This payment voucher is a digital receipt issued by AivraSolPOS
                    for subscription and license verification only and is not
                    valid for banking, tax, or official financial institution
                    purposes.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
