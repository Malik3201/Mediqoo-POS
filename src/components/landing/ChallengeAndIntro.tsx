import {
  Clock,
  PackageSearch,
  CalendarX2,
  FileWarning,
  BookOpenCheck,
  TrendingDown,
  Users,
  Calculator,
  CheckCircle2,
  Database,
  ArrowUpRight,
} from "lucide-react";
import Link from "next/link";
import { Reveal } from "./Reveal";

const CHALLENGES = [
  {
    icon: Clock,
    title: "Time-Consuming Manual Billing",
    desc: "Slow counter queues caused by manual medicine pricing and handwritten record keeping.",
  },
  {
    icon: PackageSearch,
    title: "Unclear Available Medicine Stock",
    desc: "Difficulty tracking exact remaining strips, boxes, and loose units across busy shifts.",
  },
  {
    icon: CalendarX2,
    title: "Missed Expiry Dates",
    desc: "Medicines expiring on shelves without timely batch monitoring and early alerts.",
  },
  {
    icon: FileWarning,
    title: "Incomplete Supplier Purchase Records",
    desc: "Missing GRN invoices, trade prices, bonus quantities, and supplier balance history.",
  },
  {
    icon: BookOpenCheck,
    title: "Customer Khata & Payment Gaps",
    desc: "Difficulty tracking customer credit entries, partial collections, and overdue balances.",
  },
  {
    icon: TrendingDown,
    title: "Limited Daily Profit Visibility",
    desc: "No clear view of daily sales, expenses, cashbook totals, and actual net profit.",
  },
  {
    icon: Users,
    title: "Managing Staff & Counters",
    desc: "Coordinating multiple cashiers, shifts, permissions, and pharmacy counters cleanly.",
  },
  {
    icon: Calculator,
    title: "Repetitive Calculations & Data Entry",
    desc: "Repeating the same stock counts, discounts, and account calculations every evening.",
  },
];

export function ChallengeAndIntro() {
  return (
    <>
      {/* Section 1: Why Pharmacy Management Software Matters */}
      <section
        id="why-pharmacy-software"
        className="scroll-mt-20 border-b border-stone-200/80 bg-[#FAF8F6] py-20 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <Reveal>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                  Why Pharmacy Management Software Matters
                </p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                  Every sale changes stock. Every purchase changes supplier accounts.
                </h2>
              </Reveal>
            </div>
            <div className="lg:col-span-5">
              <Reveal delayMs={80}>
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  A pharmacy may handle thousands of medicines and hundreds of transactions every
                  day. When stock, purchases, Khata, and accounts are managed separately, even a
                  busy medical store faces avoidable losses.
                </p>
              </Reveal>
            </div>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CHALLENGES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.title} delayMs={idx * 45}>
                  <div className="group relative h-full rounded-2xl border border-stone-200/90 bg-white p-5 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_14px_34px_-14px_rgba(234,88,12,0.18)]">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] transition-colors duration-200 group-hover:bg-[#EA580C] group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>

          <Reveal delayMs={200}>
            <div className="mt-10 rounded-2xl border border-orange-200/80 bg-white p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
              <div className="space-y-1">
                <p className="font-display text-base font-bold text-slate-950 sm:text-lg">
                  A good pharmacy POS software in Pakistan should simplify work — never complicate it.
                </p>
                <p className="text-sm text-slate-600">
                  That is the exact purpose behind AivraSolPOS: clear navigation, familiar pharmacy
                  workflows, and dependable financial accuracy from day one.
                </p>
              </div>
              <a
                href="#features"
                className="mt-4 inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C2410C] sm:mt-0"
              >
                Explore 12 Modules
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Section 2: Introducing AivraSolPOS + 42,000+ Catalog Spotlight */}
      <section className="border-b border-stone-200/80 bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <Reveal>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                  Introducing AivraSolPOS
                </p>
                <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                  A Complete Pharmacy Management Solution Built for Real Pakistani Medical Stores
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-600">
                  Whether you operate a neighborhood medical store or manage a growing multi-counter
                  pharmacy business, AivraSolPOS gives cashiers, pharmacists, and owners one central
                  environment for daily operations.
                </p>

                <ul className="mt-6 space-y-3">
                  {[
                    "Clear navigation designed around real Pakistani pharmacy workflows",
                    "Unified sales, inventory, supplier purchases, Khata & financial reporting",
                    "Easy to learn for counter staff without heavy technical training",
                    "Windows Desktop POS, Android POS App, Owner App & Pharmacy Website options",
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-3 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>

            {/* 42,000+ Medicine Catalog Architectural Spotlight Card */}
            <div className="lg:col-span-6">
              <Reveal delayMs={120}>
                <div className="relative overflow-hidden rounded-3xl border border-stone-800 bg-[#141210] p-7 text-white shadow-[0_24px_56px_-24px_rgba(15,23,42,0.45)] sm:p-9">
                  <div
                    className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full opacity-25 blur-3xl"
                    style={{ background: "radial-gradient(circle, #EA580C 0%, transparent 70%)" }}
                  />
                  <div className="relative">
                    <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/30 bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-300">
                      <Database className="h-3.5 w-3.5" />
                      Pre-Loaded Reference Database
                    </div>

                    <p className="mt-5 font-display text-4xl font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
                      42,000+{" "}
                      <span className="text-[#F97316]">Medicines</span>
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-stone-300 sm:text-base">
                      Entering every medicine manually slows down pharmacy setup. AivraSolPOS
                      provides instant access to an extensive catalog of over 42,000 medicines to
                      speed up product creation and daily identification.
                    </p>

                    <div className="mt-6 grid grid-cols-2 gap-3 border-t border-stone-800 pt-6 text-xs">
                      <div className="rounded-xl bg-white/5 p-3.5 ring-1 ring-white/10">
                        <p className="font-semibold text-white">Fast Medicine Setup</p>
                        <p className="mt-1 text-stone-400">
                          Search brands, generics, packings &amp; strengths in milliseconds.
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/5 p-3.5 ring-1 ring-white/10">
                        <p className="font-semibold text-white">Your Own Prices &amp; Stock</p>
                        <p className="mt-1 text-stone-400">
                          Actual stock quantities, trade prices &amp; retail prices remain private to
                          your pharmacy.
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap gap-3">
                      <Link
                        href="/android-app"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C2410C]"
                      >
                        Try on Android App
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        href="/download"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 px-4 py-2.5 text-xs font-semibold text-stone-200 transition-colors hover:border-stone-500 hover:text-white"
                      >
                        Download Windows POS
                      </Link>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
