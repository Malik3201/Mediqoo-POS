import Link from "next/link";
import {
  MapPin,
  WifiOff,
  MessageCircle,
  CheckCircle2,
  ArrowRight,
  Compass,
  ShieldCheck,
  Package,
  Truck,
  BookOpen,
  BarChart3,
  Headphones,
  Smartphone,
} from "lucide-react";
import { Reveal } from "./Reveal";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20would%20like%20details%20about%20AivraSolPOS%20pricing%2C%20offline%20mode%2C%20and%20installation.";

const WHATSAPP_OFFLINE_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20please%20share%20details%20about%20AivraSolPOS%20Offline%20Mode%20and%20device%20requirements.";

const PAKISTAN_NEEDS = [
  "Medicines sold in strips, packs, boxes & loose quantities",
  "Supplier credit arrangements & distributor trade-price invoices",
  "Customer Khata balances & partial payment collections",
  "Fast barcode scanning & quick brand/generic lookup",
  "Batch-wise expiry records & low-stock alerts",
  "Daily cash handling, drawer shifts & closing reconciliation",
];

const BUYING_PILLARS = [
  {
    icon: Compass,
    title: "Ease of Use",
    desc: "Can pharmacy staff learn the billing and purchase workflow quickly without extensive technical knowledge?",
  },
  {
    icon: Package,
    title: "Medicine Management",
    desc: "Does the system properly support product records, expiry dates, batches, and different medicine selling units?",
  },
  {
    icon: Truck,
    title: "Purchasing",
    desc: "Can the software manage supplier purchases, stock replenishment, bonus units, and complete payment history?",
  },
  {
    icon: BookOpen,
    title: "Financial Records",
    desc: "Are customer credit (Khata), supplier accounts, cashbook entries, and daily financial reports all included?",
  },
  {
    icon: BarChart3,
    title: "Business Monitoring",
    desc: "Can pharmacy owners review useful performance insights remotely without relying entirely on manual reports?",
  },
  {
    icon: Headphones,
    title: "Dependable Support",
    desc: "Is accessible technical assistance available on WhatsApp whenever installation or configuration help is needed?",
  },
];

