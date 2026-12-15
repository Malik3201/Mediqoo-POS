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
  PackageX,
  Undo2,
  ShieldAlert,
  Landmark,
  Printer,
  Wifi,
  Wallet,
  ScanLine,
  BarChart3,
} from "lucide-react";
import { Reveal } from "./Reveal";

type Category = "all" | "counter" | "finance" | "compliance" | "digital";

interface FeatureItem {
  num: string;
  category: Exclude<Category, "all">;
  title: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  bullets: string[];
  link?: { label: string; href: string };
}

const FEATURES: FeatureItem[] = [
  {
    num: "01",
    category: "counter",
    title: "Fast Retail & Wholesale Pharmacy Billing",
    summary:
      "Keyboard-first billing engineered for busy Pakistani pharmacy counters — instant search, barcode & GS1 scanning, blank-cash checkout, multi-unit sales, and split payments.",
    icon: Receipt,
    bullets: [
      "Retail & wholesale billing with optional Wholesale Customer Sale Price",
      "Sell full Boxes, Strips, or loose Tablets with automatic FEFO batch selection",
      "Blank-cash instant checkout, Cash/Card/Wallet/Khata/COD & split payments",
      "Sequential discounts, FOC / bonus goods, below-cost warnings & held bills",
      "Quotations, repeat invoices, loose/unlisted sales & doctor service charges",
    ],
  },
  {
    num: "02",
    category: "counter",
    title: "Advanced Inventory & Lifetime Audit Ledger",
    summary:
      "Track every batch, expiry date, shelf location, and unit conversion with a complete Ctrl+S item movement ledger that reconciles stock with zero discrepancy.",
    icon: Boxes,
    bullets: [
      "Unlimited batches per medicine with individual expiry, cost & MRP",
      "Unit-aware reorder levels (Box / Strip / Tablet) & low-stock alerts",
      "GS1 DataMatrix 2D barcode auto-fill for GTIN, Batch # & Expiry Date",
      "Ctrl+S lifetime movement history across GRNs, sales, returns & write-offs",
      "Real-time WAC stock valuation & printable Selected Products PDF lists",
    ],
  },
  {
    num: "03",
    category: "counter",
    title: "42,000+ Pakistan & Veterinary Medicine Catalog",
    summary:
      "Skip tedious manual typing. Search over 42,000 Pakistani human & veterinary medicines by brand, generic salt, strength, or manufacturer while keeping your own prices and stock.",
    icon: Database,
    bullets: [
      "42,000+ ready Pakistani medicine reference records + Vet catalog",
      "Instant onboarding by brand name, generic salt, strength & pack size",
      "Auto EAN-13 barcode generator for unlabelled or loose items",
      "Pharmacy-specific stock, purchase TP, wholesale rate & retail MRP",
    ],
  },
  {
    num: "04",
    category: "counter",
    title: "Integrated Damage, Expiry & Supplier Claims",
    summary:
      "Record damaged, broken, or expired stock in 1 click directly from Sales Returns, Inventory, Purchase GRN Detail, or Expiry Rescue — without leaving your screen.",
    icon: PackageX,
    bullets: [
      "Immediate write-off OR Quarantine for Supplier Claim tracking",
      "Full/partial Supplier Credit Note settlement, rejection, or batch release",
      "Strict exact-batch deduction preserving WAC with zero COGS double-count",
      "Automatic Narcotics entries & Daily Closing Section M loss reporting",
    ],
  },
  {
    num: "05",
    category: "counter",
    title: "Sales Returns, FOC Netting & Smart Refunds",
    summary:
      "Process invoice-linked or loose returns in seconds with 1-click Good, Damaged, Expired, or Supplier Claim disposition routing right inside the return screen.",
    icon: Undo2,
    bullets: [
      "Full, partial, loose-unit & FOC/bonus return support with Net FOC register",
      "Inline Good (Restock) / Damaged / Expired / Supplier Claim routing",
      "Smart Cash, Bank, Wallet & Khata offset refunds with zero double-deduction",
      "Instant printable thermal or A4 customer return receipts",
    ],
  },
  {
    num: "06",
    category: "counter",
    title: "Narcotics & Controlled Medicines Register",
    summary:
      "Automatic regulatory tracking for controlled drugs — every purchase, sale, return, and write-off records patient, doctor, CNIC, and Rx details automatically.",
    icon: ShieldAlert,
    bullets: [
      "Auto-populated immutable ledger for every controlled medicine",
      "Captures patient name, CNIC, doctor name, Rx # & running stock balance",
      "Covers purchases, sales, customer returns & damage/expiry write-offs",
      "Date-range filter & clean printable register for drug inspector audits",
    ],
  },
  {
    num: "07",
    category: "finance",
    title: "Smart Mixed-Unit Purchasing & Reorder POs",
    summary:
      "Enter 1 Box + 2 Strips + 5 Tablets on a single line while keeping TP & MRP locked to commercial box pricing — plus bidirectional TP/MRP math and smart reorder lists.",
    icon: Truck,
    bullets: [
      "Mixed-unit purchase lines & Opening Stock mode without supplier link",
      "Decoupled commercial Box TP/MRP + automatic margin & retail discount math",
      "Clean Supplier TP never contaminated by FOC bonus, tax, or old WAC",
      "Line-by-line sequence vs Company grouping toggle + Supplier bill variance check",
      "Purchase Orders, smart reorder builder, GRN reversals, returns & Excel import",
    ],
  },
  {
    num: "08",
    category: "finance",
    title: "Customer Khata, Supplier Ledger & Prescriptions",
    summary:
      "Purpose-built for Pakistani pharmacy credit operations — complete running ledgers for customer Khata receivables, supplier payables, advances, and prescriptions.",
    icon: BookOpenCheck,
    bullets: [
      "Customer Khata ledger, partial collections, invoice allocation & small-balance rounding",
      "Pay older Khata balances automatically from cash overpayment at checkout",
      "Supplier payables, advance payments, credit notes, refunds & audited reversals",
      "Patient prescription records linked cleanly to pharmacy billing",
    ],
  },
  {
    num: "09",
    category: "finance",
    title: "Multi-Account Cashbook, Drawer & Net Worth",
    summary:
      "Track Physical Cash, named Bank accounts, and JazzCash/EasyPaisa Wallets separately — with Profit & Loss Waterfall, Collected Profit, and Business Position.",
    icon: Wallet,
    bullets: [
      "Physical Cash, Bank/Card & Mobile Wallets + internal transfers with auto-netting",
      "Strict Owner Capital vs Operating Profit separation + negative cash guard",
      "Cash Drawer shift float, PKR denomination counter & Money Issues wizard",
      "Live Business Position (Cash + Stock + Receivables − Payables = Net Worth)",
    ],
  },
  {
    num: "10",
    category: "finance",
    title: "Daily Closing (Z-Report) & Multi-User Shifts",
    summary:
      "Close every day with complete financial clarity across sales, returns, expenses, shifts, FOC profit bridge, and damage loss — with role-based staff accountability.",
    icon: Users,
    bullets: [
      "Role-based permissions & PIN login for Owner, Manager, Pharmacist & Cashier",
      "Operator shift start/end, safe handovers, float carry-forward & admin takeover",
      "Comprehensive Z-Report (Sections A–M) including FOC & Damage summaries",
      "Prints cleanly on 80mm/58mm thermal rolls and A4 sheets",
    ],
  },
  {
    num: "11",
    category: "compliance",
    title: "FBR Fiscal Invoicing (DI v1.12 & POS IMS)",
    summary:
      "Ready for Pakistani FBR compliance with both Digital Invoicing (PRAL / Licensed Integrator) and Tier-1 Retail POS IMS — featuring 1-click Demo Test & fast counter checkout.",
    icon: Landmark,
    bullets: [
      "Multi-schedule pharmacy tax engine (8th Sch. 1%, 6th Sch. Exempt, 3rd Sch. MRP, 18%)",
      "1-Click Demo Test & Live Billing Demo Mode with Demo QR (no token needed)",
      "Guided 3-step real FBR connection with OS-encrypted vault & Tax Verifier",
      "Dedicated FBR Invoice Section + Official QR, fast 2.2s live or 0ms instant print",
      "Offline encrypted fiscal outbox, Credit Notes on returns & single-coordinator sync",
    ],
  },
  {
    num: "12",
    category: "compliance",
    title: "Universal Thermal, Urdu, A4 & Label Printing",
    summary:
      "Print identical, sharp receipts across Speed-X, Black Copper, HP, Bixolon, Epson & Xprinter — with Urdu RTL footer policies, Pharmacy Logo, Website QR & Barcode Labels.",
    icon: Printer,
    bullets: [
      "Universal 58mm/80mm HTML receipt engine — same crisp design on every printer",
      "Live Invoice Preview, block layout builder, Urdu RTL lines & custom ink weights",
      "Automated 'Scan to Shop Online' Website QR + dedicated FBR verification block",
      "Professional A4 wholesale invoices & customizable Zebra/thermal barcode labels",
    ],
  },
  {
    num: "13",
    category: "compliance",
    title: "Multi-Counter LAN Sync, WAL Speed & Backups",
    summary:
      "Built offline-first with an O(1) WAL encrypted storage engine for millisecond checkout even on huge data — syncing multiple Windows PCs and Android devices over Wi-Fi/LAN.",
    icon: Wifi,
    bullets: [
      "Protocol v2 real-time LAN sync (Main PC ↔ Client PCs ↔ Android Mobile POS)",
      "Offline queue with automatic reconciliation & per-terminal invoice numbering",
      "Wireless Remote Mobile Scanner: scan barcodes on phone straight into Desktop PC",
      "AES-256 encrypted storage, twin-mirror safety, local + secondary drive & Cloud Backups",
      "SHA-256 verified hot updates with automatic boot-health rollback protection",
    ],
  },
  {
    num: "14",
    category: "digital",
    title: "AivraSol POS Android App (Full Mobile POS)",
    summary:
      "A complete Android Pharmacy POS sharing the exact same business engine as Desktop — run Standalone, as Main, or synced as a live Client counter with camera barcode scanning.",
    icon: Smartphone,
    bullets: [
      "Direct license-key activation, offline SQLite & Protocol v2 LAN sync",
      "Phone camera EAN-13 & GS1 DataMatrix scanner + Bluetooth/Wi-Fi receipt printing",
      "Full Billing, Purchases, Reorder POs, Inventory, Returns (with Damage pills) & Khata",
      "1:1 Low Stock & Valuation parity with Desktop + in-app OTA hot updates",
    ],
    link: { label: "Download Android POS App", href: "/android-app" },
  },
  {
    num: "15",
    category: "digital",
    title: "AivraSol Owner App & Web Owner Portal",
    summary:
      "Monitor your pharmacy from anywhere in real time — check live daily sales, net profit, cash & bank balances, stock alerts, staff shifts, and cloud backups on your phone.",
    icon: LineChart,
    bullets: [
      "Dedicated Android Owner App APK + secure browser-based Owner Portal",
      "Live sales, profit, cashbook, Khata receivables & supplier payables overview",
      "Low-stock & near-expiry alerts, shift summaries & verified cloud backup history",
      "Remote pharmacy website & online order management controls",
    ],
    link: { label: "Download Owner App", href: "/owner-app" },
  },
  {
    num: "16",
    category: "digital",
    title: "Aiva AI Assistant & Business Intelligence",
    summary:
      "Ask plain-language questions (text or voice) about live sales, profit, or expiring stock — backed by automated pharmacy intelligence tools that protect your margins.",
    icon: Sparkles,
    bullets: [
      "Aiva AI Copilot with live pharmacy data Q&A & voice assistance",
      "Pharmacy Health Score, Expiry Rescue & Dead Stock Doctor",
      "Purchase Price Anomaly detector & Lost Sale Memory tracker",
      "Medicine Substitute Finder (same-salt alternatives) & Smart Purchase Assistant",
    ],
  },
  {
    num: "17",
    category: "digital",
    title: "Branded Pharmacy Website & Online Store",
    summary:
      "Launch your own online pharmacy synced directly with POS stock, prices, and photos — receiving customer orders straight into Desktop & Mobile POS with COD tracking.",
    icon: Globe,
    bullets: [
      "Branded storefront with smart medicine search, departments & location map",
      "Upload medicine photos directly from Android Mobile POS camera",
      "Live online order alerts, stock verification, dispatch & COD collection ledger",
      "Automatic 'Scan to Shop Online' QR code printed on every pharmacy receipt",
    ],
  },
  {
    num: "18",
    category: "digital",
    title: "WhatsApp Alerts & 50+ Business Reports",
    summary:
      "Automated owner WhatsApp notifications paired with over 50 built-in pharmacy reports covering every rupee of sales, profit, tax, stock, expiry, FOC, Khata, and suppliers.",
    icon: BellRing,
    bullets: [
      "Configurable WhatsApp alerts for daily closings, cash shortages & stock alerts",
      "50+ filterable reports across 11 categories with 1-click PDF & Excel export",
      "Gross & Net Profit, Hourly/Category/Company Sales, Tax & FOC registers",
      "Outstanding Receivables, Payables, Stock Movement, Dead Stock & Expiry lists",
    ],
  },
];

