import type { Metadata } from "next";
import Link from "next/link";
import {
  Download,
  Monitor,
  ShieldCheck,
  MessageCircle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Printer,
  WifiOff,
  Smartphone,
  LineChart,
  ArrowRight,
} from "lucide-react";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import {
  formatReleaseBytes,
  getLatestPublicWindowsPosRelease,
} from "@/lib/public-releases";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download AivraSol POS for Windows — Pharmacy Management Software Pakistan",
  description:
    "Download the latest official AivraSol Pharmacy POS installer for Windows 10/11 (x64). Fast billing, 42,000+ medicine catalog, smart mixed-unit purchasing, FBR integration, 50+ reports, and encrypted offline storage.",
};

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20need%20help%20downloading%20and%20installing%20AivraSolPOS%20for%20Windows.";

const POS_HIGHLIGHTS = [
  {
    icon: WifiOff,
    title: "Offline-First O(1) WAL Engine",
    desc: "Millisecond billing, cart clearing, and thermal printing even without internet or on tens of thousands of invoices.",
  },
  {
    icon: Printer,
    title: "Universal Thermal, Urdu & Label Print",
    desc: "Same crisp receipt design across Speed-X, Black Copper, HP, Bixolon & Epson with Urdu policies, Website QR, FBR QR & barcode labels.",
  },
  {
    icon: ShieldCheck,
    title: "Encrypted Local + Cloud Backups",
    desc: "AES-256 encrypted database with twin-mirror corruption protection, automatic local/secondary drive backups, and cloud restore.",
  },
  {
    icon: Cpu,
    title: "Multi-Counter LAN Sync & FBR Ready",
    desc: "Sync Windows Client PCs and Android Mobile POS over local Wi-Fi, with built-in FBR Digital Invoicing & Tier-1 POS support.",
  },
];

export default async function DownloadPage() {
  const windowsRelease = await getLatestPublicWindowsPosRelease();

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
                Latest Official Windows Release · v{winVersion}
                {winDate ? ` · ${winDate}` : ""}
              </div>
            )}
            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-[-0.03em] text-slate-950 sm:text-5xl">
              Download <span className="text-[#EA580C]">AivraSol POS</span> for Windows
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-[17px]">
              Get the official desktop installer for your pharmacy counter — engineered for fast
              retail &amp; wholesale billing, complete inventory control, and rock-solid offline
              reliability.
            </p>
          </div>

          {/* Primary Windows Desktop POS Download Card */}
          <div className="mt-12 overflow-hidden rounded-3xl border-2 border-orange-200/90 bg-white shadow-[0_22px_54px_-24px_rgba(234,88,12,0.22)]">
            <div className="flex flex-col justify-between gap-6 border-b border-stone-100 bg-gradient-to-br from-[#FFF9F5] via-white to-orange-50/40 p-6 sm:p-8 md:flex-row md:items-center">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EA580C] text-white shadow-[0_8px_22px_-6px_rgba(234,88,12,0.45)]">
                  <Monitor className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-2xl font-extrabold text-slate-950">
                      AivraSol POS for Windows
                    </h2>
                    <span className="rounded-full bg-[#EA580C] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      v{winVersion}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-500">
                    Windows 10 / 11 (64-bit) · Portable Desktop Package · {winSize}
                  </p>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
                    Includes fast keyboard billing, 42,000+ medicine catalog, smart mixed-unit
                    purchasing, damage &amp; expiry claims, Khata &amp; supplier ledgers, cashbook,
                    FBR invoicing, 50+ reports, and automatic hot updates.
                  </p>
                </div>
              </div>
              <a
                href={winDownloadUrl}
                className="inline-flex shrink-0 items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-7 py-4 text-sm font-bold text-white shadow-[0_6px_18px_rgba(234,88,12,0.32)] transition-all hover:-translate-y-0.5 hover:bg-[#C2410C] hover:shadow-[0_10px_24px_rgba(234,88,12,0.38)]"
              >
                <Download className="h-4 w-4" />
                Download POS Installer (ZIP)
              </a>
            </div>

            {/* Install Guide */}
            <div className="bg-[#FAF8F6] px-6 py-6 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-800">
                  How to Install on Windows PC
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <HardDrive className="h-3.5 w-3.5 text-[#EA580C]" />
                  Works on Main Counter &amp; Client PCs
                </span>
              </div>
              <ol className="mt-3.5 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
                <li className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                  <span>
                    Download the ZIP file and right-click →{" "}
                    <strong className="text-slate-900">Extract All</strong> to a folder.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                  <span>
                    Open the extracted folder and launch{" "}
                    <strong className="text-slate-900">AivraSolPOS.exe</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                  <span>
                    Inside the app, click{" "}
                    <strong className="text-slate-900">Install to this PC</strong> to create
                    Desktop &amp; Start Menu shortcuts.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                  <span>
                    Windows SmartScreen prompt? Click{" "}
                    <strong className="text-slate-900">More info → Run anyway</strong>, then enter
                    your license key.
                  </span>
                </li>
              </ol>
            </div>
          </div>

          {/* 4 Key Desktop Capabilities */}
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {POS_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-stone-200/90 bg-white p-5 transition-all hover:border-orange-300 hover:shadow-sm"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] ring-1 ring-orange-100">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-950">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Subtle links to separate Mobile App pages */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white px-5 py-4 text-xs text-slate-600">
            <span className="font-medium text-slate-700">
              Looking for our Android applications? Each app has its own dedicated download page:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/android-app"
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-1.5 font-bold text-[#C2410C] transition-colors hover:bg-[#EA580C] hover:text-white"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Android POS App
                <ArrowRight className="h-3 w-3" />
              </Link>
              <Link
                href="/owner-app"
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 font-bold text-slate-800 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-[#C2410C]"
              >
                <LineChart className="h-3.5 w-3.5 text-[#EA580C]" />
                Owner App
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Support & Activation Note */}
          <div className="mt-6 flex flex-col items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-[#FAF8F6] px-6 py-5 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#EA580C]" />
              <p className="text-xs leading-relaxed text-slate-600">
                Activate instantly using your{" "}
                <strong className="text-slate-900">AivraSol license key</strong> (or offline{" "}
                <strong className="text-slate-900">.aivra</strong> package). Need setup assistance
                or a new license?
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