export function PakistanAndPricing() {
  return (
    <>
      {/* Designed for Pakistani Medical Stores + Offline Mode */}
      <section className="border-b border-stone-200/80 bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left: Built for Pakistan */}
            <div className="lg:col-span-7">
              <Reveal>
                <div className="h-full rounded-3xl border border-stone-200/90 bg-[#FAF8F6] p-7 sm:p-9">
                  <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-[#C2410C]">
                    <MapPin className="h-3.5 w-3.5" />
                    Designed for Pakistani Medical Stores
                  </div>
                  <h2 className="mt-4 font-display text-2xl font-extrabold tracking-[-0.02em] text-slate-950 sm:text-3xl">
                    Built Around How Medical Stores Actually Operate in Pakistan
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                    AivraSolPOS delivers advanced pharmacy management without making routine work
                    difficult for non-technical staff. Clear interfaces, familiar counter workflows,
                    and responsive local support are core to every screen.
                  </p>

                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    {PAKISTAN_NEEDS.map((item) => (
                      <div
                        key={item}
                        className="flex items-start gap-2.5 rounded-xl border border-stone-200/80 bg-white p-3.5 text-xs font-medium text-slate-700"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </Reveal>
            </div>

            {/* Right: Offline Mode Inquiry Card */}
            <div className="lg:col-span-5">
              <Reveal delayMs={110}>
                <div className="flex h-full flex-col justify-between rounded-3xl border border-orange-200/90 bg-gradient-to-br from-[#FFF7F2] via-white to-orange-50/70 p-7 sm:p-9">
                  <div>
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EA580C] text-white shadow-[0_6px_18px_rgba(234,88,12,0.28)]">
                      <WifiOff className="h-6 w-6" />
                    </div>
                    <h3 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-950">
                      Does AivraSolPOS Support Offline Mode?
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                      For Offline Mode availability and setup, please contact{" "}
                      <strong className="font-semibold text-slate-900">AivraSol Support</strong>{" "}
                      directly.
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      Our team will guide you on supported offline workflows, device requirements,
                      and available multi-terminal configuration options tailored to your pharmacy.
                    </p>
                  </div>

                  <div className="mt-7 space-y-3 border-t border-orange-200/70 pt-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Direct WhatsApp Support
                    </p>
                    <a
                      href={WHATSAPP_OFFLINE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex w-full items-center justify-between rounded-xl bg-[#EA580C] px-5 py-3.5 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(234,88,12,0.28)] transition-all hover:bg-[#C2410C]"
                    >
                      <span className="flex items-center gap-2">
                        <MessageCircle className="h-4 w-4" />
                        +92 322 4262862
                      </span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </a>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Pricing in Pakistan */}
      <section
        id="pricing"
        className="scroll-mt-20 border-b border-stone-200/80 bg-[#141210] py-20 text-white lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Reveal>
              <p className="font-display text-xs font-bold uppercase tracking-widest text-orange-400">
                AivraSolPOS Pricing in Pakistan
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl">
                Clear, Affordable Pricing Built for Medical Stores
              </h2>
              <p className="mt-3 text-base text-stone-400">
                Affordability matters when choosing pharmacy software. Start with transparent
                published pricing and expand as your pharmacy grows.
              </p>
            </Reveal>
          </div>

          <Reveal delayMs={100}>
            <div className="mx-auto mt-12 max-w-4xl overflow-hidden rounded-3xl border border-stone-800 bg-stone-900/75 shadow-[0_30px_80px_-28px_rgba(0,0,0,0.65)]">
              <div className="grid divide-y divide-stone-800 md:grid-cols-12 md:divide-x md:divide-y-0">
                {/* Price Numbers */}
                <div className="flex flex-col justify-between bg-gradient-to-br from-[#EA580C] to-[#C2410C] p-8 sm:p-10 md:col-span-5">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Published Standard Plan
                    </span>

                    <div className="mt-7">
                      <p className="text-xs font-semibold uppercase tracking-wider text-orange-100">
                        Monthly Subscription
                      </p>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="font-display text-5xl font-extrabold tracking-tight text-white tabular-nums">
                          Rs 1,990
                        </span>
                        <span className="text-sm font-medium text-orange-100">/ month</span>
                      </div>
                    </div>

                    <div className="mt-6 rounded-2xl bg-black/20 p-4 ring-1 ring-white/15">
                      <p className="text-xs font-medium text-orange-100">
                        One-Time Installation Charges
                      </p>
                      <p className="mt-0.5 font-display text-2xl font-extrabold text-white tabular-nums">
                        Rs 5,000
                      </p>
                    </div>
                  </div>

                  <p className="mt-7 text-xs leading-relaxed text-orange-100/90">
                    Clear starting point for medical store owners comparing pharmacy POS software
                    options across Pakistan.
                  </p>
                </div>

                {/* Included & Consultation Details */}
                <div className="flex flex-col justify-between p-8 sm:p-10 md:col-span-7">
                  <div>
                    <h3 className="font-display text-xl font-bold text-white">
                      Everything to Organize Your Pharmacy Counter
                    </h3>
                    <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                      {[
                        "Fast Retail & Wholesale Billing",
                        "42,000+ Medicine Catalog Access",
                        "Batch, Expiry & Stock Tracking",
                        "Smart Purchases & Reorder Tools",
                        "Customer Khata & Supplier Ledger",
                        "Daily Closing, Cashbook & Reports",
                        "Multi-User & Role Permissions",
                        "WhatsApp Onboarding & Support",
                      ].map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-sm text-stone-300"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    <p className="mt-6 rounded-xl border border-stone-800 bg-stone-950/70 p-4 text-xs leading-relaxed text-stone-400">
                      For details on included services,{" "}
                      <strong className="text-stone-200">Mobile App</strong>,{" "}
                      <strong className="text-stone-200">Owner App</strong>, multiple devices,
                      pharmacy websites, and custom store configurations, contact AivraSol Support.
                    </p>
                  </div>

                  <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-sm font-bold text-slate-950 transition-all hover:bg-orange-50 hover:text-[#C2410C]"
                    >
                      <MessageCircle className="h-4 w-4 text-[#EA580C]" />
                      Contact on WhatsApp
                    </a>
                    <Link
                      href="/android-app"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800/80 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:border-orange-500/60 hover:bg-stone-800"
                    >
                      <Smartphone className="h-4 w-4 text-orange-400" />
                      Android App
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* How to Choose the Right Pharmacy POS Software */}
      <section
        id="choose-right-pos"
        className="scroll-mt-20 border-b border-stone-200/80 bg-[#FAF8F6] py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Reveal>
              <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                Buyer&apos;s Checklist
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                How to Choose the Right Pharmacy POS Software
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Before selecting a medical store management system, every pharmacy owner should
                evaluate these six practical fundamentals:
              </p>
            </Reveal>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {BUYING_PILLARS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.title} delayMs={(idx % 3) * 60}>
                  <div className="group h-full rounded-2xl border border-stone-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_14px_32px_-16px_rgba(234,88,12,0.18)]">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] transition-colors group-hover:bg-[#EA580C] group-hover:text-white">
                        <Icon className="h-5 w-5" />
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-950">
                        {item.title}
                      </h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