const TABS: { id: Category; label: string; count: number }[] = [
  { id: "all", label: "All 18 Modules", count: 18 },
  { id: "counter", label: "Billing, Stock & Damage", count: 6 },
  { id: "finance", label: "Purchases, Khata & Finance", count: 4 },
  { id: "compliance", label: "FBR, Printing & Sync", count: 3 },
  { id: "digital", label: "Mobile, Owner, AI & Web", count: 5 },
];

const REPORT_GROUPS = [
  {
    title: "Sales & Revenue (16 Reports)",
    items: [
      "Daily Sales Summary",
      "Net Sales Summary",
      "Sales Detail (Invoices)",
      "Sales by Payment Method",
      "Hourly Sales",
      "Top Selling Medicines",
      "Least Selling Medicines",
      "Product Sales Analysis",
      "Category Sales & Profit",
      "Manufacturer / Company Sales",
      "Sales by Customer",
      "Discount Report",
      "FOC Given (Free Goods)",
      "Returned Sales",
      "Product Returns",
      "Customer Returns",
    ],
  },
  {
    title: "Profitability & Accounting (12 Reports)",
    items: [
      "Gross Profit",
      "Invoice Profit Analysis",
      "Customer Profit Analysis",
      "Monthly Profit & Loss",
      "Income & Expense Analysis",
      "Cash Book",
      "Tax Summary (FBR Ready)",
      "Collected Profit",
      "Business Position (Net Worth)",
      "Service Charges Report",
      "Daily Closing Z-Report",
      "Shift Audit Report",
    ],
  },
  {
    title: "Inventory, Expiry & Compliance (12 Reports)",
    items: [
      "Current Stock",
      "Inventory Valuation",
      "Low Stock / Reorder",
      "Out of Stock",
      "Negative Stock",
      "Stock Movement Analysis",
      "Batch Stock",
      "Expiring / Expired Batches",
      "Expired Stock",
      "Medicine Master List",
      "Damage & Supplier Claim Register",
      "Narcotics Register",
    ],
  },
  {
    title: "Purchases, Khata & Suppliers (13 Reports)",
    items: [
      "Purchase Summary",
      "Purchase Detail (Line-Level)",
      "Purchase by Supplier",
      "Purchase by Product",
      "FOC / Bonus Stock Received",
      "Purchase Discounts",
      "Purchase Returns",
      "Customer List",
      "Credit Sales (Khata)",
      "Outstanding Receivables",
      "Customer Payments Received",
      "Supplier List & Payments",
      "Outstanding Payables",
    ],
  },
];

