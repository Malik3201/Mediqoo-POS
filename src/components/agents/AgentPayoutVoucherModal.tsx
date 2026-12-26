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
  Mail,
  Loader2,
  X,
  CheckCircle2,
  ShieldCheck,
  Building2,
  UserCheck,
  CreditCard,
} from "lucide-react";
import { ABDULREHMAN_SIGNATURE_PATHS } from "@/components/billing/RenewalVoucherModal";

interface AgentPayoutVoucherModalProps {
  open: boolean;
  payoutId: string | null;
  canEmail?: boolean;
  onClose: () => void;
  onEmailed?: () => void;
}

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

function fmtPkr(n: any): string {
  return `PKR ${Number(n || 0).toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function AgentPayoutVoucherModal({
  open,
  payoutId,
  canEmail = false,
  onClose,
  onEmailed,
}: AgentPayoutVoucherModalProps) {
  const [voucher, setVoucher] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !payoutId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/admin/sales-payouts/${encodeURIComponent(payoutId)}/voucher`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed to load voucher");
        return data;
      })
      .then((data) => {
        if (!cancelled) setVoucher(data.voucher);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Could not load voucher");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, payoutId]);

  const handleDownloadPdf = () => {
    if (!payoutId) return;
    window.open(
      `/api/admin/sales-payouts/${encodeURIComponent(payoutId)}/voucher?format=pdf`,
      "_blank"
    );
  };

  const handleSendEmail = async () => {
    if (!payoutId) return;
    setSendingEmail(true);
    try {
      const res = await fetch(`/api/admin/sales-payouts/${encodeURIComponent(payoutId)}/voucher`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_email: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to email voucher");
      if (data.email_result?.sent) {
        toast.success(`Voucher PDF emailed to ${data.email_result.email}!`);
        onEmailed?.();
      } else {
        toast.warning(data.email_result?.error || "Email could not be sent.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Email failed");
    } finally {
      setSendingEmail(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl max-h-[92svh] overflow-y-auto p-0 sm:p-0 gap-0 border-border print:border-0 print:shadow-none print:max-w-none [&>button]:hidden">
        <DialogHeader className="px-4 sm:px-5 py-3 border-b border-white/10 border-t-4 border-t-[#EA580C] bg-[#0C0E12] text-white flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 print:hidden">
          <DialogTitle className="text-sm sm:text-base font-bold flex items-center gap-2 text-white">
            <ShieldCheck className="h-4 w-4 text-[#FB923C]" />
            Commission Payout Voucher
          </DialogTitle>
          <div className="flex items-center gap-1.5 flex-wrap">
            {voucher && (
              <>
                {canEmail && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs bg-white text-slate-900 hover:bg-stone-100"
                    disabled={sendingEmail}
                    onClick={() => void handleSendEmail()}
                  >
                    {sendingEmail ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                    ) : (
                      <Mail className="h-3.5 w-3.5 mr-1" />
                    )}
                    Email PDF
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs bg-white text-slate-900 hover:bg-stone-100"
                  onClick={handlePrint}
                >
                  <Printer className="h-3.5 w-3.5 mr-1" /> Print
                </Button>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-[#EA580C] hover:bg-[#C2410C] text-white"
                  onClick={handleDownloadPdf}
                >
                  <Download className="h-3.5 w-3.5 mr-1" /> Download PDF
                </Button>
              </>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 w-8 p-0 text-zinc-300 hover:text-white hover:bg-white/10"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="py-20 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-[#EA580C]" />
            Loading official payout voucher…
          </div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-rose-600">{error}</div>
        ) : voucher ? (
          <div className="relative bg-white text-slate-900 p-5 sm:p-8 overflow-hidden">
            {/* Pure Orange AivraSol | POS Watermark */}
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
              <div className="flex -rotate-[18deg] items-center gap-3 opacity-[0.075]">
                <img
                  src="/aivrasol-watermark-orange.png"
                  alt=""
                  aria-hidden
                  className="w-[240px] sm:w-[320px] h-auto object-contain"
                />
                <span className="h-9 sm:h-11 w-[3px] rounded-full bg-[#EA580C]" />
                <span className="font-display text-4xl sm:text-5xl font-extrabold leading-none text-[#EA580C]">
                  POS
                </span>
              </div>
            </div>

            {/* Top Obsidian & Orange Split Brand Bar */}
            <div className="flex h-2 w-full rounded-full overflow-hidden mb-5 relative z-10">
              <div className="w-[72%] bg-[#0C0E12]" />
              <div className="w-[28%] bg-[#EA580C]" />
            </div>

            {/* Header */}
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2">
                  <img
                    src="/aivrasol-wordmark-orange.png"
                    alt="AivraSol"
                    className="h-6 sm:h-7 w-auto object-contain"
                  />
                  <span className="h-5 w-[1.5px] rounded-full bg-stone-300" />
                  <span className="font-display text-[22px] sm:text-[26px] font-extrabold leading-none tracking-[-0.03em] text-[#EA580C]">
                    POS
                  </span>
                </div>
                <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  Partner Commission Voucher
                </p>
              </div>
              <div className="sm:text-right space-y-1">
                <h2 className="text-base font-extrabold text-slate-900">
                  Sales Agent Commission Payout Voucher
                </h2>
                <p className="text-[11px] text-slate-500">
                  Official Partner Commission Settlement Receipt
                </p>
                <div className="text-xs font-bold text-slate-900">
                  Voucher #: <span className="font-mono">{voucher.voucher_number}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Ref: {voucher.payout_code} · Issued: {fmtDateTime(voucher.issued_at)}
                </div>
                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-extrabold">
                  <CheckCircle2 className="h-3 w-3 mr-1" /> COMMISSION PAID
                </Badge>
              </div>
            </div>

            {/* Two-column Issuer vs Agent */}
            <div className="relative z-10 grid sm:grid-cols-2 gap-3.5 mt-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1 text-xs">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#EA580C] flex items-center gap-1">
                  <Building2 className="h-3 w-3" /> Issued By (Payer)
                </div>
                <div className="text-sm font-bold text-slate-900">AivraSolPOS</div>
                <div className="text-slate-600">AivraSolPOS Partner Program</div>
                <div className="text-slate-600">support@aivrasol.com · www.aivrasol.com</div>
                <div className="text-slate-500 pt-0.5">
                  Processed By: <strong>{voucher.recorded_by_name || "Super Admin"}</strong>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1 text-xs">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D85A30] flex items-center gap-1">
                  <UserCheck className="h-3 w-3" /> Paid To ({voucher.agent?.agent_code})
                </div>
                <div className="text-sm font-bold text-slate-900">{voucher.agent?.name}</div>
                <div className="text-slate-600">
                  {voucher.agent?.designation || "Sales Executive"}
                  {voucher.agent?.city ? ` · ${voucher.agent.city}` : ""}
                </div>
                <div className="text-slate-600">
                  {voucher.agent?.phone || "—"}
                  {voucher.agent?.cnic ? ` · CNIC: ${voucher.agent.cnic}` : ""}
                </div>
                <div className="text-slate-500 truncate">
                  Account: {voucher.agent?.payout_account || "—"}
                </div>
              </div>
            </div>

            {/* Highlight Amount Banner */}
            <div className="relative z-10 mt-4 rounded-xl bg-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  Commission Amount Paid
                </div>
                <div className="text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums mt-0.5">
                  {fmtPkr(voucher.amount)}
                </div>
              </div>
              <div className="sm:text-right text-xs text-slate-300 space-y-0.5">
                <div>
                  Method: <strong className="text-white">{voucher.method}</strong>
                </div>
                <div>
                  Date Paid: <strong className="text-white">{fmtDate(voucher.paid_at)}</strong>
                </div>
              </div>
            </div>

            {/* Settlement Table */}
            <div className="relative z-10 mt-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 mb-2">
                Commission Ledger &amp; Settlement Summary
              </div>
              <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                <div className="flex justify-between px-4 py-2 border-b border-slate-200">
                  <span className="text-slate-600">Total Commission Earned (As of Settlement)</span>
                  <span className="font-mono font-bold">{fmtPkr(voucher.summary?.earned_snapshot)}</span>
                </div>
                <div className="flex justify-between px-4 py-2 border-b border-slate-200">
                  <span className="text-slate-600">Previous Payouts Already Settled</span>
                  <span className="font-mono font-bold">{fmtPkr(voucher.summary?.paid_before_snapshot)}</span>
                </div>
                <div className="flex justify-between px-4 py-2 border-b border-slate-200 bg-slate-50 font-semibold">
                  <span>Remaining Balance Before This Payout</span>
                  <span className="font-mono font-bold">{fmtPkr(voucher.summary?.balance_before)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5 border-b border-slate-200 bg-orange-50/70 text-[#C2410C] font-bold">
                  <span>This Payout Amount (Disbursed Now)</span>
                  <span className="font-mono">- {fmtPkr(voucher.summary?.this_payout)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5 bg-orange-50/60 font-extrabold">
                  <span>Remaining Commission Payable After Payout</span>
                  <span className="font-mono text-[#D85A30]">{fmtPkr(voucher.summary?.balance_after)}</span>
                </div>
              </div>
            </div>

            {/* Transaction Info */}
            <div className="relative z-10 mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 grid sm:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5 text-slate-500" />
                <span className="text-slate-500">Ref / TID:</span>
                <strong className="font-mono">{voucher.reference || "—"}</strong>
              </div>
              <div>
                <span className="text-slate-500">Period:</span>{" "}
                <strong>{voucher.period_label || "Commission Settlement"}</strong>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500">Remarks:</span>{" "}
                <span>{voucher.notes || "—"}</span>
              </div>
            </div>

            {/* Linked Completed Leads */}
            {Array.isArray(voucher.linked_leads) && voucher.linked_leads.length > 0 && (
              <div className="relative z-10 mt-4">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 mb-2">
                  Linked Completed Leads ({voucher.linked_leads.length})
                </div>
                <div className="rounded-xl border border-slate-200 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-1.5 font-bold">Lead</th>
                        <th className="text-left px-3 py-1.5 font-bold">Pharmacy</th>
                        <th className="text-right px-3 py-1.5 font-bold">Deal</th>
                        <th className="text-right px-3 py-1.5 font-bold">Rate</th>
                        <th className="text-right px-3 py-1.5 font-bold">Commission</th>
                      </tr>
                    </thead>
                    <tbody>
                      {voucher.linked_leads.slice(0, 6).map((l: any) => (
                        <tr key={l.lead_code} className="border-t border-slate-200">
                          <td className="px-3 py-1.5 font-mono font-bold">{l.lead_code}</td>
                          <td className="px-3 py-1.5">{l.pharmacy_name}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{fmtPkr(l.deal_amount)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{l.commission_pct}%</td>
                          <td className="px-3 py-1.5 text-right font-bold text-[#EA580C] tabular-nums">
                            {fmtPkr(l.commission_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Signature & Verification Footer */}
            <div className="relative z-10 mt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-slate-200">
              <div className="text-xs space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#EA580C]">
                  Digital Verification Record
                </div>
                <div className="font-mono font-bold text-slate-700">
                  Hash: {voucher.verification_hash}
                </div>
                <div className="text-[11px] text-slate-500">
                  support@aivrasol.com • www.aivrasol.com
                </div>
              </div>
              <div className="text-center w-48">
                <svg viewBox="0 0 226 62" className="w-40 h-11 mx-auto">
                  <path
                    d={ABDULREHMAN_SIGNATURE_PATHS.mainStroke}
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={ABDULREHMAN_SIGNATURE_PATHS.crossAndFlourish}
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                  <path
                    d={ABDULREHMAN_SIGNATURE_PATHS.dots}
                    fill="none"
                    stroke="#EA580C"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="border-t border-slate-400 pt-1">
                  <div className="text-[11px] font-bold text-slate-900">
                    Authorized &amp; Verified Signature
                  </div>
                  <div className="text-[10px] font-bold text-[#EA580C]">
                    AivraSolPOS Partner Accounts Authority
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-4 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[10.5px] text-slate-500 text-center">
              Disclaimer: This commission payout voucher is a digital receipt issued by AivraSolPOS for partner settlement verification only and is not valid for banking, tax, or official financial institution purposes.
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
