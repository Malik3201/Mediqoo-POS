"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Receipt,
  Boxes,
  Database,
  Truck,
  BookOpenCheck,
  LineChart,
  Smartphone,
  Sparkles,
  BellRing,
  Globe,
  FileSpreadsheet,
  Users,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { Reveal } from "./Reveal";

type Category = "all" | "counter" | "purchasing" | "digital";

interface FeatureItem {
  num: string;
  category: Exclude<Category, "all">;
  title: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  bullets?: string[];
  link?: { label: string; href: string };
}

const FEATURES: FeatureItem[] = [
  {
    num: "01",
    category: "counter",
    title: "Fast and Easy Pharmacy Billing",
    summary:
      "Built for busy medical store counters — rapid medicine searches, barcode identification, retail & wholesale sales, discounts, and clean receipt printing.",
    icon: Receipt,
    bullets: [
      "Retail and wholesale medicine billing",
      "Barcode-based product searching",
      "Cash and credit sales + Customer Khata billing",
      "Discounts, payment handling & sales returns",
      "Previous invoice history & thermal receipt printing",
    ],
  },
  {
    num: "02",
    category: "counter",
    title: "Advanced Medicine Inventory Management",
    summary:
      "Maintain accurate product quantities, batch numbers, expiry dates, and stock movement trails so critical medicines never slip through the cracks.",
    icon: Boxes,
    bullets: [
      "Medicine stock records & product search",
      "Batch and expiry-date management",
      "Low-stock monitoring & stock movement history",
      "Purchase and selling units + inventory valuation",
      "Controlled stock adjustments & replenishment visibility",
    ],
  },
  {
    num: "03",
    category: "counter",
    title: "Extensive Catalog of 42,000+ Medicines",
    summary:
      "Skip tedious manual catalog entry. Search over 42,000 medicines to quickly create product records while keeping your pharmacy's stock, purchase TP, and selling prices completely your own.",
    icon: Database,
    bullets: [
      "42,000+ ready medicine reference entries",
      "Faster product onboarding & routine identification",
      "Pharmacy-specific stock, purchase cost & retail MRP",
    ],
  },
  {
    num: "04",
    category: "purchasing",
    title: "Smart Purchase and Reorder Management",
    summary:
      "Record supplier GRNs with trade prices, batches, expiry dates, discounts, bonus quantities, and smart reorder lists without repetitive manual math.",
    icon: Truck,
    bullets: [
      "Supplier-wise purchases & full purchase history",
      "Smart Purchase, Reorder Management & Purchase Orders",
      "Reorder-level monitoring & bonus/free (FOC) handling",
      "Purchase returns & direct supplier account integration",
    ],
  },
  {
    num: "05",
    category: "purchasing",
    title: "Customer Khata and Supplier Ledger",
    summary:
      "Manage Pakistani pharmacy credit workflows cleanly — record customer credit sales, collections, supplier purchases, and payments with full transaction history.",
    icon: BookOpenCheck,
    bullets: [
      "Complete Customer Khata & receivables tracking",
      "Supplier payables, payments & balance history",
      "Instant lookup of outstanding balances at the counter",
    ],
  },
  {
    num: "06",
    category: "digital",
    title: "AivraSol Owner App",
    summary:
      "Stay informed about pharmacy performance without always sitting at the counter. Review sales summaries, stock insights, and financial overviews remotely.",
    icon: LineChart,
    bullets: [
      "Live sales performance & daily summaries",
      "Stock-related insights & low-stock visibility",
      "Financial overviews through supported configurations",
    ],
    link: { label: "Open Owner Portal", href: "/portal/login" },
  },
  {
    num: "07",
    category: "digital",
    title: "Mobile App for Pharmacy Management",
    summary:
      "Access pharmacy management directly on compatible Android devices. Ask our team about supported multi-device configurations and LAN synchronization.",
    icon: Smartphone,
    bullets: [
      "Native Android POS application",
      "Billing, purchases, returns & stock lookup on mobile",
      "Supported multi-device & synchronization options",
    ],
    link: { label: "Download Android App", href: "/android-app" },
  },
  {
    num: "08",
    category: "digital",
    title: "AI Assistant",
    summary:
      "Modern AI-assisted pharmacy management built right into AivraSolPOS — making intelligent software assistance practical and accessible for everyday store operations.",
    icon: Sparkles,
    bullets: [
      "AI-assisted pharmacy insights & guidance",
      "Accessible workflow help for daily store operations",
    ],
  },
  {
    num: "09",
    category: "digital",
    title: "WhatsApp Alerts and Notifications",
    summary:
      "Configurable WhatsApp alerts keep pharmacy owners updated on important business activities alongside the desktop POS and mobile environment.",
    icon: BellRing,
    bullets: [
      "Configurable business activity notifications",
      "Timely alerts directly on owner WhatsApp",
    ],
  },
  {
    num: "10",
    category: "digital",
    title: "Pharmacy Website and Online Store",
    summary:
      "Launch a branded online presence for your pharmacy — showcase medicines, share store information, and enable supported online ordering options.",
    icon: Globe,
    bullets: [
      "Custom pharmacy website branding & store info",
      "Product catalog display & supported online ordering",
    ],
  },
  {
    num: "11",
    category: "purchasing",
    title: "Daily Closing, Cashbook & Financial Reports",
    summary:
      "Understand your real business performance beyond raw sales totals — complete cashbook, payables, receivables, profit reporting, and shift cash reconciliation.",
    icon: FileSpreadsheet,
    bullets: [
      "Daily sales summaries, purchases, expenses & cashbook",
      "Customer receivables, supplier payables & profit reports",
      "Payment method breakdowns & business insights",
      "Daily Closing, staff shifts & physical cash reconciliation",
    ],
  },
  {
    num: "12",
    category: "counter",
    title: "Multi-User and Staff Management",
    summary:
      "Organize staff access with role-based permissions around counter responsibilities, with supported multi-device setups tailored during installation.",
    icon: Users,
    bullets: [
      "Role-based staff access & counter permissions",
      "Operator shift accountability & audit trails",
      "Multi-device terminal configurations available",
    ],
  },
];