const MOBILE_CAPABILITIES = [
  "Direct License-Key Activation (No .aivra File Needed)",
  "Standalone, Main Server, or Live LAN Client Modes",
  "Phone Camera Barcode & GS1 DataMatrix Scanner",
  "Wireless Remote Scanner Mode (Phone → Desktop PC)",
  "Retail & Wholesale Billing, FOC, Discounts & Khata",
  "Bluetooth & Wi-Fi 58mm/80mm Receipt Print + WhatsApp PDF",
  "Purchases, Mixed Units, Opening Stock & Reorder POs",
  "42,000+ Medicine Catalog + Product Photo Upload",
  "Sales Returns with 1-Tap Damage / Expiry / Supplier Claim",
  "Full Customer Khata, Supplier Ledger & Cashbook",
  "Live Online Orders, COD Tracking & Smart Push Alerts",
  "Encrypted Offline SQLite, Backup/Restore & OTA Hot Updates",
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
                Complete Feature Catalog — Desktop POS &amp; Mobile App
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                18 Production Modules Built for Every Part of Your Pharmacy
              </h2>
              <p className="mt-3 text-base text-slate-600">
                From millisecond counter billing, mixed-unit purchasing, damage/expiry claims, and
                FBR integration to 50+ reports, Android Mobile POS, Owner App, AI Assistant, and
                your own Pharmacy Website.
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
              <Reveal key={feat.num} delayMs={(idx % 3) * 50}>
                <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_18px_40px_-18px_rgba(234,88,12,0.22)]">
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

                  {feat.bullets.length > 0 && (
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

        {/* Complete 50+ Built-In Reports & Android Mobile POS Matrix */}
        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          {/* 50+ Reports Directory */}
          <Reveal className="lg:col-span-7">
            <div className="h-full rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#EA580C] ring-1 ring-orange-100">
                    <BarChart3 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-display text-[11px] font-bold uppercase tracking-widest text-[#EA580C]">
                      PDF &amp; Excel Export Ready
                    </p>
                    <h3 className="font-display text-xl font-extrabold text-slate-950">
                      50+ Built-In Reports &amp; Registers
                    </h3>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-[#C2410C] ring-1 ring-orange-200">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Custom Date Ranges
                </span>
              </div>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {REPORT_GROUPS.map((group) => (
                  <div key={group.title} className="space-y-2.5">
                    <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      {group.title}
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {group.items.map((rep) => (
                        <span
                          key={rep}
                          className="rounded-lg border border-stone-200/90 bg-[#FAF8F6] px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-orange-300 hover:bg-orange-50/70 hover:text-[#C2410C]"
                        >
                          {rep}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          {/* Complete Android Mobile POS Capability Spotlight */}
          <Reveal delayMs={90} className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between rounded-3xl border-2 border-orange-200 bg-gradient-to-br from-[#FFF9F5] via-white to-orange-50/40 p-6 shadow-[0_18px_46px_-26px_rgba(234,88,12,0.25)] sm:p-8">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EA580C] text-white shadow-sm">
                    <ScanLine className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-display text-[11px] font-bold uppercase tracking-widest text-[#EA580C]">
                      Full Android Pharmacy POS
                    </p>
                    <h3 className="font-display text-xl font-extrabold text-slate-950">
                      Everything in AivraSol Mobile App
                    </h3>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  Built on the exact same shared core engine as Desktop POS — run your pharmacy on
                  Android standalone or synced live over Wi-Fi with your Main PC.
                </p>

                <ul className="mt-5 space-y-2.5">
                  {MOBILE_CAPABILITIES.map((cap) => (
                    <li key={cap} className="flex items-start gap-2.5 text-xs font-medium text-slate-700">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EA580C]" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5 border-t border-orange-200/70 pt-5">
                <Link
                  href="/android-app"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#C2410C]"
                >
                  Android POS APK
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/owner-app"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-white px-4 py-2.5 text-xs font-bold text-[#C2410C] transition-colors hover:bg-orange-50"
                >
                  Owner App APK
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
