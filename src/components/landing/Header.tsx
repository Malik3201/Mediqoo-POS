"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  Smartphone,
  Monitor,
  MessageCircle,
  ArrowUpRight,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";

const WHATSAPP_URL =
  "https://wa.me/923224262862?text=Assalam%20o%20Alaikum%2C%20I%20would%20like%20a%20demo%20and%20details%20for%20AivraSolPOS.";

export function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isHome = pathname === "/";
  const anchor = (hash: string) => (isHome ? hash : `/${hash}`);

  const navLinks = [
    { label: "Why AivraSolPOS", href: anchor("#why-pharmacy-software") },
    { label: "12 Features", href: anchor("#features") },
    { label: "Pricing", href: anchor("#pricing") },
    { label: "FAQ", href: anchor("#faq") },
  ];

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${
        scrolled
          ? "bg-white/95 backdrop-blur-md border-b border-stone-200/90 shadow-[0_4px_24px_-12px_rgba(15,23,42,0.12)]"
          : "bg-white/85 backdrop-blur-sm border-b border-stone-200/60"
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo href="/" variant="light" size="md" />

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-orange-50/80 hover:text-[#EA580C]"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/android-app"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              pathname === "/android-app"
                ? "bg-orange-50 text-[#EA580C]"
                : "text-slate-700 hover:bg-orange-50/80 hover:text-[#EA580C]"
            }`}
          >
            <Smartphone className="h-4 w-4 text-[#EA580C]" />
            Android App
            <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C]" />
          </Link>
          <Link
            href="/download"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              pathname === "/download"
                ? "bg-orange-50 text-[#EA580C] font-semibold"
                : "text-slate-600 hover:bg-orange-50/80 hover:text-[#EA580C]"
            }`}
          >
            <Monitor className="h-4 w-4" />
            Windows POS
          </Link>
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <Link
            href="/portal/login"
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
          >
            Owner Portal
          </Link>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#EA580C] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(234,88,12,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#C2410C] hover:shadow-[0_6px_18px_rgba(234,88,12,0.34)] active:translate-y-0"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp Demo
            <ArrowUpRight className="h-3.5 w-3.5 opacity-80" />
          </a>
        </div>

        {/* Mobile Menu Button */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/android-app"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-2 text-xs font-semibold text-white shadow-xs"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Get App
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-slate-800 transition-colors hover:bg-stone-50"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 pb-5 pt-3 shadow-lg lg:hidden">
          <nav className="flex flex-col gap-1">
            {navLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-orange-50 hover:text-[#EA580C]"
              >
                {item.label}
              </Link>
            ))}
            <div className="my-2 h-px bg-stone-100" />
            <Link
              href="/android-app"
              onClick={() => setMobileOpen(false)}
              className="flex items-center justify-between rounded-xl bg-orange-50 px-3.5 py-2.5 text-sm font-semibold text-[#EA580C]"
            >
              <span className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                Android POS App Download
              </span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/download"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-stone-50"
            >
              <Monitor className="h-4 w-4 text-slate-500" />
              Windows POS Installer
            </Link>
            <Link
              href="/portal/login"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:bg-stone-50"
            >
              Owner Portal Sign In
            </Link>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 py-3 text-sm font-semibold text-white shadow-sm"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp Support: +92 322 4262862
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
