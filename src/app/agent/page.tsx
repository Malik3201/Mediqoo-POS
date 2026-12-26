"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signOut as nextAuthSignOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  Zap,
  ClipboardList,
  Wallet,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  Download,
  MessageSquare,
  Upload,
  Clock,
  CheckCircle2,
  XCircle,
  Ban,
  CalendarPlus,
  Search,
  Building2,
  User,
  Phone,
  MapPin,
  BadgePercent,
  IdCard,
  TrendingUp,
  Play,
  Sparkles,
  Trophy,
  FileText,
  Settings,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { LeadCongratsModal, type LeadCongratsData } from "@/components/agents/LeadCongratsModal";
import { AgentPayoutVoucherModal } from "@/components/agents/AgentPayoutVoucherModal";
import { AgentProfileSettingsTab } from "@/components/agents/AgentProfileSettingsTab";

type AgentTab = "trial" | "leads" | "commission" | "profile";
type LeadFilter = "all" | "coming_lead" | "completed" | "expired";

interface AgentInfo {
  id: string;
  agent_code: string;
  name: string;
  email: string;
  notification_email?: string;
  effective_notification_email?: string;
  phone: string | null;
  city: string | null;
  cnic?: string;
  designation?: string;
  avatar_url?: string | null;
  anime_avatar_id?: string | null;
  resolved_avatar?: string;
  tier?: { id: string; label: string; color: string; nextAt: number | null };
  monthly_target_deals?: number;
  monthly_target_revenue?: number;
  this_month_deals?: number;
  this_month_revenue?: number;
  status: string;
  default_commission_pct: number;
  payout_account: string | null;
  joined_at: string;
}

interface LeaderboardEntry {
  rank: number;
  agent_code: string;
  name: string;
  deals: number;
  revenue: number;
  resolved_avatar: string;
  is_self: boolean;
}

interface AgentSummary {
  total_leads: number;
  coming_leads: number;
  completed_leads: number;
  rejected_leads: number;
  conversion_rate: number;
  total_deal_volume: number;
  total_commission_earned: number;
  total_commission_paid: number;
  pending_commission: number;
}

interface AgentLeadRow {
  id: string;
  lead_code: string;
  license_id: string;
  license_key: string;
  client_name: string;
  pharmacy_name: string;
  phone: string | null;
  city: string | null;
  status: "coming_lead" | "completed" | "rejected";
  trial_state: "active" | "expired" | "converted" | "suspended";
  is_trial: boolean;
  trial_days: number;
  expires_at: string | null;
  seats: number;
  seats_used: number;
  logo_url: string | null;
  deal_amount: number;
  commission_pct: number;
  commission_amount: number;
  verified_days: number | null;
  completed_at: string | null;
  rejected_reason: string | null;
  admin_notes: string;
  agent_notes: string;
  congrats_code?: string | null;
  congrats_email_status?: string;
  follow_up_date?: string | null;
  created_at: string;
}

interface AgentPayoutRow {
  id: string;
  payout_code: string;
  voucher_number?: string | null;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  paid_at: string;
  recorded_by_name: string;
}

interface CreatedTrialResult {
  license_id: string;
  license_key: string;
  lead_code: string | null;
  trial_days: number;
  expires_at: string;
  client_name: string;
  pharmacy_name: string;
  filename: string;
  content_base64: string;
}

