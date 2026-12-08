"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Download,
  Smartphone,
  ShieldCheck,
  WifiOff,
  CheckCircle2,
  Copy,
  Check,
  Barcode,
  RefreshCw,
  FileText,
  MessageCircle,
  Sparkles,
  Monitor,
  ArrowRight,
} from "lucide-react";
import { Reveal } from "./Reveal";
import type { PublicAndroidReleaseInfo } from "@/lib/public-releases";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20need%20help%20installing%20or%20activating%20the%20AivraSol%20POS%20Android%20App.";

interface AndroidDownloadShowcaseProps {
  release: PublicAndroidReleaseInfo | null;
  formattedSize: string;
  formattedDate: string | null;
  statusAlert?: "unavailable" | "error" | null;
}

const APP_HIGHLIGHTS = [
  {
    icon: Barcode,
    title: "Fast Mobile Billing & Barcode Scan",
    desc: "Use your Android camera or Bluetooth scanner to create retail/wholesale bills, Khata entries, and instant WhatsApp PDF invoices.",
  },
  {
    icon: WifiOff,
    title: "Offline-First Encrypted SQLite",
    desc: "Keep billing and recording purchases even when Wi-Fi drops. Every transaction stays safely stored on your phone.",
  },
  {
    icon: RefreshCw,
    title: "Seamless LAN Sync with Main POS",
    desc: "Connect your Android handset to your pharmacy's Windows or Android Main POS over local Wi-Fi with automatic stock protection.",
  },
  {
    icon: ShieldCheck,
    title: "Signed & Verified Release APK",
    desc: "Digitally signed by AivraSol with SHA-256 checksum verification and encrypted on-device Android Keystore protection.",
  },
];

const INSTALL_STEPS = [
  {
    step: "01",
    title: "Download Official APK",
    desc: "Tap the Download AivraSol POS APK button above. Your Android browser will download the latest signed release directly.",
  },
  {
    step: "02",
    title: "Open & Install Package",
    desc: "Open the downloaded file from your notification shade or Downloads folder. If prompted by Chrome, allow installing from this browser once.",
  },
  {
    step: "03",
    title: "Enter License Key & Start Billing",
    desc: "Open AivraSol POS, enter your AivraSol license key (no .aivra file required), choose Main or Counter device, and start billing.",
  },
];

