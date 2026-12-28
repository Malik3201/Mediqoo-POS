"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { AppSidebar } from "@/components/app-sidebar";
import { UserMenu } from "@/components/user-menu";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

const PAGE_LABELS: Array<{ match: string; title: string; section: string }> = [
  { match: "/dashboard", title: "Dashboard", section: "Core Operations" },
  { match: "/pos-map", title: "POS Live Map", section: "Core Operations" },
  { match: "/clients", title: "Clients", section: "Core Operations" },
  { match: "/projects", title: "Projects", section: "Core Operations" },
  { match: "/licenses", title: "Licenses", section: "Core Operations" },
  { match: "/country-requests", title: "Country Requests", section: "Core Operations" },
  { match: "/quick-trial", title: "Quick 3-Day Trial", section: "Core Operations" },
  { match: "/pharmacy-websites", title: "Pharmacy Websites", section: "Core Operations" },
  { match: "/central-images", title: "Central Medicine Images", section: "Core Operations" },
  { match: "/billing", title: "Billing & Renewals", section: "Growth & Revenue" },
  { match: "/sales-agents", title: "Sales Agents & Leads", section: "Growth & Revenue" },
  { match: "/packages", title: "Packages", section: "Growth & Revenue" },
  { match: "/releases", title: "Releases", section: "Growth & Revenue" },
  { match: "/migration", title: "Data Migration", section: "Growth & Revenue" },
  { match: "/templates", title: "Business Templates", section: "Growth & Revenue" },
  { match: "/ai-management", title: "AI Management", section: "Growth & Revenue" },
  { match: "/infrastructure/fleet-diagnostics", title: "Fleet Diagnostics & Logs", section: "Server & Cloud" },
  { match: "/infrastructure/cloud-monitor", title: "Cloud Resource Monitor", section: "Server & Cloud" },
  { match: "/infrastructure/vercel-usage", title: "Vercel Usage", section: "Server & Cloud" },
  { match: "/storage", title: "Storage Management", section: "Server & Cloud" },
  { match: "/users", title: "Users", section: "System & Access" },
  { match: "/roles", title: "Roles", section: "System & Access" },
  { match: "/branding", title: "Branding", section: "System & Access" },
  { match: "/audit", title: "Audit Logs", section: "System & Access" },
  { match: "/activity", title: "Activity", section: "System & Access" },
  { match: "/notifications", title: "Notifications", section: "System & Access" },
  { match: "/feedbacks", title: "Feedbacks", section: "System & Access" },
  { match: "/settings", title: "Settings", section: "System & Access" },
];

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const activeMeta =
    PAGE_LABELS.find((p) => pathname === p.match || pathname.startsWith(`${p.match}/`)) || null;

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar />
        <SidebarInset className="flex min-w-0 flex-1 flex-col bg-background">
          {/* Branded Top Command Bar */}
          <header className="sticky top-0 z-20 flex h-14 items-center gap-2.5 border-b border-border/90 border-t-2 border-t-[#EA580C] bg-white/95 px-3 sm:px-5 backdrop-blur-md shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:bg-[#111419]/95">
            <SidebarTrigger className="h-8 w-8 rounded-lg border border-border/70 text-foreground hover:bg-orange-50 hover:text-[#EA580C] hover:border-orange-200 dark:hover:bg-orange-950/30" />

            {/* Mobile-only compact brand logo so phone screens always carry company identity */}
            <Link
              href="/dashboard"
              className="flex md:hidden items-center gap-1.5 shrink-0"
              aria-label="AivraSolPOS Admin Home"
            >
              <img
                src="/aivrasol-wordmark-orange.png"
                alt="AivraSol"
                className="h-[18px] w-auto object-contain"
              />
              <span className="h-3.5 w-[1.5px] rounded-full bg-stone-300" />
              <span className="font-display text-[15px] font-extrabold leading-none text-[#EA580C]">
                POS
              </span>
            </Link>

            {/* Desktop Breadcrumb / Active Module Orientation */}
            {activeMeta && (
              <div className="hidden md:flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                  {activeMeta.section}
                </span>
                <span className="text-border">/</span>
                <span className="truncate text-sm font-semibold text-foreground">
                  {activeMeta.title}
                </span>
              </div>
            )}

            <div className="flex-1" />

            {/* Right Quick Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-orange-200/90 bg-orange-50/80 px-2.5 py-1 text-[11px] font-semibold text-[#C2410C] dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                AivrasolPos Server
              </span>
              <Link
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                title="Open public AivraSolPOS website"
                className="hidden sm:inline-flex h-8 items-center gap-1 rounded-lg border border-border/80 bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-orange-200 hover:bg-orange-50 hover:text-[#EA580C]"
              >
                <span>Site</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              <UserMenu />
            </div>
          </header>

          <main className="admin-main-shell mx-auto w-full max-w-[1600px] min-w-0 flex-1 overflow-x-clip p-3.5 sm:p-5 lg:p-6">
            {children}
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
