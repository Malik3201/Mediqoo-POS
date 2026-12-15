"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Download,
  LineChart,
  ShieldCheck,
  BellRing,
  CloudCheck,
  Wallet,
  CheckCircle2,
  MessageCircle,
  ArrowUpRight,
  Smartphone,
  TrendingUp,
  PackageCheck,
  Users,
  Lock,
} from "lucide-react";
import { Reveal } from "./Reveal";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20need%20help%20downloading%20and%20signing%20in%20to%20the%20AivraSol%20Owner%20App.";

interface OwnerAppShowcaseProps {
  apkAvailable: boolean;
  formattedSize: string;
  formattedDate: string | null;
}

const OWNER_HIGHLIGHTS = [
  {
    icon: LineChart,
    title: "Live Sales & Net Profit Pulse",
    desc: "View today's revenue, invoice count, estimated net profit, 7-day trends, and return activity from anywhere on your Android phone.",
  },
  {
    icon: Wallet,
    title: "Cashbook, Bank, Khata & Payables",
    desc: "Monitor physical cash in till, bank & mobile wallet balances, customer Khata receivables, and supplier payables in real time.",
  },
  {
    icon: BellRing,
    title: "Stock, Expiry & Shift Visibility",
    desc: "Stay ahead of low-stock medicines, near-expiry batches, damage claims, and staff shift closing summaries without calling the counter.",
  },
  {
    icon: CloudCheck,
    title: "Verified Cloud Backups & Website",
    desc: "Confirm your pharmacy's encrypted cloud backups are up to date and monitor online storefront orders directly from one secure app.",
  },
];

const INSTALL_STEPS = [
  {
    step: "01",
    title: "Download Owner App APK",
    desc: "Tap the Download AivraSol Owner App APK button above to save the official package directly on your Android smartphone.",
  },
  {
    step: "02",
    title: "Install on Android (8.0+)",
    desc: "Open the downloaded APK from your notifications or Downloads folder. Allow browser installation once if prompted by Android.",
  },
  {
    step: "03",
    title: "Sign In with Owner Credentials",
    desc: "Log in with your AivraSol Owner Portal email & password to view live pharmacy sales, cash balances, stock alerts, and backups.",
  },
];