export function AndroidDownloadShowcase({
  release,
  formattedSize,
  formattedDate,
  statusAlert,
}: AndroidDownloadShowcaseProps) {
  const [copiedSha, setCopiedSha] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const canDownload = Boolean(release && release.hasDirectFile);

  const handleCopySha = async () => {
    if (!release?.sha256) return;
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handlePhoneMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: +(py * -8).toFixed(2), y: +(px * 10).toFixed(2) });
  };

  const handlePhoneLeave = () => setTilt({ x: 0, y: 0 });

  return (
    <div className="bg-white">
      {/* Hero Section with Interactive Phone Preview & Live Release Download */}
      <section className="relative overflow-hidden border-b border-stone-200/80 bg-white">
        <div className="aivra-grid-bg pointer-events-none absolute inset-0 opacity-65" />
        <div
          className="pointer-events-none absolute -top-24 right-0 h-[560px] w-[560px] rounded-full opacity-[0.11] blur-3xl"
          style={{ background: "radial-gradient(circle, #EA580C 0%, transparent 70%)" }}
        />

        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 md:pb-24 md:pt-16 lg:px-8">
          {statusAlert && (
            <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
              {statusAlert === "unavailable"
                ? "The latest Android APK is being published right now. Please try again shortly or message AivraSol Support on WhatsApp."
                : "Could not start the APK download automatically. Please retry or contact AivraSol Support on WhatsApp."}
            </div>
          )}

          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left: Release Info & Direct Download Card */}
            <div className="lg:col-span-6">
              <Reveal>
                <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-semibold text-[#C2410C]">
                  <Smartphone className="h-3.5 w-3.5 text-[#EA580C]" />
                  Official Android POS Application
                  {release ? (
                    <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[10px] font-bold text-white">
                      v{release.version}
                    </span>
                  ) : null}
                </div>
              </Reveal>

              <Reveal delayMs={60}>
                <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-slate-950 sm:text-5xl">
                  Download{" "}
                  <span className="text-[#EA580C]">AivraSol POS</span>
                  <span className="block text-slate-900">for Android</span>
                </h1>
              </Reveal>

              <Reveal delayMs={120}>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
                  Run pharmacy billing, purchases, returns, inventory lookup, customer Khata, and
                  daily metrics right from your Android phone or tablet — connected smoothly with
                  your pharmacy POS system.
                </p>
              </Reveal>

              {/* Live Release Download Card */}
              <Reveal delayMs={180}>
                <div className="mt-8 overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-[0_22px_54px_-22px_rgba(15,23,42,0.18)]">
                  <div className="border-b border-stone-100 bg-[#FAF8F6] px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {release ? "Latest Official Release" : "Release Status"}
                      </span>
                    </div>
                    {release && formattedDate && (
                      <span className="text-xs font-medium text-slate-500">
                        Published {formattedDate}
                      </span>
                    )}
                  </div>

                  <div className="p-6">
                    {canDownload && release ? (
                      <>
                        <div className="grid grid-cols-3 gap-3 rounded-2xl bg-[#FAF8F6] p-4 ring-1 ring-stone-200/70">
                          <div>
                            <p className="text-[11px] font-medium text-slate-500">Version</p>
                            <p className="mt-0.5 font-display text-base font-extrabold text-slate-950 tabular-nums">
                              v{release.version}
                            </p>
                          </div>
                          <div className="border-l border-stone-200 pl-3">
                            <p className="text-[11px] font-medium text-slate-500">APK Size</p>
                            <p className="mt-0.5 font-display text-base font-extrabold text-slate-950 tabular-nums">
                              {formattedSize}
                            </p>
                          </div>
                          <div className="border-l border-stone-200 pl-3">
                            <p className="text-[11px] font-medium text-slate-500">Requires</p>
                            <p className="mt-0.5 font-display text-base font-extrabold text-slate-950">
                              Android 7+
                            </p>
                          </div>
                        </div>

                        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                          <a
                            href={release.downloadApiUrl}
                            onClick={() => {
                              setDownloading(true);
                              setTimeout(() => setDownloading(false), 3500);
                            }}
                            className="group inline-flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-6 py-4 text-sm font-bold text-white shadow-[0_6px_22px_rgba(234,88,12,0.34)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#C2410C] hover:shadow-[0_10px_28px_rgba(234,88,12,0.4)] active:translate-y-0"
                          >
                            <Download className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
                            {downloading
                              ? "Starting APK Download…"
                              : `Download AivraSol POS APK (v${release.version})`}
                          </a>
                        </div>

                        {/* Verified SHA-256 & Build Meta */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                            <ShieldCheck className="h-4 w-4" />
                            Signed Release Build · {release.packageId}
                            {release.versionCode ? ` (Build ${release.versionCode})` : ""}
                          </span>
                          {release.sha256 && (
                            <button
                              type="button"
                              onClick={handleCopySha}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 transition-colors hover:border-orange-300 hover:text-[#C2410C]"
                              title={`SHA-256: ${release.sha256}`}
                            >
                              {copiedSha ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  SHA-256 Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  SHA-256: {release.sha256.slice(0, 12)}…
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        {release.changelog && (
                          <div className="mt-5 rounded-2xl border border-stone-200/80 bg-[#FFFBF8] p-4">
                            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C2410C]">
                              <FileText className="h-3.5 w-3.5" />
                              What&apos;s New in v{release.version}
                            </p>
                            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                              {release.changelog}
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="space-y-4">
                        <p className="text-sm leading-relaxed text-slate-600">
                          The latest signed Android POS APK release is not published in the Release
                          Center yet. Upload &amp; publish a native Android APK release in the
                          Admin Releases panel and this download button will activate automatically.
                        </p>
                        <a
                          href={WHATSAPP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#C2410C]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Request APK via WhatsApp (+92 322 4262862)
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </Reveal>

              <Reveal delayMs={240}>
                <div className="mt-5 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
                  <Link
                    href="/download"
                    className="inline-flex items-center gap-1.5 text-slate-700 hover:text-[#EA580C]"
                  >
                    <Monitor className="h-4 w-4 text-[#EA580C]" />
                    Looking for Windows Desktop POS?
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Reveal>
            </div>

            {/* Right: Hero Interactive Android Phone Hardware Preview */}
            <div className="lg:col-span-6">
              <Reveal delayMs={140} yOffset={24}>
                <div
                  onMouseMove={handlePhoneMove}
                  onMouseLeave={handlePhoneLeave}
                  className="relative mx-auto flex max-w-[540px] items-center justify-center py-6 sm:py-10"
                  style={{ perspective: "1200px" }}
                >
                  {/* Warm orange architectural halo behind phone */}
                  <div
                    className="pointer-events-none absolute h-[380px] w-[380px] rounded-full opacity-20 blur-3xl"
                    style={{
                      background:
                        "radial-gradient(circle, #EA580C 0%, #FB923C 45%, transparent 72%)",
                    }}
                  />

                  {/* Floating Feature Badge — Top Left */}
                  <div className="animate-aivra-float-slow absolute left-0 top-12 z-20 hidden rounded-2xl border border-stone-200/90 bg-white/95 px-4 py-3 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] backdrop-blur-md sm:block">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C]">
                        <WifiOff className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-display text-xs font-bold text-slate-950">
                          Offline-Safe Billing
                        </p>
                        <p className="text-[11px] text-slate-500">Encrypted local storage</p>
                      </div>
                    </div>
                  </div>

                  {/* Floating Feature Badge — Bottom Left */}
                  <div className="animate-aivra-float absolute bottom-16 left-2 z-20 hidden rounded-2xl border border-stone-200/90 bg-white/95 px-4 py-3 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.18)] backdrop-blur-md sm:block">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-display text-xs font-bold text-slate-950">
                          Live Metrics &amp; Alerts
                        </p>
                        <p className="text-[11px] text-slate-500">Sales · Profit · Expiry</p>
                      </div>
                    </div>
                  </div>

                  {/* Floating Feature Badge — Top Right */}
                  <div className="animate-aivra-float absolute right-0 top-28 z-20 hidden rounded-2xl border border-orange-200/90 bg-[#EA580C] px-4 py-3 text-white shadow-[0_16px_34px_-10px_rgba(234,88,12,0.45)] sm:block">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-orange-100" />
                      <div>
                        <p className="font-display text-xs font-bold">42,000+ Medicines</p>
                        <p className="text-[10px] text-orange-100">Built-in PK Catalog</p>
                      </div>
                    </div>
                  </div>

                  {/* Realistic Interactive Phone Bezel with User's Actual App Screenshot */}
                  <div
                    style={{
                      transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                    }}
                    className="relative z-10 w-[278px] transition-transform duration-200 ease-out sm:w-[306px]"
                  >
                    <div className="rounded-[44px] border-[8px] border-slate-950 bg-slate-950 p-1.5 shadow-[0_36px_80px_-20px_rgba(15,23,42,0.45),0_0_0_1px_rgba(255,255,255,0.08)]">
                      {/* Earpiece & Camera notch */}
                      <div className="mx-auto mb-1.5 flex items-center justify-center gap-2 py-0.5">
                        <span className="h-1.5 w-14 rounded-full bg-slate-800" />
                        <span className="h-2 w-2 rounded-full bg-slate-800 ring-1 ring-slate-700" />
                      </div>
                      {/* App Screen */}
                      <div className="overflow-hidden rounded-[34px] bg-white ring-1 ring-black/10">
                        <img
                          src="/images/aivrasol-mobile-app-preview.jpg"
                          alt="AivraSol Pharmacy POS Android App Preview — Today's Sales, Metrics & Quick Actions"
                          className="block h-auto w-full object-cover"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights Grid */}
      <section className="border-b border-stone-200/80 bg-[#FAF8F6] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Reveal>
              <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                Built for Counter Speed &amp; Reliability
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950">
                Everything You Need in One Native Android POS App
              </h2>
            </Reveal>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {APP_HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.title} delayMs={idx * 60}>
                  <div className="group h-full rounded-2xl border border-stone-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_14px_32px_-16px_rgba(234,88,12,0.2)]">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] transition-colors group-hover:bg-[#EA580C] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Step Installation Guide */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <Reveal>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                  Quick Setup Guide
                </p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950">
                  Install on Any Android Device in 3 Simple Steps
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Need help installing, connecting LAN sync with your Desktop Main PC, or activating
                  your pharmacy license? Our support team is ready on WhatsApp.
                </p>
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-5 py-3 text-sm font-bold text-[#C2410C] transition-colors hover:bg-[#EA580C] hover:text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp Setup Help: +92 322 4262862
                </a>
              </Reveal>
            </div>

            <div className="space-y-4 lg:col-span-7">
              {INSTALL_STEPS.map((s, idx) => (
                <Reveal key={s.step} delayMs={idx * 70}>
                  <div className="flex items-start gap-4 rounded-2xl border border-stone-200/90 bg-[#FAF8F6] p-5 transition-colors hover:border-orange-300">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EA580C] font-display text-sm font-extrabold text-white shadow-xs">
                      {s.step}
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-950">
                        {s.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.desc}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
