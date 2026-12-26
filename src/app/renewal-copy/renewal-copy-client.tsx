"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, Calendar, KeyRound, Wallet, AlertTriangle } from "lucide-react";

interface RenewalCopyClientProps {
  pharmacyName: string;
  ownerLabel: string;
  licenseKey: string;
  expiryFormatted: string;
  daysUntilExpiry: number | null;
  feeLabel: string;
  billingModelLabel: string;
  reminderMessage: string;
  whatsappUrl: string | null;
  manageUrl: string;
  renewedNotice: string | null;
}

function fallbackCopyText(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.top = "-9999px";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.focus();
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function RenewalCopyClient({
  pharmacyName,
  ownerLabel,
  licenseKey,
  expiryFormatted,
  daysUntilExpiry,
  feeLabel,
  billingModelLabel,
  reminderMessage,
  whatsappUrl,
  manageUrl,
  renewedNotice,
}: RenewalCopyClientProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "blocked">("idle");

  const doCopy = useCallback(async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(reminderMessage);
        setCopyState("copied");
        return;
      }
    } catch {
      // Fall through to execCommand fallback
    }
    const ok = fallbackCopyText(reminderMessage);
    setCopyState(ok ? "copied" : "blocked");
  }, [reminderMessage]);

  useEffect(() => {
    // Immediately attempt clipboard copy when opened from the email button
    const timer = window.setTimeout(() => {
      void doCopy();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [doCopy]);

  const badgeText =
    daysUntilExpiry === null
      ? "Active"
      : daysUntilExpiry < 0
      ? `Expired ${Math.abs(daysUntilExpiry)}d ago`
      : daysUntilExpiry === 0
      ? "Expires Today"
      : daysUntilExpiry === 1
      ? "Expires Tomorrow"
      : `${daysUntilExpiry} Days Left`;

  const badgeClass =
    daysUntilExpiry !== null && daysUntilExpiry <= 0
      ? "bg-red-100 text-red-700 border-red-200"
      : daysUntilExpiry !== null && daysUntilExpiry <= 2
      ? "bg-amber-100 text-amber-800 border-amber-300"
      : "bg-emerald-100 text-emerald-800 border-emerald-200";

  return (
    <div className="min-h-screen bg-[#F4F7F6] px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Top Accent Header */}
        <div className="border-t-4 border-[#EA580C] bg-[#0C0E12] px-6 py-6 text-white sm:px-8">
          <div className="mb-3 inline-flex items-center rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <img
              src="/aivrasol-wordmark-orange.png"
              alt="AivraSol"
              className="h-[16px] w-auto object-contain"
            />
            <span className="mx-1.5 h-3 w-[1.5px] rounded-full bg-stone-300" />
            <span className="font-display text-[13px] font-extrabold leading-none text-[#EA580C]">
              POS
            </span>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-orange-300">
                Admin Billing · Renewal Reminder
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight">{pharmacyName}</h1>
              {ownerLabel && <p className="mt-0.5 text-sm text-zinc-300">{ownerLabel}</p>}
            </div>
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${badgeClass}`}>
              {badgeText}
            </span>
          </div>
        </div>

        <div className="space-y-5 p-6 sm:p-8">
          {/* Copy Status Banner */}
          {copyState === "copied" ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-emerald-900">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                <Check className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold">Message copied to clipboard!</p>
                <p className="text-xs text-emerald-700">
                  Ab directly WhatsApp mein ja kar Paste kar dein (Ctrl+V ya long-press → Paste).
                </p>
              </div>
            </div>
          ) : copyState === "blocked" ? (
            <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <p className="text-xs sm:text-sm">
                Browser ne auto-copy rok diya hai — neeche green <strong>&ldquo;Copy Message&rdquo;</strong> button dabayein, foran copy ho jayega.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Copying renewal message to clipboard...
            </div>
          )}

          {renewedNotice && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-800">
              {renewedNotice}
            </div>
          )}

          {/* Quick Details Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Expiry Date
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">{expiryFormatted}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Wallet className="h-3.5 w-3.5" /> Payable / Plan
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">{feeLabel}</p>
              <p className="text-[11px] text-slate-500">{billingModelLabel}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <KeyRound className="h-3.5 w-3.5" /> License Key
              </div>
              <p className="mt-1 truncate font-mono text-xs font-bold text-slate-800" title={licenseKey}>
                {licenseKey}
              </p>
            </div>
          </div>

          {/* Primary Buttons */}
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => void doCopy()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#C2410C] active:scale-[0.99]"
            >
              {copyState === "copied" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copyState === "copied" ? "Copy Message Again" : "Copy Message to Clipboard"}
            </button>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#128C7E] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0e7468]"
              >
                <MessageCircle className="h-4 w-4" />
                Send on WhatsApp
              </a>
            )}
          </div>

          {/* Ready-to-Send Message Box */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Ready-to-Send Renewal Message
            </p>
            <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800 select-all">
              {reminderMessage}
            </pre>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>AivraSol Admin Billing</span>
            <a
              href={manageUrl}
              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#EA580C]"
            >
              Open Billing &amp; Renewals <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
