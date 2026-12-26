"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  UserPlus,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  Wallet,
  BadgePercent,
  Search,
  Copy,
  Check,
  Edit3,
  Trash2,
  CalendarPlus,
  RotateCcw,
  ShieldAlert,
  Building2,
  KeyRound,
  ArrowUpRight,
  Ban,
  UserCheck,
  Banknote,
  FileText,
  Trophy,
  Mail,
  BarChart3,
  Sparkles,
  CalendarDays,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { LeadCongratsModal, type LeadCongratsData } from "@/components/agents/LeadCongratsModal";
import { AgentPayoutVoucherModal } from "@/components/agents/AgentPayoutVoucherModal";
import { ANIME_AVATAR_OPTIONS } from "@/lib/agent-avatars";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type MainTab = "leads" | "agents" | "payouts" | "analytics";
type LeadStatusFilter = "coming_lead" | "completed" | "rejected" | "all";

interface AdminSummary {
  total_agents: number;
  active_agents: number;
  coming_leads: number;
  completed_leads: number;
  rejected_leads: number;
  total_deal_volume: number;
  total_commission_earned: number;
  total_commission_paid: number;
  pending_commission: number;
  missing_vouchers_count?: number;
  missing_congrats_count?: number;
  conversion_rate?: number;
}

interface TrendPoint {
  label: string;
  deals: number;
  revenue: number;
  commission: number;
  payouts: number;
}

interface SalesAgentRow {
  id: string;
  agent_code: string;
  name: string;
  email: string;
  notification_email?: string;
  effective_notification_email?: string;
  avatar_url?: string | null;
  anime_avatar_id?: string | null;
  resolved_avatar?: string;
  designation?: string;
  cnic?: string;
  monthly_target_deals?: number;
  monthly_target_revenue?: number;
  commission_tier?: string;
  tier?: { id: string; label: string; color: string; nextAt: number | null };
  this_month_deals?: number;
  this_month_revenue?: number;
  conversion_rate?: number;
  phone: string;
  city: string;
  status: "active" | "disabled";
  default_commission_pct: number;
  payout_account: string;
  notes: string;
  last_login_at: string | null;
  created_at: string;
  total_leads: number;
  coming_leads: number;
  completed_leads: number;
  rejected_leads: number;
  total_deal_volume: number;
  commission_earned: number;
  commission_paid: number;
  pending_commission: number;
}

interface SalesLeadRow {
  id: string;
  lead_code: string;
  agent_user_id: string;
  agent_code: string;
  agent_name: string;
  license_id: string;
  license_key: string;
  client_id: string;
  project_id: string;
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
  deal_amount: number;
  commission_pct: number;
  commission_amount: number;
  verified_days: number | null;
  verified_seats: number;
  completed_at: string | null;
  completed_by_name: string | null;
  rejected_reason: string | null;
  admin_notes: string;
  agent_notes: string;
  follow_up_date?: string | null;
  congrats_code?: string | null;
  congrats_email_status?: string;
  congrats_email_recipient?: string | null;
  created_at: string;
}

interface PayoutRow {
  id: string;
  payout_code: string;
  agent_user_id: string;
  agent_code: string;
  agent_name: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  paid_at: string;
  recorded_by_name: string;
  voucher_number?: string | null;
  verification_hash?: string | null;
  email_status?: string;
  email_recipient?: string | null;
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
  return `${hours}h left`;
}