function formatPkr(amount: number): string {
  const n = Number(amount || 0);
  return `Rs ${n.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

function formatRemaining(expiresAt: string | null): string {
  if (!expiresAt) return "Lifetime";
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
}

function downloadBase64File(filename: string, base64: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function SalesAgentPanelPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AgentTab>("trial");
  const [loading, setLoading] = useState(true);
  const [agent, setAgent] = useState<AgentInfo | null>(null);
  const [summary, setSummary] = useState<AgentSummary | null>(null);
  const [leads, setLeads] = useState<AgentLeadRow[]>([]);
  const [payouts, setPayouts] = useState<AgentPayoutRow[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auto-celebration popup queue & voucher viewer
  const [congratsQueue, setCongratsQueue] = useState<LeadCongratsData[]>([]);
  const [congratsIdx, setCongratsIdx] = useState(0);
  const [congratsOpen, setCongratsOpen] = useState(false);
  const [congratsFromAutoQueue, setCongratsFromAutoQueue] = useState(false);
  const [voucherPayoutId, setVoucherPayoutId] = useState<string | null>(null);

  // New 3-Day Trial Form
  const [clientName, setClientName] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [notes, setNotes] = useState("");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoBase64, setLogoBase64] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedTrialResult | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Leads tab filters & actions
  const [leadFilter, setLeadFilter] = useState<LeadFilter>("all");
  const [leadSearch, setLeadSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/agent/dashboard", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load agent panel");
      }
      setAgent(data.agent);
      setSummary(data.summary);
      setLeads(data.leads || []);
      setPayouts(data.payouts || []);
      setLeaderboard(data.leaderboard || []);
      const pending: LeadCongratsData[] = Array.isArray(data.pending_congrats)
        ? data.pending_congrats
        : [];
      if (pending.length > 0 && !congratsOpen) {
        setCongratsQueue(pending);
        setCongratsIdx(0);
        setCongratsFromAutoQueue(true);
        setCongratsOpen(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not load your panel");
    } finally {
      setLoading(false);
    }
  }, [congratsOpen]);

  const ackCongratsLead = async (leadId: string) => {
    try {
      await fetch(`/api/agent/leads/${encodeURIComponent(leadId)}/ack-congrats`, {
        method: "POST",
      });
    } catch {
      // non-fatal
    }
  };

  const handleCloseCongrats = async () => {
    const current = congratsQueue[congratsIdx];
    setCongratsOpen(false);
    if (congratsFromAutoQueue && current?.lead_id) {
      // Acknowledge current & remaining auto-queued celebrations cleanly
      await Promise.all(
        congratsQueue.slice(congratsIdx).map((c) => ackCongratsLead(c.lead_id))
      );
      setCongratsQueue([]);
      setCongratsIdx(0);
      setCongratsFromAutoQueue(false);
    }
  };

  const handleNextCongrats = async () => {
    const current = congratsQueue[congratsIdx];
    if (congratsFromAutoQueue && current?.lead_id) {
      await ackCongratsLead(current.lead_id);
    }
    if (congratsIdx + 1 < congratsQueue.length) {
      setCongratsIdx((i) => i + 1);
    } else {
      setCongratsOpen(false);
      setCongratsQueue([]);
      setCongratsIdx(0);
      setCongratsFromAutoQueue(false);
    }
  };

  const handleViewLeadCongrats = async (leadId: string) => {
    try {
      const res = await fetch(`/api/admin/sales-leads/${encodeURIComponent(leadId)}/congrats`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not load congrats card");
      setCongratsQueue([data.congrats]);
      setCongratsIdx(0);
      setCongratsFromAutoQueue(false);
      setCongratsOpen(true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load celebration card");
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleSignOut = async () => {
    await nextAuthSignOut({ redirect: false });
    router.push("/auth");
  };

  const copyText = (text: string, tag: string, toastMsg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(tag);
    toast.success(toastMsg);
    setTimeout(() => setCopiedId((prev) => (prev === tag ? null : prev)), 1800);
  };

  const handleLogoFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a PNG, JPG, or WebP logo.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo must be under 2 MB.");
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    setLogoPreview(dataUrl);
    setLogoBase64(dataUrl);
  };

  const handleCreateTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !pharmacyName.trim()) {
      toast.error("Client Name and Pharmacy Name are required.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/admin/quick-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: clientName.trim(),
          pharmacy_name: pharmacyName.trim(),
          phone: phone.trim() || undefined,
          city: city.trim() || undefined,
          notes: notes.trim() || undefined,
          trial_days: 3,
          logo_base64: logoBase64 || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not create 3-day trial");
      }
      setCreated(data);
      toast.success(`3-Day Trial created for ${pharmacyName.trim()}!`);
      setClientName("");
      setPharmacyName("");
      setPhone("");
      setCity("");
      setNotes("");
      setLogoPreview(null);
      setLogoBase64("");
      if (fileRef.current) fileRef.current.value = "";
      await loadDashboard();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create trial");
    } finally {
      setCreating(false);
    }
  };

  const handleTrialAction = async (
    row: AgentLeadRow,
    action: "extend" | "suspend" | "reactivate"
  ) => {
    const confirmMsg =
      action === "extend"
        ? `Extend 3-day trial for "${row.pharmacy_name}" by +3 days?`
        : action === "suspend"
        ? `Pause / suspend trial for "${row.pharmacy_name}"?`
        : `Resume trial for "${row.pharmacy_name}"?`;
    if (!window.confirm(confirmMsg)) return;

    setBusyId(row.id);
    try {
      const res = await fetch("/api/admin/quick-trial", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          license_id: row.license_id,
          action,
          ...(action === "extend" ? { extend_days: 3 } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Update failed");
      toast.success(
        action === "extend"
          ? "Trial extended (+3 days)!"
          : action === "suspend"
          ? "Trial paused."
          : "Trial resumed!"
      );
      await loadDashboard();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadAivra = async (row: AgentLeadRow) => {
    setBusyId(row.id);
    try {
      const res = await fetch(
        `/api/admin/quick-trial?download_license_id=${encodeURIComponent(row.license_id)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Download failed");
      downloadBase64File(data.filename, data.content_base64);
      toast.success(`Downloaded ${data.filename}`);
    } catch (err: any) {
      toast.error(err?.message || "Could not download .aivra file");
    } finally {
      setBusyId(null);
    }
  };

  const copyWhatsAppShare = (info: {
    pharmacy_name: string;
    license_key: string;
    expires_at: string | null;
  }) => {
    const expText = info.expires_at ? new Date(info.expires_at).toLocaleString() : "3 Days";
    const msg =
      `Assalam-o-Alaikum! Your 3-Day AivraSol Pharmacy POS Trial is ready for *${info.pharmacy_name}*.\n\n` +
      `License Key:\n${info.license_key}\n\n` +
      `How to activate:\n` +
      `1. Open AivraSol POS\n` +
      `2. Paste the License Key above and click "Unlock"\n\n` +
      `Valid until: ${expText}`;
    copyText(msg, `wa-${info.license_key}`, "WhatsApp share message copied!");
  };

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadFilter === "coming_lead" && l.status !== "coming_lead") return false;
      if (leadFilter === "completed" && l.status !== "completed") return false;
      if (leadFilter === "expired" && l.trial_state !== "expired") return false;
      if (!q) return true;
      return (
        l.pharmacy_name.toLowerCase().includes(q) ||
        l.client_name.toLowerCase().includes(q) ||
        l.lead_code.toLowerCase().includes(q) ||
        l.license_key.toLowerCase().includes(q) ||
        (l.phone || "").toLowerCase().includes(q) ||
        (l.city || "").toLowerCase().includes(q)
      );
    });
  }, [leads, leadFilter, leadSearch]);

  const completedDeals = useMemo(() => leads.filter((l) => l.status === "completed"), [leads]);

  return (
    <div className="mx-auto min-h-screen max-w-lg bg-slate-50 dark:bg-zinc-950 pb-24 sm:border-x sm:border-border/60 sm:shadow-sm">
      {/* Top Mobile App Header */}
      <header className="sticky top-0 z-30 border-t-[3px] border-t-[#EA580C] bg-gradient-to-br from-[#0C0E12] via-[#15181F] to-[#23150E] text-white px-4 pt-3.5 pb-4 shadow-md">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 shadow-xs">
            <img
              src="/aivrasol-wordmark-orange.png"
              alt="AivraSol"
              className="h-[14px] w-auto object-contain"
            />
            <span className="mx-1.5 h-3 w-[1.5px] rounded-full bg-stone-300" />
            <span className="font-display text-[12px] font-extrabold leading-none text-[#EA580C]">
              POS
            </span>
          </div>
          <span className="rounded-full border border-orange-500/35 bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
            Agent Portal
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className="shrink-0 rounded-full focus:outline-none"
              title="Open Profile & DP Settings"
            >
              <AgentAvatar
                agent={agent || { name: "Sales Agent", agent_code: "AGT" }}
                size={42}
                ringColor="rgba(255,255,255,0.75)"
              />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm truncate">{agent?.name || "Sales Agent"}</span>
                {agent?.agent_code && (
                  <button
                    type="button"
                    onClick={() => copyText(agent.agent_code, "agent-id", `Copied ${agent.agent_code}`)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 px-2 py-0.5 text-[10px] font-mono font-bold tracking-wide shrink-0"
                    title="Tap to copy Agent ID"
                  >
                    {agent.agent_code}
                    {copiedId === "agent-id" ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-white/80 truncate">
                AivraSol Sales Agent · 3-Day Trial Panel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={loading}
              className="h-9 w-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center transition"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="h-9 w-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center transition"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact Live KPI Strip inside Header */}
        <div className="grid grid-cols-4 gap-1.5 mt-3.5">
          <button
            type="button"
            onClick={() => {
              setLeadFilter("coming_lead");
              setTab("leads");
            }}
            className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-2 py-2 text-left transition"
          >
            <div className="text-[10px] text-white/75 font-medium truncate">Coming</div>
            <div className="text-base font-extrabold tabular-nums leading-tight mt-0.5">
              {summary?.coming_leads ?? 0}
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setLeadFilter("completed");
              setTab("leads");
            }}
            className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-2 py-2 text-left transition"
          >
            <div className="text-[10px] text-white/75 font-medium truncate">Completed</div>
            <div className="text-base font-extrabold tabular-nums leading-tight mt-0.5">
              {summary?.completed_leads ?? 0}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setTab("commission")}
            className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-2 py-2 text-left transition"
          >
            <div className="text-[10px] text-white/75 font-medium truncate">Earned</div>
            <div className="text-xs font-extrabold tabular-nums leading-tight mt-1 truncate">
              {formatPkr(summary?.total_commission_earned ?? 0)}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setTab("commission")}
            className="rounded-xl bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-200/35 px-2 py-2 text-left transition"
          >
            <div className="text-[10px] text-emerald-100 font-semibold truncate">Balance</div>
            <div className="text-xs font-extrabold tabular-nums leading-tight mt-1 truncate">
              {formatPkr(summary?.pending_commission ?? 0)}
            </div>
          </button>
        </div>
      </header>

      <main className="px-4 py-4 space-y-4">
        {errorMsg && (
          <div className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900 p-3.5 text-sm text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* ============================================================= */}
        {/* TAB 1: ISSUE 3-DAY TRIAL (MOBILE-FIRST FORM + INSTANT SHARE)  */}
        {/* ============================================================= */}
        {tab === "trial" && (
          <div className="space-y-4">
            {/* Instant Created Trial Result Card */}
            {created && (
              <div className="rounded-2xl border-2 border-emerald-500/70 bg-emerald-50/90 dark:bg-emerald-950/30 p-4 space-y-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1 rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                      <CheckCircle2 className="h-3 w-3" /> 3-Day Trial Ready
                    </div>
                    <h3 className="text-base font-bold mt-1.5">{created.pharmacy_name}</h3>
                    <p className="text-xs text-muted-foreground">
                      Client: {created.client_name}
                      {created.lead_code ? ` · Lead ${created.lead_code}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreated(null)}
                    className="text-xs text-muted-foreground hover:text-foreground px-2 py-1"
                  >
                    Hide
                  </button>
                </div>

                <div className="rounded-xl bg-white dark:bg-zinc-900 border px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">
                      License Key
                    </div>
                    <div className="font-mono text-xs sm:text-sm font-bold text-foreground truncate">
                      {created.license_key}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 h-9"
                    onClick={() => copyText(created.license_key, "new-key", "License key copied!")}
                  >
                    {copiedId === "new-key" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    onClick={() => copyWhatsAppShare(created)}
                  >
                    <MessageSquare className="h-4 w-4 mr-1.5" /> WhatsApp Msg
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 rounded-xl bg-white dark:bg-zinc-900 font-semibold"
                    onClick={() => downloadBase64File(created.filename, created.content_base64)}
                  >
                    <Download className="h-4 w-4 mr-1.5" /> .aivra File
                  </Button>
                </div>

                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  Valid 3 days (until {new Date(created.expires_at).toLocaleString()}). Logged as a Coming Lead for Super Admin review.
                </p>
              </div>
            )}

            {/* Main 3-Day Trial Generator Form */}
            <div className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 shadow-xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold flex items-center gap-1.5">
                    <Zap className="h-4 w-4 text-[#D85A30]" /> New 3-Day Trial License
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Creates a 3-day trial key & registers as your Coming Lead automatically.
                  </p>
                </div>
                <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300 border-orange-200 shrink-0">
                  3 Days
                </Badge>
              </div>

              <form onSubmit={handleCreateTrial} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-muted-foreground" /> Client / Owner Name *
                  </Label>
                  <Input
                    className="h-11 rounded-xl text-base"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g. Muhammad Usman"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" /> Pharmacy Name *
                  </Label>
                  <Input
                    className="h-11 rounded-xl text-base"
                    value={pharmacyName}
                    onChange={(e) => setPharmacyName(e.target.value)}
                    placeholder="e.g. Al-Shifa Pharmacy"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-muted-foreground" /> Phone
                    </Label>
                    <Input
                      className="h-11 rounded-xl"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0300-1234567"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> City
                    </Label>
                    <Input
                      className="h-11 rounded-xl"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Lahore"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Short Note (Optional)</Label>
                  <Input
                    className="h-10 rounded-xl text-sm"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Wants 2 PC setup, follow-up Friday"
                  />
                </div>

                {/* Compact Optional Logo Upload */}
                <div className="flex items-center gap-3 rounded-xl border border-dashed p-2.5 bg-slate-50/70 dark:bg-zinc-950/50">
                  <div className="h-12 w-12 rounded-xl border bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {logoPreview ? (
                      <img src={logoPreview} alt="Logo" className="h-full w-full object-contain p-1" />
                    ) : (
                      <Upload className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold">Pharmacy Logo (Optional)</div>
                    <div className="text-[11px] text-muted-foreground">Auto-syncs to POS receipts</div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleLogoFile(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 rounded-lg text-xs shrink-0"
                    onClick={() => fileRef.current?.click()}
                  >
                    {logoPreview ? "Change" : "Upload"}
                  </Button>
                </div>

                <Button
                  type="submit"
                  disabled={creating}
                  className="w-full h-12 rounded-xl bg-[#D85A30] hover:bg-[#C04B23] text-white font-bold text-sm shadow-sm"
                >
                  <Sparkles className="h-4 w-4 mr-2" />
                  {creating ? "Generating 3-Day Trial…" : "Generate 3-Day Trial & Save Lead"}
                </Button>
              </form>
            </div>

            {/* Quick Recent Preview */}
            {leads.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Recent Leads ({leads.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab("leads")}
                    className="text-xs font-semibold text-[#D85A30]"
                  >
                    View all →
                  </button>
                </div>
                {leads.slice(0, 3).map((row) => (
                  <div
                    key={row.id}
                    onClick={() => setTab("leads")}
                    className="rounded-xl border bg-white dark:bg-zinc-900 p-3 flex items-center justify-between gap-2 cursor-pointer active:scale-[0.99] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-muted-foreground">
                          {row.lead_code}
                        </span>
                        <span className="text-sm font-bold truncate">{row.pharmacy_name}</span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {row.client_name} · {formatRemaining(row.expires_at)}
                      </div>
                    </div>
                    {row.status === "completed" ? (
                      <div className="text-right shrink-0">
                        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                          Verified
                        </Badge>
                        <div className="text-xs font-bold text-emerald-700 mt-0.5">
                          +{formatPkr(row.commission_amount)}
                        </div>
                      </div>
                    ) : row.status === "rejected" ? (
                      <Badge variant="destructive" className="text-[10px] shrink-0">
                        Rejected
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] shrink-0">
                        Coming Lead
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================= */}
        {/* TAB 2: MY TRIALS & LEADS (MANAGE OWN 3-DAY TRIALS)            */}
        {/* ============================================================= */}
        {tab === "leads" && (
          <div className="space-y-3.5">
            {/* Search & Filter Pills */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  className="h-11 rounded-xl pl-10 bg-white dark:bg-zinc-900"
                  placeholder="Search pharmacy, client, phone or key…"
                  value={leadSearch}
                  onChange={(e) => setLeadSearch(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { key: "all", label: `All (${leads.length})` },
                    { key: "coming_lead", label: `Coming (${summary?.coming_leads ?? 0})` },
                    { key: "completed", label: `Completed (${summary?.completed_leads ?? 0})` },
                    {
                      key: "expired",
                      label: `Expired (${leads.filter((l) => l.trial_state === "expired").length})`,
                    },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setLeadFilter(pill.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                      leadFilter === pill.key
                        ? "bg-[#D85A30] text-white shadow-xs"
                        : "bg-white dark:bg-zinc-900 border text-muted-foreground"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="rounded-2xl border bg-white dark:bg-zinc-900 p-8 text-center text-sm text-muted-foreground">
                Loading your leads…
              </div>
            ) : filteredLeads.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-white dark:bg-zinc-900 p-8 text-center space-y-2">
                <ClipboardList className="h-8 w-8 mx-auto text-muted-foreground/60" />
                <p className="text-sm font-semibold">No trial leads found</p>
                <p className="text-xs text-muted-foreground">
                  Issue a new 3-day trial to register your first Coming Lead.
                </p>
                <Button
                  size="sm"
                  className="mt-2 bg-[#D85A30] hover:bg-[#C04B23] text-white rounded-xl"
                  onClick={() => setTab("trial")}
                >
                  <Zap className="h-3.5 w-3.5 mr-1.5" /> Create 3-Day Trial
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLeads.map((row) => {
                  const isBusy = busyId === row.id;
                  const canManageTrial = row.status !== "completed" && row.is_trial;
                  return (
                    <div
                      key={row.id}
                      className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-2xs"
                    >
                      {/* Top Row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-slate-300">
                              {row.lead_code}
                            </span>
                            <h3 className="text-sm font-bold truncate">{row.pharmacy_name}</h3>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {row.client_name}
                            {row.phone ? ` · ${row.phone}` : ""}
                            {row.city ? ` · ${row.city}` : ""}
                          </p>
                        </div>

                        {row.status === "completed" ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 shrink-0 text-[10.5px]">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Completed
                          </Badge>
                        ) : row.status === "rejected" ? (
                          <Badge variant="destructive" className="shrink-0 text-[10.5px]">
                            <XCircle className="h-3 w-3 mr-1" /> Rejected
                          </Badge>
                        ) : row.trial_state === "expired" ? (
                          <Badge className="bg-rose-100 text-rose-800 border-rose-200 shrink-0 text-[10.5px]">
                            <Clock className="h-3 w-3 mr-1" /> Expired
                          </Badge>
                        ) : row.trial_state === "suspended" ? (
                          <Badge variant="secondary" className="shrink-0 text-[10.5px]">
                            <Ban className="h-3 w-3 mr-1" /> Paused
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-200 shrink-0 text-[10.5px]">
                            <Clock className="h-3 w-3 mr-1" /> Coming Lead
                          </Badge>
                        )}
                      </div>

                      {/* Completed Deal & Commission Strip */}
                      {row.status === "completed" && (
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 p-3 grid grid-cols-3 gap-2 text-center">
                          <div>
                            <div className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 font-medium">
                              Deal Amount
                            </div>
                            <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-100 tabular-nums mt-0.5">
                              {formatPkr(row.deal_amount)}
                            </div>
                          </div>
                          <div className="border-x border-emerald-200 dark:border-emerald-800">
                            <div className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 font-medium">
                              Commission %
                            </div>
                            <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-100 tabular-nums mt-0.5">
                              {row.commission_pct}%
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 font-medium">
                              Your Earned
                            </div>
                            <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                              {formatPkr(row.commission_amount)}
                            </div>
                          </div>
                        </div>
                      )}

                      {row.status === "rejected" && row.rejected_reason && (
                        <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                          Reason: {row.rejected_reason}
                        </div>
                      )}

                      {/* License Key & Status Row */}
                      <div className="rounded-xl bg-slate-50 dark:bg-zinc-950 border px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-bold truncate">
                            {row.license_key}
                          </div>
                          <div className="text-[10.5px] text-muted-foreground mt-0.5">
                            {formatRemaining(row.expires_at)} ·{" "}
                            {row.seats_used > 0 ? `Installed (${row.seats_used} PC)` : "Not installed yet"}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 shrink-0"
                          onClick={() => copyText(row.license_key, `k-${row.id}`, "License key copied!")}
                        >
                          {copiedId === `k-${row.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>

                      {/* Thumb-Friendly Actions */}
                      <div className="flex flex-wrap gap-2">
                        {row.status === "completed" && (
                          <Button
                            type="button"
                            size="sm"
                            className="flex-1 h-9 rounded-xl text-xs font-bold bg-gradient-to-r from-[#D85A30] to-emerald-600 text-white"
                            onClick={() => void handleViewLeadCongrats(row.id)}
                          >
                            <Trophy className="h-3.5 w-3.5 mr-1" /> Congrats Card
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="flex-1 h-9 rounded-xl text-xs font-semibold"
                          disabled={isBusy}
                          onClick={() => copyWhatsAppShare(row)}
                        >
                          <MessageSquare className="h-3.5 w-3.5 mr-1 text-emerald-600" /> WhatsApp
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="flex-1 h-9 rounded-xl text-xs font-semibold"
                          disabled={isBusy}
                          onClick={() => void handleDownloadAivra(row)}
                        >
                          <Download className="h-3.5 w-3.5 mr-1" /> .aivra
                        </Button>
                        {canManageTrial && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-9 rounded-xl text-xs font-semibold text-orange-700 border-orange-200 hover:bg-orange-50"
                              disabled={isBusy}
                              onClick={() => void handleTrialAction(row, "extend")}
                            >
                              <CalendarPlus className="h-3.5 w-3.5 mr-1" /> +3d
                            </Button>
                            {row.trial_state === "suspended" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-9 rounded-xl text-xs font-semibold text-emerald-700"
                                disabled={isBusy}
                                onClick={() => void handleTrialAction(row, "reactivate")}
                              >
                                <Play className="h-3.5 w-3.5 mr-1" /> Resume
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-9 rounded-xl text-xs font-semibold text-rose-700"
                                disabled={isBusy}
                                onClick={() => void handleTrialAction(row, "suspend")}
                              >
                                <Ban className="h-3.5 w-3.5 mr-1" /> Pause
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================= */}
        {/* TAB 3: COMMISSION HISAB & AGENT PROFILE                       */}
        {/* ============================================================= */}
        {tab === "commission" && (
          <div className="space-y-4">
            {/* Agent ID & Profile Card */}
            <div className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AgentAvatar
                    agent={agent || { name: "Agent", agent_code: "AGT" }}
                    size={46}
                    ringColor={agent?.tier?.color || "#D85A30"}
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate flex items-center gap-1.5">
                      {agent?.name || "—"}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {agent?.tier?.label || "Sales Executive"} · {agent?.email || "—"}
                    </div>
                  </div>
                </div>
                {agent?.agent_code && (
                  <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] border border-orange-200 dark:border-orange-800 shrink-0">
                    {agent.agent_code}
                  </span>
                )}
              </div>

              {(agent?.monthly_target_deals ?? 0) > 0 && (
                <div className="rounded-xl bg-slate-50 dark:bg-zinc-950 border p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="flex items-center gap-1 text-[#D85A30]">
                      <Target className="h-3.5 w-3.5" /> Monthly Deals Target
                    </span>
                    <span className="tabular-nums">
                      {agent?.this_month_deals ?? 0} / {agent?.monthly_target_deals}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D85A30] to-emerald-500 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            ((agent?.this_month_deals ?? 0) / Math.max(1, agent?.monthly_target_deals || 1)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t text-xs">
                <div>
                  <span className="text-muted-foreground block text-[11px]">Default Commission</span>
                  <span className="font-bold">{agent?.default_commission_pct ?? 0}%</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Conversion Rate</span>
                  <span className="font-bold flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
                    {summary?.conversion_rate ?? 0}% ({summary?.completed_leads ?? 0}/{summary?.total_leads ?? 0})
                  </span>
                </div>
                {agent?.phone && (
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Phone</span>
                    <span className="font-semibold">{agent.phone}</span>
                  </div>
                )}
                {agent?.payout_account && (
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Payout Account</span>
                    <span className="font-semibold truncate block">{agent.payout_account}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Commission Ledger Summary Card */}
            <div className="rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-800 text-white p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-300 flex items-center gap-1.5">
                  <BadgePercent className="h-4 w-4 text-emerald-400" /> Commission Hisab
                </span>
                <span className="text-[11px] text-zinc-400">
                  Sales Volume: {formatPkr(summary?.total_deal_volume ?? 0)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[10px] text-zinc-300">Total Earned</div>
                  <div className="text-sm font-extrabold text-emerald-300 tabular-nums mt-0.5">
                    {formatPkr(summary?.total_commission_earned ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2.5">
                  <div className="text-[10px] text-zinc-300">Received / Paid</div>
                  <div className="text-sm font-extrabold text-sky-300 tabular-nums mt-0.5">
                    {formatPkr(summary?.total_commission_paid ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-2.5">
                  <div className="text-[10px] text-emerald-200">Remaining Due</div>
                  <div className="text-sm font-extrabold text-white tabular-nums mt-0.5">
                    {formatPkr(summary?.pending_commission ?? 0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Deal-by-Deal Commission Breakdown */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground px-1">
                Completed Leads Commission ({completedDeals.length})
              </h3>
              {completedDeals.length === 0 ? (
                <div className="rounded-2xl border border-dashed bg-white dark:bg-zinc-900 p-6 text-center text-xs text-muted-foreground">
                  No completed leads yet. Once Super Admin confirms a trial lead, your deal amount &amp; commission % will appear here.
                </div>
              ) : (
                <div className="space-y-2">
                  {completedDeals.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border bg-white dark:bg-zinc-900 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground">{d.lead_code}</span>
                          <span className="text-sm font-bold truncate">{d.pharmacy_name}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Deal: {formatPkr(d.deal_amount)} × {d.commission_pct}%
                          {d.completed_at ? ` · ${new Date(d.completed_at).toLocaleDateString()}` : ""}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-extrabold text-emerald-600 tabular-nums">
                          +{formatPkr(d.commission_amount)}
                        </div>
                        <div className="text-[10px] text-muted-foreground font-semibold">
                          {d.commission_pct}% comm
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Payout History */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground px-1">
                Payouts Received ({payouts.length})
              </h3>
              {payouts.length === 0 ? (
                <div className="rounded-2xl border border-dashed bg-white dark:bg-zinc-900 p-6 text-center text-xs text-muted-foreground">
                  No commission payouts recorded yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {payouts.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border bg-white dark:bg-zinc-900 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-sky-700 dark:text-sky-400">
                            {p.voucher_number || p.payout_code}
                          </span>
                          <span className="text-xs font-bold">{p.method}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {new Date(p.paid_at).toLocaleDateString()}
                          {p.reference ? ` · Ref: ${p.reference}` : ""}
                          {p.notes ? ` · ${p.notes}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-sm font-extrabold text-sky-700 dark:text-sky-400 tabular-nums">
                          {formatPkr(p.amount)}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg text-[11px] px-2 font-bold text-emerald-700 border-emerald-200"
                          onClick={() => setVoucherPayoutId(p.id)}
                        >
                          <FileText className="h-3 w-3 mr-1" /> PDF
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mini Sales Leaderboard */}
            {leaderboard.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground px-1 flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-amber-500" /> Top Agents Leaderboard
                </h3>
                <div className="space-y-1.5">
                  {leaderboard.map((item) => (
                    <div
                      key={item.agent_code}
                      className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
                        item.is_self
                          ? "bg-orange-50/70 dark:bg-orange-950/30 border-[#D85A30]/50"
                          : "bg-white dark:bg-zinc-900"
                      }`}
                    >
                      <span
                        className={`h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                          item.rank === 1
                            ? "bg-amber-400 text-zinc-900"
                            : item.rank === 2
                            ? "bg-slate-300 text-zinc-900"
                            : "bg-orange-200 text-zinc-900"
                        }`}
                      >
                        {item.rank}
                      </span>
                      <AgentAvatar
                        agent={{
                          name: item.name,
                          agent_code: item.agent_code,
                          resolved_avatar: item.resolved_avatar,
                        }}
                        size={32}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold truncate">
                          {item.name} {item.is_self ? "(You)" : ""}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground font-mono">
                          {item.agent_code}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                          {item.deals} deals
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================= */}
        {/* TAB 4: PROFILE, DP, ANIME AVATAR, EMAIL & PASSWORD SETTINGS   */}
        {/* ============================================================= */}
        {tab === "profile" && agent && (
          <AgentProfileSettingsTab agent={agent} onUpdated={loadDashboard} />
        )}
      </main>

      {/* Fixed Mobile-First Bottom Navigation (4 Tabs) */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-lg z-40 border-t bg-white/95 dark:bg-zinc-900/95 backdrop-blur px-2.5 py-2 shadow-[0_-6px_24px_-12px_rgba(15,23,42,0.2)]">
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => setTab("trial")}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
              tab === "trial"
                ? "bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Zap className="h-5 w-5" />
            <span className="text-[10.5px] mt-0.5">3-Day Trial</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("leads")}
            className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
              tab === "leads"
                ? "bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ClipboardList className="h-5 w-5" />
            <span className="text-[10.5px] mt-0.5">My Leads</span>
            {(summary?.coming_leads ?? 0) > 0 && (
              <span className="absolute top-1 right-4 h-4 min-w-4 px-1 rounded-full bg-[#D85A30] text-white text-[9px] font-bold flex items-center justify-center">
                {summary?.coming_leads}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("commission")}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
              tab === "commission"
                ? "bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Wallet className="h-5 w-5" />
            <span className="text-[10.5px] mt-0.5">Commission</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
              tab === "profile"
                ? "bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10.5px] mt-0.5">Profile</span>
          </button>
        </div>
      </nav>

      {/* Auto-Opening Celebratory Lead Completion Popup */}
      <LeadCongratsModal
        open={congratsOpen}
        data={congratsQueue[congratsIdx] || null}
        mode="agent"
        queueIndex={congratsIdx}
        queueTotal={congratsQueue.length}
        onClose={() => void handleCloseCongrats()}
        onNext={() => void handleNextCongrats()}
      />

      {/* Official Commission Payout Voucher Modal (Print / PDF Download) */}
      <AgentPayoutVoucherModal
        open={Boolean(voucherPayoutId)}
        payoutId={voucherPayoutId}
        canEmail={false}
        onClose={() => setVoucherPayoutId(null)}
      />
    </div>
  );
}
