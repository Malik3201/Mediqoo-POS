"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Building2,
  Boxes,
  FolderKanban,
  KeyRound,
  Package,
  Palette,
  ScrollText,
  Activity,
  Settings,
  Bell,
  ShieldCheck,
  Rocket,
  MessageSquare,
  CreditCard,
  Sparkles,
  Database,
  HardDrive,
  MapPin,
  Cloud,
  Globe,
  Images,
  Zap,
  Briefcase,
  Stethoscope,
  Search,
  X,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const primary = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "POS Live Map", url: "/pos-map", icon: MapPin },
  { title: "Clients", url: "/clients", icon: Building2 },
  { title: "Projects", url: "/projects", icon: FolderKanban },
  { title: "Licenses", url: "/licenses", icon: KeyRound },
  { title: "Country Requests", url: "/country-requests", icon: Globe },
  { title: "Quick 3-Day Trial", url: "/quick-trial", icon: Zap },
  { title: "Pharmacy Websites", url: "/pharmacy-websites", icon: Globe },
  { title: "Central Medicine Images", url: "/central-images", icon: Images },
];

const commercial = [
  { title: "Billing & Renewals", url: "/billing", icon: CreditCard },
  { title: "Sales Agents & Leads", url: "/sales-agents", icon: Briefcase },
  { title: "Packages", url: "/packages", icon: Package },
  { title: "Releases", url: "/releases", icon: Rocket },
  { title: "Data Migration", url: "/migration", icon: Database },
  { title: "Business Templates", url: "/templates", icon: Boxes },
  { title: "AI Management", url: "/ai-management", icon: Sparkles },
];

const infrastructure = [
  { title: "Fleet Diagnostics & Logs", url: "/infrastructure/fleet-diagnostics", icon: Stethoscope },
  { title: "Cloud Resource Monitor", url: "/infrastructure/cloud-monitor", icon: Cloud },
  { title: "Vercel Usage", url: "/infrastructure/vercel-usage", icon: Activity },
  { title: "Storage Management", url: "/storage", icon: HardDrive },
];

const admin = [
  { title: "Users", url: "/users", icon: Users },
  { title: "Roles", url: "/roles", icon: ShieldCheck },
  { title: "Branding", url: "/branding", icon: Palette },
  { title: "Audit Logs", url: "/audit", icon: ScrollText },
  { title: "Activity", url: "/activity", icon: Activity },
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "Feedbacks", url: "/feedbacks", icon: MessageSquare },
  { title: "Settings", url: "/settings", icon: Settings },
];

const SECTIONS = [
  { label: "Core Operations", items: primary },
  { label: "Growth & Revenue", items: commercial },
  { label: "Server & Cloud", items: infrastructure },
  { label: "System & Access", items: admin },
];

export function AppSidebar() {
  const currentPath = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  const [navQuery, setNavQuery] = useState("");

  const isActive = (path: string) =>
    currentPath === path || currentPath.startsWith(`${path}/`);

  const handleNavClick = () => {
    if (isMobile) setOpenMobile(false);
  };

  const filteredSections = useMemo(() => {
    const q = navQuery.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.map((sec) => ({
      ...sec,
      items: sec.items.filter((it) => it.title.toLowerCase().includes(q)),
    })).filter((sec) => sec.items.length > 0);
  }, [navQuery]);

  return (
    <Sidebar collapsible="icon" className="border-r border-white/10">
      {/* Real AivraSol Orange / Black / White Company Brand Header */}
      <SidebarHeader className="border-b border-white/[0.08] bg-[#090B0E] px-3 py-3.5 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        <Link
          href="/dashboard"
          onClick={handleNavClick}
          className="group flex flex-col gap-2 focus:outline-none"
        >
          {/* Expanded lockup */}
          <div className="flex flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center justify-center rounded-xl bg-white px-3 py-2 shadow-[0_2px_12px_rgba(234,88,12,0.18)] ring-1 ring-white/15 transition-transform duration-150 group-hover:scale-[1.01]">
              <img
                src="/aivrasol-wordmark-orange.png"
                alt="AivraSol"
                className="h-[21px] w-auto object-contain"
              />
              <span
                aria-hidden="true"
                className="mx-2 h-4 w-[1.5px] rounded-full bg-stone-300"
              />
              <span className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em] text-[#EA580C]">
                POS
              </span>
            </div>
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                AivrasolPos Server
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-400">
                <span className="h-1.5 w-1.5 rounded-full bg-[#EA580C]" />
                Portal
              </span>
            </div>
          </div>

          {/* Collapsed icon-mode monogram */}
          <div className="hidden group-data-[collapsible=icon]:flex items-center justify-center">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#EA580C] font-display text-base font-extrabold text-white shadow-[0_2px_10px_rgba(234,88,12,0.45)]">
              A
            </div>
          </div>
        </Link>

        {/* Quick Search Filter (hidden when collapsed to icon) */}
        <div className="relative mt-1.5 group-data-[collapsible=icon]:hidden">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={navQuery}
            onChange={(e) => setNavQuery(e.target.value)}
            placeholder="Find module…"
            aria-label="Filter navigation modules"
            className="h-8 w-full rounded-lg border border-white/[0.08] bg-white/[0.05] pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 outline-none transition-colors focus:border-[#EA580C]/70 focus:bg-white/[0.08]"
          />
          {navQuery && (
            <button
              type="button"
              onClick={() => setNavQuery("")}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="admin-scroll bg-[#0C0E12] px-1.5 py-2">
        {filteredSections.map((section) => (
          <SidebarGroup key={section.label} className="px-1.5 py-1.5">
            <SidebarGroupLabel className="mb-1 h-6 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
              {section.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {section.items.map((item) => {
                  const active = isActive(item.url);
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.title}
                        className={
                          active
                            ? "relative h-9 rounded-lg bg-[#EA580C]/18 font-semibold text-white hover:bg-[#EA580C]/25 hover:text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-[#EA580C] [&>svg]:text-[#FB923C]"
                            : "h-9 rounded-lg text-zinc-300/90 hover:bg-white/[0.07] hover:text-white [&>svg]:text-zinc-400"
                        }
                      >
                        <Link href={item.url} onClick={handleNavClick}>
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {filteredSections.length === 0 && (
          <div className="px-4 py-8 text-center text-xs text-zinc-500">
            No module matches &ldquo;{navQuery}&rdquo;
          </div>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/[0.08] bg-[#090B0E] px-3 py-2.5 group-data-[collapsible=icon]:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-65" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="truncate text-[11px] font-semibold text-zinc-300">
              Server Online
            </span>
          </div>
          <span className="shrink-0 rounded-full border border-[#EA580C]/35 bg-[#EA580C]/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-orange-300">
            AivraSol
          </span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