export function OwnerAppShowcase({
  apkAvailable,
  formattedSize,
  formattedDate,
}: OwnerAppShowcaseProps) {
  const [downloading, setDownloading] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 8, y: px * 10 });
  };

  return (
    <div className="relative overflow-hidden bg-white">
      <div className="aivra-grid-bg pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -top-32 right-0 h-[440px] w-[440px] rounded-full bg-orange-100/70 blur-3xl" />

      {/* HERO SECTION */}
      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left Content Column */}
          <div className="lg:col-span-7">
            <Reveal>
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1 text-xs font-semibold text-[#C2410C]">
                <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                Official AivraSol Owner App · Android APK
                {formattedSize ? ` · ${formattedSize}` : ""}
              </div>

              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-slate-950 sm:text-5xl">
                Monitor Your Pharmacy{" "}
                <span className="text-[#EA580C]">From Anywhere</span>
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
                The dedicated <strong className="font-semibold text-slate-900">AivraSol Owner App</strong>{" "}
                keeps pharmacy owners connected to live counter sales, profit, physical cash &amp;
                bank balances, low-stock &amp; expiry alerts, staff shifts, and encrypted cloud
                backups — right in your pocket.
              </p>

              {/* Release Meta Bar */}
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-[#EA580C]" />
                  Android 8.0+ Compatible
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                  Package Size: <strong className="text-slate-800">{formattedSize}</strong>
                </span>
                {formattedDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Updated {formattedDate}
                  </span>
                )}
              </div>

              {/* Primary Download & Web Portal Actions */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {apkAvailable ? (
                  <a
                    href="/api/public/download-owner-app"
                    download="aivrasolpos_owner_portal.apk"
                    onClick={() => {
                      setDownloading(true);
                      setTimeout(() => setDownloading(false), 3000);
                    }}
                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-7 py-4 text-sm font-bold text-white shadow-[0_6px_20px_rgba(234,88,12,0.34)] transition-all hover:-translate-y-0.5 hover:bg-[#C2410C] hover:shadow-[0_10px_26px_rgba(234,88,12,0.4)] active:translate-y-0"
                  >
                    <Download className="h-4 w-4" />
                    {downloading ? "Starting APK Download…" : "Download Owner App APK"}
                  </a>
                ) : (
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-7 py-4 text-sm font-bold text-white shadow-md transition-all hover:bg-[#C2410C]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Request Owner APK on WhatsApp
                  </a>
                )}

                <Link
                  href="/portal/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-4 text-sm font-bold text-slate-800 transition-all hover:border-[#EA580C] hover:bg-orange-50/50 hover:text-[#C2410C]"
                >
                  Open Web Owner Portal
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-5 inline-flex items-center gap-2 text-xs text-slate-500">
                <Lock className="h-3.5 w-3.5 text-[#EA580C]" />
                <span>
                  Read-only secure remote insights — your live counter billing stays completely
                  protected.
                </span>
              </div>
            </Reveal>
          </div>

          {/* Right Interactive Phone Preview */}
          <div className="lg:col-span-5">
            <Reveal delayMs={100}>
              <div
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setTilt({ x: 0, y: 0 })}
                className="mx-auto max-w-[330px] [perspective:1100px]"
              >
                <div
                  style={{
                    transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                  }}
                  className="rounded-[38px] border-[7px] border-slate-900 bg-slate-900 p-1.5 shadow-[0_30px_70px_-24px_rgba(15,23,42,0.45)] transition-transform duration-200 ease-out"
                >
                  <div className="overflow-hidden rounded-[30px] bg-[#FAF8F6]">
                    {/* Top Owner App Orange Header */}
                    <div className="bg-gradient-to-br from-[#EA580C] to-[#C2410C] px-5 pb-6 pt-5 text-white">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-orange-100">
                        <span>AivraSol Owner</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                          Live Synced
                        </span>
                      </div>
                      <p className="mt-3 font-display text-lg font-extrabold leading-tight">
                        Pharmacy Overview
                      </p>
                      <p className="text-[11px] text-orange-100/90">
                        Real-time branch performance &amp; cash pulse
                      </p>

                      {/* Today's Revenue Pill */}
                      <div className="mt-4 rounded-2xl bg-white p-3.5 text-slate-900 shadow-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Today&apos;s Net Sales
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <TrendingUp className="h-3 w-3" />
                            Live
                          </span>
                        </div>
                        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-slate-950">
                          Rs 148,650
                        </p>
                        <div className="mt-2 flex items-center justify-between border-t border-stone-100 pt-2 text-[11px] text-slate-500">
                          <span>84 completed bills</span>
                          <span className="font-bold text-emerald-700">Profit Rs 26,420</span>
                        </div>
                      </div>
                    </div>

                    {/* Metrics Body */}
                    <div className="space-y-3 p-4">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-2xl border border-stone-200/80 bg-white p-3">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <Wallet className="h-3.5 w-3.5 text-[#EA580C]" />
                            Cash &amp; Bank
                          </div>
                          <p className="mt-1.5 font-display text-base font-extrabold tabular-nums text-slate-950">
                            Rs 94,200
                          </p>
                          <p className="text-[10px] text-emerald-600 font-semibold">Balanced</p>
                        </div>
                        <div className="rounded-2xl border border-stone-200/80 bg-white p-3">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                            <PackageCheck className="h-3.5 w-3.5 text-[#EA580C]" />
                            Stock Alerts
                          </div>
                          <p className="mt-1.5 font-display text-base font-extrabold tabular-nums text-slate-950">
                            14 Items
                          </p>
                          <p className="text-[10px] text-amber-600 font-semibold">Low &amp; Expiring</p>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-stone-200/80 bg-white p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            <Users className="h-3.5 w-3.5 text-[#EA580C]" />
                            Active Shifts
                          </span>
                          <span className="font-bold text-slate-900">2 Counters Online</span>
                        </div>
                        <div className="h-px bg-stone-100" />
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                            <CloudCheck className="h-3.5 w-3.5 text-emerald-600" />
                            Cloud Backup
                          </span>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Verified Today
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* OWNER APP CAPABILITIES */}
      <section className="relative border-t border-stone-200/80 bg-[#FAF8F6] py-16 lg:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
              Built for Pharmacy Owners
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
              Complete Remote Visibility Without Leaving Your Phone
            </h2>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {OWNER_HIGHLIGHTS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.title} delayMs={idx * 60}>
                  <div className="flex h-full flex-col rounded-2xl border border-stone-200/90 bg-white p-5 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_14px_34px_-16px_rgba(234,88,12,0.22)]">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] ring-1 ring-orange-100">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-slate-950">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-STEP INSTALL GUIDE */}
      <section className="relative border-t border-stone-200/80 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
              Quick Setup
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-950 sm:text-3xl">
              Install AivraSol Owner App in 3 Simple Steps
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {INSTALL_STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl border border-stone-200/90 bg-[#FAF8F6] p-6"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EA580C] font-display text-xs font-extrabold text-white">
                  {s.step}
                </span>
                <h3 className="mt-4 font-display text-base font-bold text-slate-950">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* Support Note */}
          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-[#FAF8F6] px-6 py-5 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#EA580C]" />
              <p className="text-xs leading-relaxed text-slate-600">
                Need Owner Portal access enabled for your pharmacy license? Contact our team on
                WhatsApp for instant setup.
              </p>
            </div>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#C2410C]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp +92 322 4262862
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
