import Link from "next/link";
import { MessageCircle, Globe, Smartphone, Monitor, ShieldCheck, ArrowUpRight } from "lucide-react";
import { BrandLogo } from "./BrandLogo";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20would%20like%20details%20and%20a%20demo%20of%20AivraSolPOS.";

export function Footer() {
  return (
    <footer className="border-t border-stone-800 bg-[#141210] text-stone-300">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="space-y-5 lg:col-span-5">
            <BrandLogo href="/" variant="dark" size="md" />
            <p className="max-w-md text-sm leading-relaxed text-stone-400">
              <strong className="font-semibold text-white">AivraSolPOS: Smart Pharmacy Management, Made Simple.</strong>{" "}
              Built specifically for pharmacies and medical stores across Pakistan — combining billing,
              a 42,000+ medicine catalog, smart purchasing, Khata &amp; supplier ledgers, Owner App,
              Mobile App, AI Assistant, and WhatsApp alerts.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#C2410C]"
              >
                <MessageCircle className="h-4 w-4" />
                +92 322 4262862
              </a>
              <a
                href="https://aivrasol.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900/80 px-4 py-2.5 text-sm font-medium text-stone-200 transition-colors hover:border-orange-500/60 hover:text-white"
              >
                <Globe className="h-4 w-4 text-orange-400" />
                aivrasol.com
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </a>
            </div>
          </div>

          {/* Downloads & Apps */}
          <div className="space-y-4 lg:col-span-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-widest text-orange-400">
              Downloads &amp; Apps
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/android-app"
                  className="inline-flex items-center gap-2 text-stone-300 transition-colors hover:text-white"
                >
                  <Smartphone className="h-4 w-4 text-orange-400" />
                  AivraSol POS Android App (APK)
                </Link>
              </li>
              <li>
                <Link
                  href="/download"
                  className="inline-flex items-center gap-2 text-stone-300 transition-colors hover:text-white"
                >
                  <Monitor className="h-4 w-4 text-stone-400" />
                  Windows Desktop POS
                </Link>
              </li>
              <li>
                <Link
                  href="/owner-app"
                  className="inline-flex items-center gap-2 text-stone-300 transition-colors hover:text-white"
                >
                  <Smartphone className="h-4 w-4 text-stone-400" />
                  AivraSol Owner App (APK)
                </Link>
              </li>
              <li>
                <Link
                  href="/portal/login"
                  className="inline-flex items-center gap-2 text-stone-300 transition-colors hover:text-white"
                >
                  <ShieldCheck className="h-4 w-4 text-stone-400" />
                  Owner Portal Login
                </Link>
              </li>
              <li>
                <Link
                  href="/auth"
                  className="text-stone-400 transition-colors hover:text-white"
                >
                  Administrator Console
                </Link>
              </li>
            </ul>
          </div>

          {/* Product Navigation */}
          <div className="space-y-4 lg:col-span-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-widest text-orange-400">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-stone-400">
              <li>
                <Link href="/#why-pharmacy-software" className="transition-colors hover:text-white">
                  Why AivraSolPOS
                </Link>
              </li>
              <li>
                <Link href="/#features" className="transition-colors hover:text-white">
                  All POS &amp; Mobile Modules
                </Link>
              </li>
              <li>
                <Link href="/#pricing" className="transition-colors hover:text-white">
                  Pakistan Pricing
                </Link>
              </li>
              <li>
                <Link href="/#choose-right-pos" className="transition-colors hover:text-white">
                  Buying Guide
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="transition-colors hover:text-white">
                  FAQs
                </Link>
              </li>
            </ul>
          </div>

          {/* Transparent Pricing Box */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl border border-stone-800 bg-stone-900/70 p-4 space-y-3">
              <p className="font-display text-xs font-bold uppercase tracking-widest text-orange-400">
                Published Pricing
              </p>
              <div>
                <p className="text-xs text-stone-400">Monthly Subscription</p>
                <p className="font-display text-xl font-extrabold text-white tabular-nums">
                  Rs 1,990
                </p>
              </div>
              <div className="h-px bg-stone-800" />
              <div>
                <p className="text-xs text-stone-400">One-Time Installation</p>
                <p className="font-display text-lg font-bold text-stone-200 tabular-nums">
                  Rs 5,000
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-stone-800/90 pt-8 text-xs text-stone-500 sm:flex-row">
          <p>© {new Date().getFullYear()} AivraSol. All rights reserved. Pharmacy Management Software in Pakistan.</p>
          <p className="text-stone-400">
            WhatsApp Support:{" "}
            <a href={WHATSAPP_URL} className="font-semibold text-orange-400 hover:underline">
              +92 322 4262862
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
