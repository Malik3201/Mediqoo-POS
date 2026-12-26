import type { Metadata } from "next";
import Link from "next/link";
import { verifyRenewalCopyToken } from "@/lib/renewal-copy-token";
import { buildRenewalAlertSnapshot } from "@/lib/renewal-alert-data";
import { RenewalCopyClient } from "./renewal-copy-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Copy Renewal Message — AivraSol",
  robots: { index: false, follow: false },
};

export default async function RenewalCopyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const payload = verifyRenewalCopyToken(token);

  if (!payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F6] px-4 py-12">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <h1 className="text-lg font-bold text-slate-900">Link Invalid or Expired</h1>
          <p className="mt-2 text-sm text-slate-600">
            Yeh renewal message link invalid hai ya expire ho chuka hai. Admin Billing panel se latest message copy kar lein.
          </p>
          <Link
            href="/billing"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#009A4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#008240]"
          >
            Go to Billing &amp; Renewals
          </Link>
        </div>
      </div>
    );
  }

  const snapshot = await buildRenewalAlertSnapshot(payload.lid, new Date());
  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7F6] px-4 py-12">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <h1 className="text-lg font-bold text-slate-900">License Not Found</h1>
          <p className="mt-2 text-sm text-slate-600">
            Is link se linked license system mein nahi mila.
          </p>
          <Link
            href="/billing"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#009A4D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#008240]"
          >
            Go to Billing &amp; Renewals
          </Link>
        </div>
      </div>
    );
  }

  const renewedNotice =
    payload.exp &&
    payload.exp !== "none" &&
    snapshot.expiryDayKey !== payload.exp
      ? `Note: Email bhejne ke baad yeh license update/renew ho chuka hai. Current expiry date: ${snapshot.expiryFormatted}.`
      : null;

  const ownerLabel =
    snapshot.contactName &&
    snapshot.contactName.toLowerCase() !== snapshot.pharmacyName.toLowerCase()
      ? `${snapshot.contactName}${snapshot.contactPhone ? ` · ${snapshot.contactPhone}` : ""}`
      : snapshot.contactPhone || snapshot.clientName;

  const feeLabel = `${snapshot.currency} ${snapshot.payableAmount.toLocaleString()}`;

  return (
    <RenewalCopyClient
      pharmacyName={snapshot.pharmacyName}
      ownerLabel={ownerLabel}
      licenseKey={snapshot.licenseKey}
      expiryFormatted={snapshot.expiryFormatted}
      daysUntilExpiry={snapshot.daysUntilExpiry}
      feeLabel={feeLabel}
      billingModelLabel={snapshot.billingModelLabel}
      reminderMessage={snapshot.reminderMessage}
      whatsappUrl={snapshot.whatsappUrl}
      manageUrl={snapshot.manageUrl}
      renewedNotice={renewedNotice}
    />
  );
}