export default function SalesAgentsAdminPage() {
  const [tab, setTab] = useState<MainTab>("leads");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [agents, setAgents] = useState<SalesAgentRow[]>([]);
  const [leads, setLeads] = useState<SalesLeadRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [monthlyTrend, setMonthlyTrend] = useState<TrendPoint[]>([]);

  // Congrats & Voucher modals + 1-click historical backfill state
  const [congratsData, setCongratsData] = useState<LeadCongratsData | null>(null);
  const [congratsOpen, setCongratsOpen] = useState(false);
  const [voucherPayoutId, setVoucherPayoutId] = useState<string | null>(null);
  const [backfillingVouchers, setBackfillingVouchers] = useState(false);
  const [backfillingCongrats, setBackfillingCongrats] = useState(false);
  const [sendCongratsEmailOnComplete, setSendCongratsEmailOnComplete] = useState(true);
  const [sendVoucherEmailOnPayout, setSendVoucherEmailOnPayout] = useState(true);

  // Filters
  const [leadStatusFilter, setLeadStatusFilter] = useState<LeadStatusFilter>("coming_lead");
  const [leadAgentFilter, setLeadAgentFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);

  // Add / Edit Sales Agent Dialog
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<SalesAgentRow | null>(null);
  const [savingAgent, setSavingAgent] = useState(false);
  const [agentForm, setAgentForm] = useState({
    name: "",
    email: "",
    notification_email: "",
    password: "",
    phone: "",
    city: "",
    cnic: "",
    designation: "Sales Executive",
    default_commission_pct: "15",
    monthly_target_deals: "0",
    monthly_target_revenue: "0",
    anime_avatar_id: "blazer-orange",
    payout_account: "",
    notes: "",
    status: "active" as "active" | "disabled",
  });

  // Complete Lead / Edit Commission Dialog
  const [completeTarget, setCompleteTarget] = useState<SalesLeadRow | null>(null);
  const [completeMode, setCompleteMode] = useState<"complete" | "update_commission">("complete");
  const [savingLead, setSavingLead] = useState(false);
  const [completeForm, setCompleteForm] = useState({
    client_name: "",
    pharmacy_name: "",
    phone: "",
    city: "",
    deal_amount: "",
    commission_pct: "",
    plan: "365" as "30" | "180" | "365" | "lifetime",
    seats: "1",
    admin_notes: "",
  });

  // Record Payout Dialog
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutForm, setPayoutForm] = useState({
    agent_user_id: "",
    amount: "",
    method: "JazzCash",
    reference: "",
    paid_at: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setForbidden(false);
    try {
      const res = await fetch("/api/admin/sales-agents", { cache: "no-store" });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load sales agents");
      }
      setSummary(data.summary);
      setAgents(data.agents || []);
      setLeads(data.leads || []);
      setPayouts(data.payouts || []);
      setMonthlyTrend(data.monthly_trend || []);
    } catch (err: any) {
      toast.error(err?.message || "Could not load Sales Agents panel");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const copyText = (text: string, id: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    toast.success(msg);
    setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1600);
  };

  // ── Agent CRUD ──
  const openNewAgent = () => {
    setEditingAgent(null);
    setAgentForm({
      name: "",
      email: "",
      notification_email: "",
      password: "",
      phone: "",
      city: "",
      cnic: "",
      designation: "Sales Executive",
      default_commission_pct: "15",
      monthly_target_deals: "5",
      monthly_target_revenue: "0",
      anime_avatar_id: "blazer-orange",
      payout_account: "",
      notes: "",
      status: "active",
    });
    setAgentModalOpen(true);
  };

  const openEditAgent = (a: SalesAgentRow) => {
    setEditingAgent(a);
    setAgentForm({
      name: a.name,
      email: a.email,
      notification_email: a.notification_email || "",
      password: "",
      phone: a.phone || "",
      city: a.city || "",
      cnic: a.cnic || "",
      designation: a.designation || "Sales Executive",
      default_commission_pct: String(a.default_commission_pct ?? 0),
      monthly_target_deals: String(a.monthly_target_deals ?? 0),
      monthly_target_revenue: String(a.monthly_target_revenue ?? 0),
      anime_avatar_id: a.anime_avatar_id || "blazer-orange",
      payout_account: a.payout_account || "",
      notes: a.notes || "",
      status: a.status,
    });
    setAgentModalOpen(true);
  };

  const handleSaveAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAgent(true);
    try {
      const payload = editingAgent
        ? {
            id: editingAgent.id,
            name: agentForm.name.trim(),
            email: agentForm.email.trim(),
            notification_email: agentForm.notification_email.trim(),
            phone: agentForm.phone.trim(),
            city: agentForm.city.trim(),
            cnic: agentForm.cnic.trim(),
            designation: agentForm.designation.trim(),
            default_commission_pct: Number(agentForm.default_commission_pct || 0),
            monthly_target_deals: Number(agentForm.monthly_target_deals || 0),
            monthly_target_revenue: Number(agentForm.monthly_target_revenue || 0),
            anime_avatar_id: agentForm.anime_avatar_id,
            payout_account: agentForm.payout_account.trim(),
            notes: agentForm.notes.trim(),
            status: agentForm.status,
            ...(agentForm.password.trim() ? { password: agentForm.password } : {}),
          }
        : {
            name: agentForm.name.trim(),
            email: agentForm.email.trim(),
            notification_email: agentForm.notification_email.trim(),
            password: agentForm.password,
            phone: agentForm.phone.trim(),
            city: agentForm.city.trim(),
            cnic: agentForm.cnic.trim(),
            designation: agentForm.designation.trim(),
            default_commission_pct: Number(agentForm.default_commission_pct || 0),
            monthly_target_deals: Number(agentForm.monthly_target_deals || 0),
            monthly_target_revenue: Number(agentForm.monthly_target_revenue || 0),
            anime_avatar_id: agentForm.anime_avatar_id,
            payout_account: agentForm.payout_account.trim(),
            notes: agentForm.notes.trim(),
          };

      const res = await fetch("/api/admin/sales-agents", {
        method: editingAgent ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Save failed");

      toast.success(
        editingAgent
          ? `Updated Sales Agent ${editingAgent.agent_code}`
          : `Created Sales Agent ${data.agent?.agent_code || ""} — login ready at /auth`
      );
      setAgentModalOpen(false);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not save Sales Agent");
    } finally {
      setSavingAgent(false);
    }
  };

  const toggleAgentStatus = async (a: SalesAgentRow) => {
    const nextStatus = a.status === "active" ? "disabled" : "active";
    if (!window.confirm(`${nextStatus === "disabled" ? "Disable" : "Activate"} Sales Agent ${a.name} (${a.agent_code})?`)) {
      return;
    }
    try {
      const res = await fetch("/api/admin/sales-agents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Update failed");
      toast.success(`Agent ${a.agent_code} ${nextStatus === "active" ? "activated" : "disabled"}.`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Status update failed");
    }
  };

  const deleteAgent = async (a: SalesAgentRow) => {
    if (!window.confirm(`Permanently delete Sales Agent ${a.name} (${a.agent_code})?`)) return;
    try {
      const res = await fetch(`/api/admin/sales-agents?id=${encodeURIComponent(a.id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Delete failed");
      toast.success(`Deleted Sales Agent ${a.agent_code}`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not delete agent");
    }
  };

  // ── Lead Completion & Actions ──
  const openCompleteLead = (lead: SalesLeadRow, mode: "complete" | "update_commission") => {
    const agentObj = agents.find((a) => a.id === lead.agent_user_id);
    const defaultPct =
      mode === "update_commission"
        ? lead.commission_pct
        : agentObj?.default_commission_pct ?? lead.commission_pct ?? 15;
    setCompleteTarget(lead);
    setCompleteMode(mode);
    setCompleteForm({
      client_name: lead.client_name,
      pharmacy_name: lead.pharmacy_name,
      phone: lead.phone || "",
      city: lead.city || "",
      deal_amount: lead.deal_amount > 0 ? String(lead.deal_amount) : "",
      commission_pct: String(defaultPct),
      plan: lead.verified_days === null && lead.status === "completed" ? "lifetime" : "365",
      seats: String(lead.verified_seats || lead.seats || 1),
      admin_notes: lead.admin_notes || "",
    });
  };

  const liveCommissionPreview = useMemo(() => {
    const deal = Math.max(0, Number(completeForm.deal_amount || 0));
    const pct = Math.min(100, Math.max(0, Number(completeForm.commission_pct || 0)));
    if (!Number.isFinite(deal) || !Number.isFinite(pct)) return 0;
    return Math.round((deal * pct) + Number.EPSILON) / 100;
  }, [completeForm.deal_amount, completeForm.commission_pct]);

  const handleConfirmCompleteLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const dealNum = Number(completeForm.deal_amount || 0);
    if (!Number.isFinite(dealNum) || dealNum <= 0) {
      toast.error("Please enter a valid Total Deal Amount (PKR > 0).");
      return;
    }

    setSavingLead(true);
    try {
      const body =
        completeMode === "complete"
          ? {
              lead_id: completeTarget.id,
              action: "complete",
              client_name: completeForm.client_name.trim(),
              pharmacy_name: completeForm.pharmacy_name.trim(),
              phone: completeForm.phone.trim(),
              city: completeForm.city.trim(),
              deal_amount: dealNum,
              commission_pct: Number(completeForm.commission_pct || 0),
              is_lifetime: completeForm.plan === "lifetime",
              verified_days: completeForm.plan === "lifetime" ? null : Number(completeForm.plan),
              seats: Math.max(1, Number(completeForm.seats || 1)),
              admin_notes: completeForm.admin_notes.trim(),
              send_congrats_email: sendCongratsEmailOnComplete,
            }
          : {
              lead_id: completeTarget.id,
              action: "update_commission",
              deal_amount: dealNum,
              commission_pct: Number(completeForm.commission_pct || 0),
              admin_notes: completeForm.admin_notes.trim(),
            };

      const res = await fetch("/api/admin/sales-leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to update lead");

      if (completeMode === "complete") {
        const emailNote = data.email_result?.sent
          ? ` Congrats email sent to ${data.email_result.email}!`
          : data.email_result?.skipped
          ? " (No agent email set — congrats popup queued on portal.)"
          : data.email_result?.error
          ? ` (Email issue: ${data.email_result.error})`
          : "";
        toast.success(
          `Lead ${completeTarget.lead_code} verified! Credited ${formatPkr(liveCommissionPreview)} to ${completeTarget.agent_code}.${emailNote}`
        );
        if (data.congrats) {
          setCongratsData(data.congrats);
          setCongratsOpen(true);
        }
      } else {
        toast.success(`Commission updated for Lead ${completeTarget.lead_code}.`);
      }
      setCompleteTarget(null);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save lead");
    } finally {
      setSavingLead(false);
    }
  };

  const handleQuickLeadAction = async (
    lead: SalesLeadRow,
    action: "reject" | "reopen" | "extend_trial"
  ) => {
    let reason = "";
    if (action === "reject") {
      const prompted = window.prompt(
        `Reject lead "${lead.pharmacy_name}" (${lead.lead_code})? This will pause its trial license.\nOptional reason:`,
        "Customer did not convert"
      );
      if (prompted === null) return;
      reason = prompted;
    } else if (action === "extend_trial") {
      if (!window.confirm(`Extend trial for "${lead.pharmacy_name}" by +3 days?`)) return;
    }

    setBusyLeadId(lead.id);
    try {
      const res = await fetch("/api/admin/sales-leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: lead.id,
          action,
          ...(action === "reject" ? { reason, suspend_trial: true } : {}),
          ...(action === "extend_trial" ? { extend_days: 3 } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Action failed");
      toast.success(
        action === "reject"
          ? `Lead ${lead.lead_code} rejected.`
          : action === "reopen"
          ? `Lead ${lead.lead_code} reopened as Coming Lead.`
          : `Extended trial for ${lead.pharmacy_name} (+3 days).`
      );
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    } finally {
      setBusyLeadId(null);
    }
  };

  // ── Commission Payouts ──
  const openPayoutForAgent = (agent?: SalesAgentRow) => {
    setPayoutForm({
      agent_user_id: agent?.id || agents[0]?.id || "",
      amount: agent && agent.pending_commission > 0 ? String(agent.pending_commission) : "",
      method: "JazzCash",
      reference: "",
      paid_at: new Date().toISOString().slice(0, 10),
      notes: "",
    });
    setPayoutModalOpen(true);
  };

  const handleRecordPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      const res = await fetch("/api/admin/sales-payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_user_id: payoutForm.agent_user_id,
          amount: Number(payoutForm.amount || 0),
          method: payoutForm.method,
          reference: payoutForm.reference.trim(),
          paid_at: payoutForm.paid_at,
          notes: payoutForm.notes.trim(),
          send_email: sendVoucherEmailOnPayout,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to record payout");
      const vNo = data.voucher?.voucher_number || "";
      const mailNote = data.email_result?.sent ? ` · Voucher emailed to ${data.email_result.email}` : "";
      toast.success(`Recorded payout ${data.payout?.payout_code || ""}${vNo ? ` · Voucher ${vNo}` : ""}${mailNote}!`);
      setPayoutModalOpen(false);
      if (data.payout?.id) {
        setVoucherPayoutId(data.payout.id);
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not record payout");
    } finally {
      setSavingPayout(false);
    }
  };

  const handleOpenCongrats = async (leadId: string) => {
    try {
      const res = await fetch(`/api/admin/sales-leads/${encodeURIComponent(leadId)}/congrats`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not load congrats card");
      setCongratsData(data.congrats);
      setCongratsOpen(true);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Failed to open congratulations card");
    }
  };

  const handleBackfillVouchers = async () => {
    setBackfillingVouchers(true);
    try {
      const res = await fetch("/api/admin/sales-payouts/backfill-vouchers", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Backfill failed");
      toast.success(`Generated ${data.generated} historical commission payout voucher(s)!`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not generate vouchers");
    } finally {
      setBackfillingVouchers(false);
    }
  };

  const handleBackfillCongrats = async (sendEmails: boolean) => {
    if (
      sendEmails &&
      !window.confirm(
        `Generate congratulations cards AND send SMTP emails for all ${summary?.missing_congrats_count || 0} old completed lead(s)?`
      )
    ) {
      return;
    }
    setBackfillingCongrats(true);
    try {
      const res = await fetch("/api/admin/sales-leads/backfill-congrats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_emails: sendEmails, queue_popups: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Backfill failed");
      toast.success(
        `Generated ${data.generated} congrats template(s)${sendEmails ? ` · Emailed: ${data.emailed}` : ""}!`
      );
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not generate congrats templates");
    } finally {
      setBackfillingCongrats(false);
    }
  };

  const handleUpdateFollowUp = async (lead: SalesLeadRow, dateStr: string) => {
    try {
      const res = await fetch("/api/admin/sales-leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lead_id: lead.id,
          action: "update_follow_up",
          follow_up_date: dateStr || null,
          mark_contacted: Boolean(dateStr),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Update failed");
      toast.success(dateStr ? `Follow-up scheduled for ${dateStr}` : "Follow-up cleared");
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not set follow-up");
    }
  };

  const handleQuickEmailVoucher = async (p: PayoutRow) => {
    try {
      const res = await fetch(`/api/admin/sales-payouts/${encodeURIComponent(p.id)}/voucher`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_email: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to email voucher");
      if (data.email_result?.sent) {
        toast.success(`Voucher emailed to ${data.email_result.email}!`);
      } else {
        toast.warning(data.email_result?.error || "Could not email voucher");
      }
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Email failed");
    }
  };

  const handleDeletePayout = async (p: PayoutRow) => {
    if (!window.confirm(`Delete payout ${p.payout_code} (${formatPkr(p.amount)} to ${p.agent_name})?`)) return;
    try {
      const res = await fetch(`/api/admin/sales-payouts?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Delete failed");
      toast.success(`Removed payout ${p.payout_code}`);
      await loadAll();
    } catch (err: any) {
      toast.error(err?.message || "Could not delete payout");
    }
  };

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadStatusFilter !== "all" && l.status !== leadStatusFilter) return false;
      if (leadAgentFilter !== "all" && l.agent_user_id !== leadAgentFilter) return false;
      if (!q) return true;
      return (
        l.pharmacy_name.toLowerCase().includes(q) ||
        l.client_name.toLowerCase().includes(q) ||
        l.lead_code.toLowerCase().includes(q) ||
        l.agent_code.toLowerCase().includes(q) ||
        l.agent_name.toLowerCase().includes(q) ||
        l.license_key.toLowerCase().includes(q) ||
        (l.phone || "").toLowerCase().includes(q)
      );
    });
  }, [leads, leadStatusFilter, leadAgentFilter, search]);

  if (forbidden) {
    return (
      <Card className="max-w-lg mx-auto mt-10 border-amber-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-amber-700">
            <ShieldAlert className="h-5 w-5" /> Super Admin Access Required
          </CardTitle>
          <CardDescription>
            Sales Agents, Lead Confirmations, and Commission Payouts are managed exclusively by the Super Admin.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800 px-3 py-0.5 text-xs font-bold text-orange-700 dark:text-orange-300 mb-1.5">
            <Briefcase className="h-3.5 w-3.5" /> Super Admin Full Control · Mobile-First Agent Portal at /agent
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Agents, Leads &amp; Commission Hisab</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage field sales agents, review 3-day trial coming leads, set deal amounts &amp; commissions, and shift verified deals straight into Licenses &amp; Clients.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => openPayoutForAgent()} disabled={agents.length === 0}>
            <Banknote className="h-4 w-4 mr-1.5 text-emerald-600" /> Record Payout
          </Button>
          <Button size="sm" className="bg-[#D85A30] hover:bg-[#C04B23] text-white" onClick={openNewAgent}>
            <UserPlus className="h-4 w-4 mr-1.5" /> Add Sales Agent
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Sales Agents</div>
            <div className="text-2xl font-bold mt-1 tabular-nums">{summary?.active_agents ?? 0}</div>
            <div className="text-[11px] text-muted-foreground">of {summary?.total_agents ?? 0} total</div>
          </CardContent>
        </Card>
        <Card className="border-amber-200/80 dark:border-amber-900/50">
          <CardContent className="p-4">
            <div className="text-xs text-amber-700 dark:text-amber-300 font-semibold">Coming Leads</div>
            <div className="text-2xl font-bold mt-1 text-amber-700 dark:text-amber-300 tabular-nums">
              {summary?.coming_leads ?? 0}
            </div>
            <div className="text-[11px] text-muted-foreground">Pending confirmation</div>
          </CardContent>
        </Card>
        <Card className="border-emerald-200/80 dark:border-emerald-900/50">
          <CardContent className="p-4">
            <div className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">Completed Leads</div>
            <div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-300 tabular-nums">
              {summary?.completed_leads ?? 0}
            </div>
            <div className="text-[11px] text-muted-foreground">Verified &amp; shifted</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Confirmed Sales</div>
            <div className="text-lg font-bold mt-1.5 tabular-nums truncate">
              {formatPkr(summary?.total_deal_volume ?? 0)}
            </div>
            <div className="text-[11px] text-muted-foreground">Total deal value</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground font-medium">Commission Earned</div>
            <div className="text-lg font-bold mt-1.5 tabular-nums truncate">
              {formatPkr(summary?.total_commission_earned ?? 0)}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Paid: {formatPkr(summary?.total_commission_paid ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card className="border-orange-300/80 dark:border-orange-900/60 bg-orange-50/40 dark:bg-orange-950/20">
          <CardContent className="p-4">
            <div className="text-xs text-orange-800 dark:text-orange-300 font-semibold">Commission Payable</div>
            <div className="text-lg font-bold mt-1.5 text-orange-800 dark:text-orange-200 tabular-nums truncate">
              {formatPkr(summary?.pending_commission ?? 0)}
            </div>
            <div className="text-[11px] text-muted-foreground">Remaining balance due</div>
          </CardContent>
        </Card>
      </div>

      {/* 1-Click Historical Vouchers & Congrats Backfill Banner */}
      {((summary?.missing_vouchers_count ?? 0) > 0 || (summary?.missing_congrats_count ?? 0) > 0) && (
        <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-orange-50/70 to-emerald-50/60 dark:from-amber-950/30 dark:via-zinc-900 dark:to-emerald-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs space-y-0.5">
            <div className="font-bold text-foreground flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#D85A30]" />
              1-Click Historical Documents Ready to Generate
            </div>
            <p className="text-muted-foreground">
              {(summary?.missing_vouchers_count ?? 0) > 0
                ? `${summary?.missing_vouchers_count} old payout(s) need official Voucher #s. `
                : ""}
              {(summary?.missing_congrats_count ?? 0) > 0
                ? `${summary?.missing_congrats_count} completed lead(s) need Congratulations templates.`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {(summary?.missing_vouchers_count ?? 0) > 0 && (
              <Button
                size="sm"
                className="h-8 bg-[#009A4D] hover:bg-[#007D3E] text-white text-xs font-bold"
                disabled={backfillingVouchers}
                onClick={() => void handleBackfillVouchers()}
              >
                {backfillingVouchers ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <FileText className="h-3.5 w-3.5 mr-1" />}
                Generate {summary?.missing_vouchers_count} Voucher(s)
              </Button>
            )}
            {(summary?.missing_congrats_count ?? 0) > 0 && (
              <>
                <Button
                  size="sm"
                  className="h-8 bg-[#D85A30] hover:bg-[#C04B23] text-white text-xs font-bold"
                  disabled={backfillingCongrats}
                  onClick={() => void handleBackfillCongrats(false)}
                >
                  {backfillingCongrats ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Trophy className="h-3.5 w-3.5 mr-1" />}
                  Generate {summary?.missing_congrats_count} Congrats
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-bold"
                  disabled={backfillingCongrats}
                  onClick={() => void handleBackfillCongrats(true)}
                >
                  <Mail className="h-3.5 w-3.5 mr-1" /> + Email All
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Clean Navigation Tabs */}
      <div className="flex items-center gap-2 border-b pb-3 flex-wrap">
        <Button
          variant={tab === "leads" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("leads")}
          className={tab === "leads" ? "bg-[#D85A30] hover:bg-[#C04B23] text-white" : ""}
        >
          <Clock className="h-4 w-4 mr-1.5" />
          Leads Pipeline
          {(summary?.coming_leads ?? 0) > 0 && (
            <span className="ml-1.5 rounded-full bg-white/25 px-1.5 py-0.2 text-[10px] font-bold">
              {summary?.coming_leads}
            </span>
          )}
        </Button>
        <Button
          variant={tab === "agents" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("agents")}
          className={tab === "agents" ? "bg-[#D85A30] hover:bg-[#C04B23] text-white" : ""}
        >
          <Briefcase className="h-4 w-4 mr-1.5" />
          Sales Agents ({agents.length})
        </Button>
        <Button
          variant={tab === "payouts" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("payouts")}
          className={tab === "payouts" ? "bg-[#D85A30] hover:bg-[#C04B23] text-white" : ""}
        >
          <Wallet className="h-4 w-4 mr-1.5" />
          Commission Payouts ({payouts.length})
        </Button>
        <Button
          variant={tab === "analytics" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("analytics")}
          className={tab === "analytics" ? "bg-[#D85A30] hover:bg-[#C04B23] text-white" : ""}
        >
          <BarChart3 className="h-4 w-4 mr-1.5" />
          Analytics &amp; Leaderboard
        </Button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: LEADS PIPELINE (COMING LEADS -> COMPLETE & VERIFY)         */}
      {/* ================================================================= */}
      {tab === "leads" && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { key: "coming_lead", label: `Coming Leads (${summary?.coming_leads ?? 0})` },
                  { key: "completed", label: `Completed (${summary?.completed_leads ?? 0})` },
                  { key: "rejected", label: `Rejected (${summary?.rejected_leads ?? 0})` },
                  { key: "all", label: `All (${leads.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setLeadStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    leadStatusFilter === f.key
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                      : "border bg-card hover:bg-muted text-muted-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={leadAgentFilter}
                onChange={(e) => setLeadAgentFilter(e.target.value)}
                className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
              >
                <option value="all">All Sales Agents</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.agent_code} · {a.name}
                  </option>
                ))}
              </select>
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  className="h-9 pl-8 text-xs"
                  placeholder="Search pharmacy, client, lead or key…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lead &amp; Pharmacy</TableHead>
                  <TableHead>Sales Agent</TableHead>
                  <TableHead>License &amp; Trial</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Deal / Commission</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      Loading leads…
                    </TableCell>
                  </TableRow>
                ) : filteredLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      No leads match this filter yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLeads.map((lead) => {
                    const isBusy = busyLeadId === lead.id;
                    return (
                      <TableRow key={lead.id}>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-muted-foreground">
                              {lead.lead_code}
                            </span>
                            <span className="font-semibold text-sm">{lead.pharmacy_name}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Client: <strong className="text-foreground">{lead.client_name}</strong>
                            {lead.phone ? ` · ${lead.phone}` : ""}
                            {lead.city ? ` · ${lead.city}` : ""}
                          </div>
                          {lead.agent_notes && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                              Note: {lead.agent_notes}
                            </div>
                          )}
                          {lead.status === "coming_lead" && (
                            <div className="flex items-center gap-1.5 mt-1">
                              <CalendarDays className="h-3 w-3 text-muted-foreground" />
                              <input
                                type="date"
                                value={lead.follow_up_date ? new Date(lead.follow_up_date).toISOString().slice(0, 10) : ""}
                                onChange={(e) => void handleUpdateFollowUp(lead, e.target.value)}
                                className="h-6 rounded border bg-background px-1.5 text-[10.5px] text-muted-foreground"
                                title="Next follow-up date"
                              />
                            </div>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="font-mono text-xs font-bold text-[#D85A30]">{lead.agent_code}</div>
                          <div className="text-xs font-medium">{lead.agent_name}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {new Date(lead.created_at).toLocaleDateString()}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1">
                            <span className="font-mono text-xs font-semibold">{lead.license_key}</span>
                            <button
                              type="button"
                              onClick={() => copyText(lead.license_key, lead.id, "License key copied!")}
                              className="p-1 rounded hover:bg-muted"
                              title="Copy Key"
                            >
                              {copiedId === lead.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                            </button>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatRemaining(lead.expires_at)} ·{" "}
                            {lead.seats_used > 0 ? `${lead.seats_used}/${lead.seats} PC active` : "Not activated"}
                          </div>
                        </TableCell>

                        <TableCell>
                          {lead.status === "completed" ? (
                            <div className="space-y-1">
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                                <CheckCircle2 className="h-3 w-3 mr-1" /> Completed · Verified
                              </Badge>
                              <div className="flex items-center gap-2 text-[11px]">
                                <Link href="/licenses" className="text-primary hover:underline inline-flex items-center gap-0.5">
                                  License <ArrowUpRight className="h-3 w-3" />
                                </Link>
                                <Link href="/clients" className="text-primary hover:underline inline-flex items-center gap-0.5">
                                  Client <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          ) : lead.status === "rejected" ? (
                            <div className="space-y-0.5">
                              <Badge variant="destructive">
                                <XCircle className="h-3 w-3 mr-1" /> Rejected
                              </Badge>
                              {lead.rejected_reason && (
                                <div className="text-[11px] text-muted-foreground max-w-[180px] truncate">
                                  {lead.rejected_reason}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <Badge className="bg-amber-100 text-amber-800 border-amber-200">
                                <Clock className="h-3 w-3 mr-1" /> Coming Lead
                              </Badge>
                              {lead.trial_state === "expired" && (
                                <div className="text-[11px] text-rose-600 font-semibold">Trial expired</div>
                              )}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="text-right tabular-nums">
                          {lead.status === "completed" ? (
                            <div>
                              <div className="text-xs font-bold">{formatPkr(lead.deal_amount)}</div>
                              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                {lead.commission_pct}% → {formatPkr(lead.commission_amount)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Pending</span>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {lead.status === "coming_lead" && (
                              <>
                                <Button
                                  size="sm"
                                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                  disabled={isBusy}
                                  onClick={() => openCompleteLead(lead, "complete")}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Complete Lead
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  disabled={isBusy}
                                  onClick={() => void handleQuickLeadAction(lead, "extend_trial")}
                                  title="Extend trial +3 days"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs text-rose-600 hover:text-rose-700"
                                  disabled={isBusy}
                                  onClick={() => void handleQuickLeadAction(lead, "reject")}
                                  title="Reject lead"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                            {lead.status === "completed" && (
                              <>
                                <Button
                                  size="sm"
                                  className="h-8 text-xs bg-gradient-to-r from-[#D85A30] to-emerald-600 text-white font-semibold"
                                  onClick={() => void handleOpenCongrats(lead.id)}
                                  title="Open Congratulations Card & Send Email"
                                >
                                  <Trophy className="h-3.5 w-3.5 mr-1" /> Congrats
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() => openCompleteLead(lead, "update_commission")}
                                >
                                  <Edit3 className="h-3.5 w-3.5 mr-1" /> Edit Comm.
                                </Button>
                                {lead.congrats_email_status === "sent" && (
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                                    Emailed
                                  </span>
                                )}
                              </>
                            )}
                            {lead.status === "rejected" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs"
                                disabled={isBusy}
                                onClick={() => void handleQuickLeadAction(lead, "reopen")}
                              >
                                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reopen
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SALES AGENTS ROSTER & COMMISSION LEDGER                    */}
      {/* ================================================================= */}
      {tab === "agents" && (
        <div className="rounded-xl border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Agent ID &amp; Details</TableHead>
                <TableHead>Status &amp; Rate</TableHead>
                <TableHead className="text-center">Leads (Coming / Done)</TableHead>
                <TableHead className="text-right">Confirmed Sales</TableHead>
                <TableHead className="text-right">Earned / Paid / Balance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    Loading agents…
                  </TableCell>
                </TableRow>
              ) : agents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground space-y-2">
                    <div>No Sales Agents created yet.</div>
                    <Button size="sm" className="bg-[#D85A30] hover:bg-[#C04B23] text-white" onClick={openNewAgent}>
                      <UserPlus className="h-4 w-4 mr-1.5" /> Add First Sales Agent
                    </Button>
                  </TableCell>
                </TableRow>
              ) : (
                agents.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <AgentAvatar agent={a} size={42} ringColor={a.tier?.color || "#D85A30"} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-950/50 text-[#D85A30] border border-orange-200 dark:border-orange-800">
                              {a.agent_code}
                            </span>
                            <span className="font-semibold text-sm">{a.name}</span>
                            {a.tier?.label && (
                              <span
                                className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: a.tier.color }}
                              >
                                {a.tier.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {a.email}
                            {a.notification_email && a.notification_email !== a.email
                              ? ` · Mail: ${a.notification_email}`
                              : ""}
                            {a.phone ? ` · ${a.phone}` : ""}
                            {a.city ? ` · ${a.city}` : ""}
                          </div>
                          {a.payout_account && (
                            <div className="text-[11px] text-muted-foreground">
                              Payout: {a.payout_account}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-1">
                        {a.status === "active" ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">Active</Badge>
                        ) : (
                          <Badge variant="secondary">Disabled</Badge>
                        )}
                        <div className="text-xs font-semibold text-muted-foreground">
                          Default: {a.default_commission_pct}% · {a.conversion_rate ?? 0}% conv
                        </div>
                        {(a.monthly_target_deals ?? 0) > 0 && (
                          <div className="w-28 space-y-0.5">
                            <div className="flex justify-between text-[10px] text-muted-foreground font-semibold">
                              <span>Target</span>
                              <span>
                                {a.this_month_deals ?? 0}/{a.monthly_target_deals}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full"
                                style={{
                                  width: `${Math.min(100, Math.round(((a.this_month_deals ?? 0) / Math.max(1, a.monthly_target_deals || 1)) * 100))}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-center tabular-nums">
                      <div className="inline-flex items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold">
                          {a.coming_leads} coming
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold">
                          {a.completed_leads} done
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="text-right font-semibold tabular-nums text-sm">
                      {formatPkr(a.total_deal_volume)}
                    </TableCell>

                    <TableCell className="text-right tabular-nums">
                      <div className="text-xs">
                        Earned: <strong>{formatPkr(a.commission_earned)}</strong> · Paid:{" "}
                        <span className="text-sky-700 dark:text-sky-400 font-semibold">
                          {formatPkr(a.commission_paid)}
                        </span>
                      </div>
                      <div
                        className={`text-sm font-extrabold mt-0.5 ${
                          a.pending_commission > 0 ? "text-[#D85A30]" : "text-emerald-600"
                        }`}
                      >
                        Due: {formatPkr(a.pending_commission)}
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() => openPayoutForAgent(a)}
                        >
                          <Banknote className="h-3.5 w-3.5 mr-1" /> Pay
                        </Button>
                        <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => openEditAgent(a)} title="Edit">
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 w-8 p-0"
                          onClick={() => void toggleAgentStatus(a)}
                          title={a.status === "active" ? "Disable agent" : "Enable agent"}
                        >
                          {a.status === "active" ? (
                            <Ban className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </Button>
                        {a.total_leads === 0 && a.commission_paid === 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 p-0 text-rose-600"
                            onClick={() => void deleteAgent(a)}
                            title="Delete agent"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: COMMISSION PAYOUTS LEDGER                                  */}
      {/* ================================================================= */}
      {tab === "payouts" && (
        <div className="rounded-xl border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Payout ID</TableHead>
                <TableHead>Sales Agent</TableHead>
                <TableHead>Method &amp; Reference</TableHead>
                <TableHead>Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    No commission payouts recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                payouts.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div className="font-mono text-xs font-bold">{p.payout_code}</div>
                      {p.voucher_number ? (
                        <div className="font-mono text-[10.5px] text-emerald-700 font-bold">
                          {p.voucher_number}
                        </div>
                      ) : (
                        <span className="text-[10px] text-amber-600 font-semibold">No voucher yet</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs font-bold text-[#D85A30] mr-1.5">{p.agent_code}</span>
                      <span className="text-sm font-semibold">{p.agent_name}</span>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        <span>{p.method}</span>
                        {p.email_status === "sent" && (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[9.5px] px-1.5 py-0">
                            Emailed
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {p.reference ? `Ref: ${p.reference}` : "No ref"}
                        {p.notes ? ` · ${p.notes}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(p.paid_at).toLocaleDateString()}
                      <div className="text-[10px]">by {p.recorded_by_name}</div>
                    </TableCell>
                    <TableCell className="text-right font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatPkr(p.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs font-semibold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() => setVoucherPayoutId(p.id)}
                          title="View, Print, or Download Official PDF Voucher"
                        >
                          <FileText className="h-3.5 w-3.5 mr-1" /> Voucher
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 w-8 p-0"
                          onClick={() => void handleQuickEmailVoucher(p)}
                          title="Email Voucher PDF to Agent"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-rose-600"
                          onClick={() => void handleDeletePayout(p)}
                          title="Delete payout record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: ANALYTICS & SALES LEADERBOARD                              */}
      {/* ================================================================= */}
      {tab === "analytics" && (
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#D85A30]" /> 6-Month Sales &amp; Commission Trend
              </CardTitle>
              <CardDescription>
                Verified deal volume, agent commissions earned, and settled payouts (PKR).
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" fontSize={12} />
                  <YAxis fontSize={11} />
                  <Tooltip formatter={(v: any) => formatPkr(Number(v || 0))} />
                  <Legend />
                  <Bar dataKey="revenue" name="Sales Volume" fill="#D85A30" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="commission" name="Commission Earned" fill="#059669" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="payouts" name="Paid Out" fill="#0284C7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" /> Top Performers Leaderboard
              </CardTitle>
              <CardDescription>
                Overall conversion rate: <strong>{summary?.conversion_rate ?? 0}%</strong>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {[...agents]
                .sort((a, b) => b.completed_leads - a.completed_leads || b.total_deal_volume - a.total_deal_volume)
                .slice(0, 6)
                .map((ag, idx) => (
                  <div key={ag.id} className="flex items-center gap-3 rounded-xl border p-2.5 bg-muted/20">
                    <span
                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                        idx === 0
                          ? "bg-amber-400 text-zinc-900"
                          : idx === 1
                          ? "bg-slate-300 text-zinc-900"
                          : idx === 2
                          ? "bg-orange-300 text-zinc-900"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <AgentAvatar agent={ag} size={36} ringColor={ag.tier?.color} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold truncate">{ag.name}</div>
                      <div className="text-[10.5px] text-muted-foreground">
                        {ag.completed_leads} deals · {ag.conversion_rate ?? 0}% conv
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                        {formatPkr(ag.total_deal_volume)}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">{ag.agent_code}</div>
                    </div>
                  </div>
                ))}
              {agents.length === 0 && (
                <div className="text-xs text-muted-foreground text-center py-8">No agents yet.</div>
              )}
              <Link
                href="/agent"
                target="_blank"
                className="inline-flex items-center justify-center w-full h-9 rounded-lg border text-xs font-semibold hover:bg-muted transition"
              >
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" /> Open Agent Portal (/agent)
              </Link>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* DIALOG 1: ADD / EDIT SALES AGENT                                  */}
      {/* ================================================================= */}
      <Dialog open={agentModalOpen} onOpenChange={setAgentModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingAgent ? `Edit Sales Agent (${editingAgent.agent_code})` : "Create New Sales Agent"}
            </DialogTitle>
            <DialogDescription>
              Sales Agents sign in at <strong>/auth</strong> and automatically open the mobile-first <strong>/agent</strong> panel (3-day trials &amp; commission only).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAgent} className="space-y-3.5">
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Full Name *</Label>
                <Input
                  value={agentForm.name}
                  onChange={(e) => setAgentForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Bilal Ahmed"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email (Login ID) *</Label>
                <Input
                  type="email"
                  value={agentForm.email}
                  onChange={(e) => setAgentForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="bilal@aivrasol.com"
                  required
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Notification Email (Optional)</Label>
                <Input
                  type="email"
                  value={agentForm.notification_email}
                  onChange={(e) => setAgentForm((p) => ({ ...p, notification_email: e.target.value }))}
                  placeholder="For congrats & voucher PDFs"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Designation</Label>
                <Input
                  value={agentForm.designation}
                  onChange={(e) => setAgentForm((p) => ({ ...p, designation: e.target.value }))}
                  placeholder="Sales Executive"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>CNIC (Optional)</Label>
                <Input
                  value={agentForm.cnic}
                  onChange={(e) => setAgentForm((p) => ({ ...p, cnic: e.target.value }))}
                  placeholder="35202-..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Monthly Deals Target</Label>
                <Input
                  type="number"
                  min={0}
                  value={agentForm.monthly_target_deals}
                  onChange={(e) => setAgentForm((p) => ({ ...p, monthly_target_deals: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Monthly Rev Target</Label>
                <Input
                  type="number"
                  min={0}
                  value={agentForm.monthly_target_revenue}
                  onChange={(e) => setAgentForm((p) => ({ ...p, monthly_target_revenue: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Default Anime Avatar (if no DP uploaded)</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ANIME_AVATAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAgentForm((p) => ({ ...p, anime_avatar_id: opt.id }))}
                    className={`rounded-lg p-1 border transition ${
                      agentForm.anime_avatar_id === opt.id
                        ? "border-[#D85A30] ring-2 ring-[#D85A30]/30"
                        : "border-border"
                    }`}
                  >
                    <img src={opt.src} alt={opt.label} className="w-full aspect-square rounded object-cover" />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{editingAgent ? "Reset Password (Optional)" : "Login Password *"}</Label>
                <Input
                  type="password"
                  value={agentForm.password}
                  onChange={(e) => setAgentForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder={editingAgent ? "Leave blank to keep current" : "Min 6 characters"}
                  required={!editingAgent}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Commission %</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={agentForm.default_commission_pct}
                  onChange={(e) => setAgentForm((p) => ({ ...p, default_commission_pct: e.target.value }))}
                  placeholder="15"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input
                  value={agentForm.phone}
                  onChange={(e) => setAgentForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="0300-1234567"
                />
              </div>
              <div className="space-y-1.5">
                <Label>City / Area</Label>
                <Input
                  value={agentForm.city}
                  onChange={(e) => setAgentForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Lahore"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Payout Account (JazzCash / EasyPaisa / Bank IBAN)</Label>
              <Input
                value={agentForm.payout_account}
                onChange={(e) => setAgentForm((p) => ({ ...p, payout_account: e.target.value }))}
                placeholder="JazzCash 0300-1234567 · Bilal Ahmed"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Notes (Internal)</Label>
              <Input
                value={agentForm.notes}
                onChange={(e) => setAgentForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Optional territory or target notes"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAgentModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingAgent} className="bg-[#D85A30] hover:bg-[#C04B23] text-white">
                {savingAgent ? "Saving…" : editingAgent ? "Save Changes" : "Create Sales Agent"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* DIALOG 2: COMPLETE LEAD -> VERIFIED LICENSE + CLIENT + COMMISSION */}
      {/* ================================================================= */}
      <Dialog open={Boolean(completeTarget)} onOpenChange={(o) => !o && setCompleteTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BadgePercent className="h-5 w-5 text-emerald-600" />
              {completeMode === "complete"
                ? `Complete & Verify Lead (${completeTarget?.lead_code})`
                : `Update Commission (${completeTarget?.lead_code})`}
            </DialogTitle>
            <DialogDescription>
              Agent: <strong>{completeTarget?.agent_name}</strong> ({completeTarget?.agent_code}) · Key:{" "}
              <span className="font-mono">{completeTarget?.license_key}</span>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmCompleteLead} className="space-y-4">
            {completeMode === "complete" && (
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl border bg-muted/30 p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Client / Owner Name *</Label>
                  <Input
                    className="h-9 bg-background"
                    value={completeForm.client_name}
                    onChange={(e) => setCompleteForm((p) => ({ ...p, client_name: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Pharmacy Name (Clients List) *</Label>
                  <Input
                    className="h-9 bg-background"
                    value={completeForm.pharmacy_name}
                    onChange={(e) => setCompleteForm((p) => ({ ...p, pharmacy_name: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Phone</Label>
                  <Input
                    className="h-9 bg-background"
                    value={completeForm.phone}
                    onChange={(e) => setCompleteForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">City / Address</Label>
                  <Input
                    className="h-9 bg-background"
                    value={completeForm.city}
                    onChange={(e) => setCompleteForm((p) => ({ ...p, city: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {/* Deal Amount & Agent Commission % */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="font-semibold">Total Deal Amount (PKR) *</Label>
                <Input
                  type="number"
                  min={1}
                  step="any"
                  value={completeForm.deal_amount}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, deal_amount: e.target.value }))}
                  placeholder="e.g. 25000"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label className="font-semibold">Agent Commission % *</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={completeForm.commission_pct}
                  onChange={(e) => setCompleteForm((p) => ({ ...p, commission_pct: e.target.value }))}
                  placeholder="e.g. 15"
                  required
                />
              </div>
            </div>

            {/* Live Commission Preview */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 dark:border-emerald-800 px-4 py-3 flex items-center justify-between">
              <div className="text-xs text-emerald-900 dark:text-emerald-200">
                <div className="font-bold">Agent Commission Earned</div>
                <div>Visible instantly on {completeTarget?.agent_code}&apos;s mobile panel</div>
              </div>
              <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatPkr(liveCommissionPreview)}
              </div>
            </div>

            {completeMode === "complete" && (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Verified License Validity</Label>
                    <select
                      value={completeForm.plan}
                      onChange={(e) => setCompleteForm((p) => ({ ...p, plan: e.target.value as any }))}
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    >
                      <option value="365">1 Year (365 Days)</option>
                      <option value="180">6 Months (180 Days)</option>
                      <option value="30">1 Month (30 Days)</option>
                      <option value="lifetime">Lifetime (No Expiry)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>POS Terminals / Seats</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={completeForm.seats}
                      onChange={(e) => setCompleteForm((p) => ({ ...p, seats: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
                  <div className="font-semibold text-foreground">Automatic actions on confirmation:</div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Counts +1 Completed Lead &amp; credits {formatPkr(liveCommissionPreview)} to {completeTarget?.agent_code}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Shifts license into <strong>Verified Licenses</strong> (POS unlocks automatically with same key)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    Auto-adds <strong>{completeForm.pharmacy_name || "Client"}</strong> into the <strong>Clients</strong> section
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label>Admin Note (Optional)</Label>
              <Input
                value={completeForm.admin_notes}
                onChange={(e) => setCompleteForm((p) => ({ ...p, admin_notes: e.target.value }))}
                placeholder="Payment received via bank transfer, etc."
              />
            </div>

            {completeMode === "complete" && (
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sendCongratsEmailOnComplete}
                  onChange={(e) => setSendCongratsEmailOnComplete(e.target.checked)}
                  className="rounded border-border"
                />
                Send Congratulations Email via SMTP to agent (if email is configured)
              </label>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCompleteTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingLead} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {savingLead
                  ? "Saving…"
                  : completeMode === "complete"
                  ? "Confirm Lead & Shift to Verified"
                  : "Update Commission"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================================================================= */}
      {/* DIALOG 3: RECORD COMMISSION PAYOUT                                */}
      {/* ================================================================= */}
      <Dialog open={payoutModalOpen} onOpenChange={setPayoutModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Banknote className="h-5 w-5 text-emerald-600" /> Record Commission Payout
            </DialogTitle>
            <DialogDescription>
              Deducts from the Sales Agent&apos;s remaining commission balance and appears in their mobile hisab immediately.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayout} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Sales Agent *</Label>
              <select
                value={payoutForm.agent_user_id}
                onChange={(e) => {
                  const id = e.target.value;
                  const ag = agents.find((x) => x.id === id);
                  setPayoutForm((p) => ({
                    ...p,
                    agent_user_id: id,
                    amount: ag && ag.pending_commission > 0 ? String(ag.pending_commission) : p.amount,
                  }));
                }}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                required
              >
                <option value="">Select agent…</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.agent_code} · {a.name} (Due: {formatPkr(a.pending_commission)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount (PKR) *</Label>
                <Input
                  type="number"
                  min={1}
                  step="any"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="e.g. 5000"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <select
                  value={payoutForm.method}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, method: e.target.value }))}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  <option value="JazzCash">JazzCash</option>
                  <option value="EasyPaisa">EasyPaisa</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Reference / TID</Label>
                <Input
                  value={payoutForm.reference}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, reference: e.target.value }))}
                  placeholder="TID-123456"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date Paid</Label>
                <Input
                  type="date"
                  value={payoutForm.paid_at}
                  onChange={(e) => setPayoutForm((p) => ({ ...p, paid_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Notes (Optional)</Label>
              <Input
                value={payoutForm.notes}
                onChange={(e) => setPayoutForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Weekly commission settlement"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sendVoucherEmailOnPayout}
                onChange={(e) => setSendVoucherEmailOnPayout(e.target.checked)}
                className="rounded border-border"
              />
              Auto-generate official Voucher PDF &amp; email to agent
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayoutModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingPayout} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {savingPayout ? "Recording…" : "Save Payout & Issue Voucher"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Congratulations Celebration Popup (Admin Side) */}
      <LeadCongratsModal
        open={congratsOpen}
        data={congratsData}
        mode="admin"
        onClose={() => setCongratsOpen(false)}
        onEmailSent={() => {
          void loadAll();
          setCongratsData((prev) =>
            prev ? { ...prev, congrats_email_status: "sent" } : prev
          );
        }}
      />

      {/* Official Agent Commission Payout Voucher Modal */}
      <AgentPayoutVoucherModal
        open={Boolean(voucherPayoutId)}
        payoutId={voucherPayoutId}
        canEmail
        onClose={() => setVoucherPayoutId(null)}
        onEmailed={() => void loadAll()}
      />
    </div>
  );
}