const TABS: { id: Category; label: string; count: number }[] = [
  { id: "all", label: "All 12 Features", count: 12 },
  { id: "counter", label: "Billing, Stock & Staff", count: 4 },
  { id: "purchasing", label: "Purchasing, Khata & Reports", count: 3 },
  { id: "digital", label: "Mobile, Owner App, AI & Web", count: 5 },
];

export function Features() {
  const [activeTab, setActiveTab] = useState<Category>("all");

  const visible =
    activeTab === "all"
      ? FEATURES
      : FEATURES.filter((f) => f.category === activeTab);

  return (
    <section
      id="features"
      className="scroll-mt-20 border-b border-stone-200/80 bg-[#FAF8F6] py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <Reveal>
              <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                Key Features of AivraSolPOS
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                12 Practical Modules Engineered for Every Part of Your Pharmacy
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Everything you need from rapid counter billing to supplier ledgers, daily closing,
                mobile access, and online store growth — unified in one platform.
              </p>
            </Reveal>
          </div>

          {/* Interactive Filter Tabs */}
          <Reveal delayMs={100}>
            <div className="flex flex-wrap gap-2">
              {TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-200 ${
                      active
                        ? "bg-[#EA580C] text-white shadow-[0_4px_14px_rgba(234,88,12,0.28)]"
                        : "border border-stone-200 bg-white text-slate-600 hover:border-orange-300 hover:text-[#EA580C]"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? "bg-white/20 text-white" : "bg-stone-100 text-slate-500"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </Reveal>
        </div>

        {/* Feature Cards Grid */}
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <Reveal key={feat.num} delayMs={(idx % 3) * 60}>
                <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_18px_40px_-18px_rgba(234,88,12,0.22)]">
                  {/* Top orange slide-in bar on hover */}
                  <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-[#EA580C] transition-transform duration-300 group-hover:scale-x-100" />

                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] ring-1 ring-orange-100 transition-colors duration-200 group-hover:bg-[#EA580C] group-hover:text-white group-hover:ring-[#EA580C]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-display text-xs font-extrabold tracking-widest text-stone-300 transition-colors group-hover:text-orange-400">
                      {feat.num}
                    </span>
                  </div>

                  <h3 className="mt-5 font-display text-lg font-bold tracking-tight text-slate-950">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.summary}</p>

                  {feat.bullets && feat.bullets.length > 0 && (
                    <ul className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                      {feat.bullets.map((b) => (
                        <li
                          key={b}
                          className="flex items-start gap-2 text-xs leading-relaxed text-slate-600"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {feat.link && (
                    <div className="mt-auto pt-5">
                      <Link
                        href={feat.link.href}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#EA580C] transition-colors hover:text-[#C2410C]"
                      >
                        {feat.link.label}
                        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </Link>
                    </div>
                  )}
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
