import Link from "next/link";
import {
  ArrowRight,
  Smartphone,
  Monitor,
  MessageCircle,
  CheckCircle2,
  Barcode,
  ShieldCheck,
  Database,
  Layers,
  Receipt,
} from "lucide-react";
import { Reveal } from "./Reveal";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20would%20like%20a%20live%20demo%20of%20AivraSolPOS.";

interface HeroProps {
  androidVersion?: string | null;
  windowsVersion?: string | null;
}

export function Hero({ androidVersion, windowsVersion }: HeroProps) {
  return (
    <section className="relative overflow-hidden border-b border-stone-200/80 bg-white">
      {/* Subtle architectural grid & restrained warm orange top accent */}
      <div className="aivra-grid-bg pointer-events-none absolute inset-0 opacity-70" />
      <div
        className="pointer-events-none absolute -top-28 right-0 h-[520px] w-[520px] rounded-full opacity-[0.09] blur-3xl"
        style={{ background: "radial-gradient(circle, #EA580C 0%, transparent 70%)" }}
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 md:pb-24 md:pt-16 lg:px-8 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left Column: Editorial Headline & Clear Value Prop */}
          <div className="lg:col-span-6">
            <Reveal delayMs={0}>
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50/90 px-3.5 py-1.5 text-xs font-semibold text-[#C2410C]">
                <span className="h-2 w-2 rounded-full bg-[#EA580C] animate-aivra-pulse" />
                Pharmacy Management Software in Pakistan
              </div>
            </Reveal>

            <Reveal delayMs={70}>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-slate-950 sm:text-5xl lg:text-[54px]">
                Discover{" "}
                <span className="text-[#EA580C]">AivraSolPOS</span>
                <span className="block text-slate-900">
                  Smart Pharmacy Management, Made Simple.
                </span>
              </h1>
            </Reveal>

            <Reveal delayMs={140}>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
                Managing a pharmacy in Pakistan is not just about selling medicines.{" "}
                <strong className="font-semibold text-slate-900">AivraSolPOS</strong> brings
                medicine billing, inventory management, smart purchasing, customer Khata, supplier
                ledgers, expiry tracking, and daily financial records into one organized system.
              </p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-500 sm:text-[15px]">
                Complete digital ecosystem with Windows Desktop POS, Android Mobile App, Owner App,
                AI Assistant, WhatsApp Alerts, and Pharmacy Online Store options.
              </p>
            </Reveal>

            {/* Primary CTAs */}
            <Reveal delayMs={210}>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href="/android-app"
                  className="group inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_4px_16px_rgba(234,88,12,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#C2410C] hover:shadow-[0_8px_24px_rgba(234,88,12,0.36)] active:translate-y-0"
                >
                  <Smartphone className="h-4 w-4" />
                  Download Android App
                  {androidVersion ? (
                    <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-bold">
                      v{androidVersion}
                    </span>
                  ) : null}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>

                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-900 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#EA580C]/60 hover:bg-orange-50/50 hover:text-[#C2410C]"
                >
                  <MessageCircle className="h-4 w-4 text-[#EA580C]" />
                  Book Free Demo
                </a>

                <Link
                  href="/download"
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-stone-100 hover:text-slate-900"
                >
                  <Monitor className="h-4 w-4 text-slate-500" />
                  Windows POS
                  {windowsVersion ? (
                    <span className="text-xs font-medium text-slate-400">v{windowsVersion}</span>
                  ) : null}
                </Link>
              </div>
            </Reveal>

            {/* Quick Facts Strip */}
            <Reveal delayMs={280}>
              <div className="mt-9 grid grid-cols-3 gap-3 border-t border-stone-200 pt-6 sm:gap-5">
                <div>
                  <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                    42,000+
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    Built-in Medicine Catalog
                  </p>
                </div>
                <div className="border-l border-stone-200 pl-3 sm:pl-5">
                  <p className="font-display text-2xl font-extrabold tracking-tight text-[#EA580C] tabular-nums sm:text-3xl">
                    Rs 1,990
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    Monthly Subscription
                  </p>
                </div>
                <div className="border-l border-stone-200 pl-3 sm:pl-5">
                  <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                    Rs 5,000
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    One-Time Setup
                  </p>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right Column: Dual Desktop POS + Real Mobile App Hardware Preview */}
          <div className="lg:col-span-6">
            <Reveal delayMs={160} yOffset={24}>
              <div className="relative mx-auto max-w-[600px] pb-8 lg:pb-6">
                {/* Desktop POS Terminal Card */}
                <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-[0_24px_64px_-24px_rgba(15,23,42,0.22)]">
                  {/* Window Top Bar */}
                  <div className="flex items-center justify-between border-b border-stone-200 bg-[#FAF8F6] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
                      <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
                      <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
                      <span className="ml-2 text-xs font-semibold text-slate-700">
                        AivraSolPOS — Windows Counter Billing
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C] ring-1 ring-orange-200/80">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C]" />
                      Batch &amp; FEFO Active
                    </span>
                  </div>

                  {/* POS Mockup Body */}
                  <div className="p-4 sm:p-5">
                    {/* Search & KPI Strip */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2.5 text-xs text-slate-500">
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <Barcode className="h-4 w-4 text-[#EA580C]" />
                        Scan barcode or search 42,000+ medicines...
                      </span>
                      <kbd className="hidden rounded border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline">
                        F2
                      </kbd>
                    </div>

                    {/* Active Cart Table */}
                    <div className="mt-4 overflow-hidden rounded-xl border border-stone-200/90">
                      <div className="grid grid-cols-12 border-b border-stone-100 bg-stone-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span className="col-span-6">Medicine &amp; Batch</span>
                        <span className="col-span-2 text-center">Qty</span>
                        <span className="col-span-4 text-right">Amount</span>
                      </div>
                      {[
                        {
                          name: "Panadol 500mg Tablet",
                          meta: "Batch PN26A · Exp Nov 2027 · Stock 240",
                          qty: "2 Strip",
                          amt: "Rs 84",
                        },
                        {
                          name: "Augmentin 625mg Tab",
                          meta: "Batch AG26C · Exp Aug 2027 · Stock 68",
                          qty: "1 Box",
                          amt: "Rs 435",
                        },
                        {
                          name: "Glucophage 500mg Tab",
                          meta: "Batch GL25K · Exp Dec 2027 · Stock 310",
                          qty: "1 Pack",
                          amt: "Rs 195",
                        },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="grid grid-cols-12 items-center border-b border-stone-100 px-3 py-2.5 last:border-b-0 hover:bg-orange-50/30 transition-colors"
                        >
                          <div className="col-span-6 pr-2">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {row.name}
                            </p>
                            <p className="truncate text-[10px] text-slate-500">{row.meta}</p>
                          </div>
                          <span className="col-span-2 text-center text-xs font-medium text-slate-700">
                            {row.qty}
                          </span>
                          <span className="col-span-4 text-right text-xs font-bold text-slate-900 tabular-nums">
                            {row.amt}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Checkout Footer */}
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:pr-36">
                      <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Today&apos;s Counter Sales
                        </p>
                        <p className="mt-1 font-display text-lg font-extrabold text-slate-950 tabular-nums">
                          Rs 84,650
                        </p>
                        <p className="text-[11px] font-medium text-emerald-700">
                          Cash · Khata · Card
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#EA580C] p-3 text-white shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-100">
                          Net Payable
                        </p>
                        <p className="mt-1 font-display text-lg font-extrabold tabular-nums">
                          Rs 714.00
                        </p>
                        <p className="flex items-center gap-1 text-[11px] font-medium text-orange-100">
                          <Receipt className="h-3 w-3" /> Print Thermal Receipt
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Real Android Mobile App Floating Hardware Mockup */}
                <Link
                  href="/android-app"
                  className="animate-aivra-float group relative mx-auto -mt-6 block w-[210px] sm:absolute sm:-bottom-4 sm:right-2 sm:mt-0 sm:w-[196px] md:w-[212px]"
                  aria-label="Preview and Download AivraSol POS Android App"
                >
                  <div className="rounded-[28px] border-[5px] border-slate-900 bg-slate-900 p-1 shadow-[0_28px_50px_-14px_rgba(15,23,42,0.45)] transition-transform duration-300 group-hover:scale-[1.03]">
                    <div className="mx-auto mb-1 h-1 w-12 rounded-full bg-slate-700" />
                    <div className="overflow-hidden rounded-[22px] bg-white">
                      <img
                        src="/images/aivrasol-mobile-app-preview.jpg"
                        alt="AivraSol POS Android Mobile App Screen"
                        className="h-auto w-full object-cover object-top"
                      />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-1.5 rounded-full border border-orange-200 bg-white px-3 py-1 text-[11px] font-bold text-[#EA580C] shadow-md transition-colors group-hover:bg-[#EA580C] group-hover:text-white">
                    <Smartphone className="h-3.5 w-3.5" />
                    Download Android App
                  </div>
                </Link>
              </div>
            </Reveal>
          </div>
        </div>

        {/* Platform Ecosystem Trust Bar */}
        <Reveal delayMs={320}>
          <div className="mt-14 grid grid-cols-2 gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F6] p-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { icon: Monitor, label: "Windows POS" },
              { icon: Smartphone, label: "Android POS App" },
              { icon: ShieldCheck, label: "Owner App" },
              { icon: Database, label: "42,000+ Catalog" },
              { icon: Layers, label: "Khata & Ledger" },
              { icon: CheckCircle2, label: "AI & WhatsApp Alerts" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 ring-stone-200/70 transition-all hover:ring-orange-300"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#EA580C]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
