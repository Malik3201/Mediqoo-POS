"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, MessageCircle, Smartphone, Monitor, ArrowRight } from "lucide-react";
import { Reveal } from "./Reveal";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20would%20like%20information%20and%20a%20demonstration%20of%20AivraSolPOS.";

const FAQS = [
  {
    q: "What is the best pharmacy management software for medical stores in Pakistan?",
    a: "The right software depends on a pharmacy's size, daily sales volume, inventory requirements, staff, and budget. AivraSolPOS is a strong option for pharmacies looking for integrated billing, purchasing, inventory, and financial management tools built for Pakistani medical stores.",
  },
  {
    q: "What is AivraSolPOS?",
    a: "AivraSolPOS is a complete pharmacy management and billing software solution designed specifically for medical stores and pharmacies in Pakistan.",
  },
  {
    q: "How much does AivraSolPOS cost?",
    a: "AivraSolPOS costs Rs 1,990 per month, with Rs 5,000 one-time installation charges.",
  },
  {
    q: "Does AivraSolPOS support medicine stock management?",
    a: "Yes. It includes comprehensive medicine inventory features, batch and expiry tracking, stock movement history, low-stock monitoring, and stock management tools.",
  },
  {
    q: "Is a Mobile App available?",
    a: "Yes. AivraSol provides a native Android Mobile App for supported pharmacy functions, available to download directly from our Android App page.",
  },
  {
    q: "Does AivraSolPOS include an Owner App?",
    a: "Yes. The AivraSol Owner App (available on our dedicated Owner App page) and Web Owner Portal provide live remote monitoring of sales, profit, cash & bank balances, stock alerts, shifts, and cloud backups.",
  },
  {
    q: "Does AivraSolPOS support FBR Digital Invoicing and Tier-1 POS Integration?",
    a: "Yes. AivraSolPOS supports both official Pakistani FBR pathways — Digital Invoicing (DI v1.12 via PRAL / Licensed Integrator) and Tier-1 Retail POS IMS — with multi-schedule pharmacy tax profiles, dedicated invoice QR sections, offline fiscal queuing, Credit Notes, and a 1-click Demo Test mode.",
  },
  {
    q: "Which thermal receipt and barcode label printers work with AivraSolPOS?",
    a: "AivraSolPOS uses a universal 58mm/80mm HTML receipt engine so Speed-X, Black Copper, HP, Bixolon, Epson, Xprinter, and standard Windows thermal printers all print the same crisp layout with Urdu footer lines, pharmacy logo, Website QR, and FBR QR — plus Zebra and thermal barcode label printing.",
  },
  {
    q: "Can multiple counters and Android phones sync with one Main PC?",
    a: "Yes. Using Protocol v2 real-time LAN Sync over local Wi-Fi, multiple Windows Client PCs and Android Mobile POS devices stay synced with your Main PC — and any Android handset can also act as a wireless barcode scanner directly for Desktop Billing and Purchases.",
  },
  {
    q: "Can AivraSolPOS help manage customer credit and supplier payments?",
    a: "Yes. The system includes full Customer Khata, Supplier Ledger, payment collections, and related financial management functions.",
  },
  {
    q: "Can I use AivraSolPOS in Offline Mode?",
    a: "Please contact AivraSol Support on WhatsApp (+92 322 4262862) for Offline Mode availability, device requirements, configuration, and supported workflows.",
  },
  {
    q: "How do I get AivraSolPOS?",
    a: "Visit https://aivrasol.com or contact the AivraSol team on WhatsApp at +92 322 4262862 for information about the software, installation, and a live demonstration.",
  },
];

export function FaqAndFinalCta() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <>
      {/* FAQ Section */}
      <section id="faq" className="scroll-mt-20 border-b border-stone-200/80 bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <Reveal>
              <p className="font-display text-xs font-bold uppercase tracking-widest text-[#EA580C]">
                Frequently Asked Questions
              </p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                Common Questions About AivraSolPOS
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Straight answers about pricing, medicine stock, Mobile App, Owner App, Khata, and
                getting started.
              </p>
            </Reveal>
          </div>

          <div className="mt-12 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <Reveal key={item.q} delayMs={Math.min(idx * 35, 210)}>
                  <div
                    className={`overflow-hidden rounded-2xl border transition-all duration-200 ${
                      isOpen
                        ? "border-orange-300 bg-[#FFFBF8] shadow-[0_10px_28px_-16px_rgba(234,88,12,0.22)]"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
                    >
                      <span className="font-display text-sm font-bold text-slate-950 sm:text-base">
                        {item.q}
                      </span>
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200 ${
                          isOpen
                            ? "rotate-180 bg-[#EA580C] text-white"
                            : "bg-stone-100 text-slate-600"
                        }`}
                      >
                        <ChevronDown className="h-4 w-4" />
                      </span>
                    </button>
                    <div
                      className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                        isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="px-5 pb-5 text-sm leading-relaxed text-slate-600 sm:px-6">
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Thoughts & Executive Closing CTA */}
      <section className="bg-[#FAF8F6] py-20 lg:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#EA580C] via-[#DC4C08] to-[#B93B06] p-8 text-white shadow-[0_28px_64px_-24px_rgba(234,88,12,0.5)] sm:p-12 lg:p-14">
              <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-black/15 blur-3xl" />

              <div className="relative grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-orange-100">
                    Final Thoughts
                  </p>
                  <h2 className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-[-0.025em] text-white sm:text-4xl">
                    AivraSolPOS: Smart Pharmacy Management, Made Simple.
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-orange-50/95 sm:text-base">
                    Choosing pharmacy management software is an important decision for any medical
                    store owner. AivraSolPOS combines billing, stock management, purchasing,
                    customer Khata, supplier ledgers, daily financial reports, a 42,000+ medicine
                    catalog, Mobile App, Owner App, AI Assistant, WhatsApp Alerts, and pharmacy
                    website options in one affordable solution.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-orange-100">
                    <span>Monthly Subscription: Rs 1,990</span>
                    <span>•</span>
                    <span>One-Time Setup: Rs 5,000</span>
                    <span>•</span>
                    <span>WhatsApp: +92 322 4262862</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 lg:col-span-5">
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-6 py-4 text-sm font-bold text-[#C2410C] shadow-lg transition-all hover:-translate-y-0.5 hover:bg-orange-50"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Request Live Demo on WhatsApp
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </a>
                  <div className="grid grid-cols-3 gap-2.5">
                    <Link
                      href="/download"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-black/15 px-3 py-3 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-black/25"
                    >
                      <Monitor className="h-3.5 w-3.5 shrink-0" />
                      Windows POS
                    </Link>
                    <Link
                      href="/android-app"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-black/15 px-3 py-3 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-black/25"
                    >
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      Android POS
                    </Link>
                    <Link
                      href="/owner-app"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-black/15 px-3 py-3 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-black/25"
                    >
                      <Smartphone className="h-3.5 w-3.5 shrink-0" />
                      Owner App
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
