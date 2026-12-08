import type { Metadata } from "next";
import Link from "next/link";
import {
  Download,
  Smartphone,
  Monitor,
  LineChart,
  ShieldCheck,
  ArrowRight,
  MessageCircle,
  CheckCircle2,
} from "lucide-react";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import {
  formatReleaseBytes,
  getLatestPublicAndroidPosRelease,
  getLatestPublicWindowsPosRelease,
} from "@/lib/public-releases";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download AivraSolPOS — Windows Desktop POS, Android App & Owner Portal",
  description:
    "Download official AivraSolPOS installers for Windows 10/11, Android POS App (APK), and AivraSol Owner Portal Mobile App.",
};

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20need%20help%20downloading%20and%20installing%20AivraSolPOS.";

export default async function DownloadPage() {
  const [windowsRelease, androidRelease] = await Promise.all([
    getLatestPublicWindowsPosRelease(),
    getLatestPublicAndroidPosRelease(),
  ]);

  const winDate = windowsRelease?.publishedAt
    ? new Date(windowsRelease.publishedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const winVersion = windowsRelease?.version ?? "1.0.0";
  const winSize = windowsRelease ? formatReleaseBytes(windowsRelease.sizeBytes) : "—";
  const winDownloadUrl = windowsRelease?.downloadUrl ?? "#";

  const androidSize = androidRelease ? formatReleaseBytes(androidRelease.sizeBytes) : "—";

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 selection:bg-orange-100 selection:text-[#C2410C]">
      <Header />

      <main className="relative flex-1 overflow-hidden">
        <div className="aivra-grid-bg pointer-events-none absolute inset-0 opacity-60" />

        <div className="relative mx-auto max-w-5xl px-4 pb-20 pt-14 sm:px-6 lg:px-8">
          {/* Header Block */}
          <div className="mx-auto max-w-2xl text-center">
            {windowsRelease && (
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-[#C2410C]">
                <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                Latest Windows Release · v{winVersion}
                {winDate ? ` · ${winDate}` : ""}
              </div>
            )}
            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-950 sm:text-5xl">
              Download <span className="text-[#EA580C]">AivraSolPOS</span>
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-[17px]">
              Get official AivraSol installers for your Windows pharmacy counter, Android POS
              handsets, and Owner Portal monitoring app.
            </p>
          </div>

          <div className="mt-12 space-y-6">
            {/* 1. Windows Desktop POS Card */}
            <div className="overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-[0_18px_46px_-22px_rgba(15,23,42,0.14)]">
              <div className="flex flex-col justify-between gap-6 border-b border-stone-100 p-6 sm:p-8 md:flex-row md:items-center">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-[#EA580C] ring-1 ring-orange-100">
                    <Monitor className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-extrabold text-slate-950">
                        AivraSol POS for Windows
                      </h2>
                      <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C] ring-1 ring-orange-200">
                        v{winVersion}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      Windows 10 / 11 · x64 Portable Installer · {winSize}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Fast keyboard billing, 42,000+ medicine catalog, batch &amp; expiry tracking,
                      thermal receipts, Khata, supplier ledger &amp; encrypted local storage.
                    </p>
                  </div>
                </div>
                <a
                  href={winDownloadUrl}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-6 py-3.5 text-sm font-bold text-white shadow-[0_4px_14px_rgba(234,88,12,0.28)] transition-all hover:-translate-y-0.5 hover:bg-[#C2410C]"
                >
                  <Download className="h-4 w-4" />
                  Download ZIP
                </a>
              </div>

              <div className="bg-[#FAF8F6] px-6 py-5 sm:px-8">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-700">
                  How to install on Windows
                </h3>
                <ol className="mt-2.5 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                    <span>
                      Download the ZIP and right-click → <strong className="text-slate-900">Extract All</strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                    <span>
                      Open the extracted folder and launch <strong className="text-slate-900">AivraSolPOS.exe</strong>
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                    <span>
                      Inside the app, click <strong className="text-slate-900">Install to this PC</strong> for shortcuts
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                    <span>
                      Windows SmartScreen? Click <strong className="text-slate-900">More info → Run anyway</strong>
                    </span>
                  </li>
                </ol>
              </div>
            </div>

            {/* 2. AivraSol POS Android App Card (Featured -> /android-app + Live APK) */}
            <div className="overflow-hidden rounded-3xl border-2 border-orange-200 bg-gradient-to-br from-[#FFF9F5] via-white to-orange-50/40 p-6 shadow-[0_18px_46px_-24px_rgba(234,88,12,0.22)] sm:p-8">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EA580C] text-white shadow-sm">
                    <Smartphone className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-extrabold text-slate-950">
                        AivraSol POS Android App
                      </h2>
                      <span className="rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {androidRelease ? `APK v${androidRelease.version}` : "Android APK"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      Android 7.0+ · Native Signed APK
                      {androidRelease ? ` · ${androidSize}` : ""}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Complete pharmacy POS on Android — counter billing, purchases, returns,
                      barcode scanning, Khata, offline storage, and LAN sync with Desktop Main.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row md:flex-col">
                  <Link
                    href="/android-app"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#C2410C]"
                  >
                    Preview &amp; Download
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  {androidRelease?.hasDirectFile && (
                    <a
                      href={androidRelease.downloadApiUrl}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-white px-5 py-2.5 text-xs font-bold text-[#C2410C] transition-colors hover:bg-orange-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Direct APK Download
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Owner Portal Mobile App Card */}
            <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-slate-800">
                    <LineChart className="h-6 w-6 text-[#EA580C]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold text-slate-950">
                        AivraSol Owner Portal Mobile App
                      </h2>
                      <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        Android APK
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">Android 8.0+ · APK · 9.6 MB</p>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Monitor live pharmacy sales, inventory metrics, cashbook balances, and cloud
                      backups remotely from your phone.
                    </p>
                  </div>
                </div>
                <a
                  href="/api/public/download-owner-app"
                  download="aivrasolpos_owner_portal.apk"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3 text-sm font-bold text-slate-900 transition-all hover:border-[#EA580C] hover:bg-orange-50/50 hover:text-[#C2410C]"
                >
                  <Download className="h-4 w-4 text-[#EA580C]" />
                  Download Owner APK
                </a>
              </div>
            </div>
          </div>

          {/* Support & Terms Note */}
          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-[#FAF8F6] px-6 py-5 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#EA580C]" />
              <p className="text-xs leading-relaxed text-slate-600">
                Activate instantly using your <strong className="text-slate-900">AivraSol license key</strong>{" "}
                (or offline <strong className="text-slate-900">.aivra</strong> package). Need setup assistance or a new license?
              </p>
            </div>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#C2410C] ring-1 ring-orange-200 transition-colors hover:bg-[#EA580C] hover:text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp +92 322 4262862
            </a>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
