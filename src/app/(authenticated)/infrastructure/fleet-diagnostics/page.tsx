"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Monitor,
  RefreshCw,
  Search,
  ShieldAlert,
  Terminal,
  Trash2,
  Clock,
  HardDrive,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronUp,
  Eye,
  Mail,
  Settings2,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type RiskLevel = "healthy" | "warning" | "critical" | "suspicious";

interface Finding {
  code: string;
  severity: "critical" | "warning" | "suspicious";
  category: string;
  title: string;
  detail: string;
  recommended_action: string;
  pharmacy_name?: string;
  client_name?: string;
  license_id?: string;
  license_key?: string;
  machine_id?: string;
  role?: "main" | "client";
  terminal_number?: number | null;
  hostname?: string | null;
  app_version?: string;
  last_seen_at?: string | null;
}

interface TerminalRow {
  license_id: string;
  license_key: string;
  license_status: string;
  license_seats: number;
  client_id: string | null;
  client_name: string;
  client_phone: string | null;
  pharmacy_name: string;
  seat_id: string;
  machine_id: string;
  terminal_number: number | null;
  role: "main" | "client";
  hostname: string | null;
  app_version: string;
  platform: string;
  os_release: string | null;
  telemetry_connected: boolean;
  online: boolean;
  last_seen_at: string | null;
  server_clock_skew_sec: number;
  free_disk_mb: number | null;
  memory_mb: number | null;
  sync: any;
  backup: any;
  storage: any;
  performance: any;
  integrity: any;
  health_score: number;
  risk_level: RiskLevel;
  active_findings: Finding[];
  open_incidents_count: number;
  latest_log_request: {
    id: string;
    status: string;
    requested_at: string;
    uploaded_at: string | null;
    size_bytes: number;
    error_line_count: number;
  } | null;
}

interface IncidentRow {
  id: string;
  pharmacy_name: string | null;
  client_name: string | null;
  license_id: string;
  license_key: string;
  machine_id: string;
  terminal_number: number | null;
  role: "main" | "client";
  hostname: string | null;
  app_version: string;
  severity: "critical" | "error" | "warning";
  category: string;
  route: string | null;
  error_name: string;
  error_message: string;
  stack_trace: string | null;
  component_stack: string | null;
  breadcrumbs: Array<{ ts: string; type: string; message: string }>;
  exact_log_tail: string[];
  metadata: Record<string, any>;
  risk_code?: string | null;
  ai_diagnosis?: {
    analyzed_at: string;
    source: "ai" | "rules";
    model: string | null;
    summary: string;
    root_cause: string;
    fix_mode: "system_action" | "development_fix" | "manual_check";
    fix_label: string;
    steps: string[];
    suspected_area: string | null;
    safe_action: "pull_logs" | "resolve" | "none";
  } | null;
  alert_email?: {
    sent: boolean;
    sent_at: string | null;
    recipient: string | null;
    error: string | null;
    alert_count: number;
  } | null;
  occurrence_count: number;
  first_seen_at: string;
  last_seen_at: string;
  status: "open" | "acknowledged" | "resolved" | "ignored";
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
}

interface LogRequestRow {
  id: string;
  pharmacy_name: string | null;
  client_name: string | null;
  license_id: string;
  license_key: string;
  machine_id: string;
  terminal_number: number | null;
  role: "main" | "client";
  hostname: string | null;
  app_version: string | null;
  trigger: string;
  status: string;
  requested_by: string | null;
  reason: string | null;
  include_hours: number;
  include_prev_log: boolean;
  size_bytes: number;
  uncompressed_bytes: number;
  line_count: number;
  error_line_count: number;
  requested_at: string;
  uploaded_at: string | null;
  expires_at: string;
  failure_reason: string | null;
}

interface OverviewResponse {
  ok: boolean;
  generated_at: string;
  kpis: {
    total_terminals: number;
    telemetry_reporting_terminals: number;
    online_terminals: number;
    healthy_terminals: number;
    warning_terminals: number;
    critical_terminals: number;
    suspicious_terminals: number;
    open_incidents: number;
    crashes_24h: number;
    pending_log_requests: number;
    uploaded_log_bundles: number;
  };
  terminals: TerminalRow[];
  incidents: IncidentRow[];
  log_requests: LogRequestRow[];
  intelligence_findings: Finding[];
}

function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function fmtBytes(n: number): string {
  if (!n || n <= 0) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function riskBadgeClass(level: RiskLevel | string): string {
  switch (level) {
    case "critical":
      return "bg-red-100 text-red-800 border-red-300";
    case "suspicious":
      return "bg-purple-100 text-purple-800 border-purple-300";
    case "warning":
      return "bg-amber-100 text-amber-800 border-amber-300";
    default:
      return "bg-emerald-100 text-emerald-800 border-emerald-300";
  }
}

export default function FleetDiagnosticsPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<"all" | RiskLevel>("all");
  const [incidentStatusFilter, setIncidentStatusFilter] = useState<"active" | "resolved" | "all">("active");
  const [expandedIncidentId, setExpandedIncidentId] = useState<string | null>(null);
  const [busyPullKey, setBusyPullKey] = useState<string | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  // Critical Alert & AI Settings dialog
  const [alertSettingsOpen, setAlertSettingsOpen] = useState(false);
  const [alertSettingsLoading, setAlertSettingsLoading] = useState(false);
  const [alertSettingsSaving, setAlertSettingsSaving] = useState(false);
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(true);
  const [alertEmailEnabled, setAlertEmailEnabled] = useState(true);
  const [alertRecipientEmail, setAlertRecipientEmail] = useState("");
  const [alertCooldownMin, setAlertCooldownMin] = useState(60);
  const [alertAiEnabled, setAlertAiEnabled] = useState(true);

  // Pull logs options modal
  const [pullModalTarget, setPullModalTarget] = useState<{
    license_id: string;
    machine_id: string;
    pharmacy_name: string;
    seat_label: string;
  } | null>(null);
  const [pullHours, setPullHours] = useState<number>(24);
  const [pullIncludePrev, setPullIncludePrev] = useState<boolean>(true);
  const [pullReason, setPullReason] = useState<string>("");

  // Interactive Exact Log Viewer Dialog
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerData, setViewerData] = useState<{
    request: LogRequestRow;
    download_url: string | null;
    bundle: {
      mainLogLines?: string[];
      prevLogLines?: string[];
      snapshot?: Record<string, any>;
      generatedAt?: string;
      appVersion?: string;
    };
  } | null>(null);
  const [viewerTab, setViewerTab] = useState<"main" | "prev" | "snapshot">("main");
  const [viewerLevel, setViewerLevel] = useState<"ALL" | "FATAL" | "ERROR" | "WARN" | "INFO">("ALL");
  const [viewerSearch, setViewerSearch] = useState("");

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch("/api/admin/diagnostics/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to load diagnostics overview");
      }
      setData(json);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load Fleet Diagnostics");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Auto-refresh every 5s while any remote log pull is pending/uploading so completed logs appear immediately
  useEffect(() => {
    const hasActivePull = Boolean(
      data?.log_requests?.some((r) => r.status === "pending" || r.status === "uploading") ||
        (data?.kpis?.pending_log_requests ?? 0) > 0
    );
    if (!hasActivePull) return;
    const timer = setInterval(() => {
      void loadOverview(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [data?.log_requests, data?.kpis?.pending_log_requests, loadOverview]);

  const requestRemoteLogs = async (
    target: { license_id: string; machine_id: string; pharmacy_name: string; seat_label: string },
    opts?: { include_hours?: number; include_prev_log?: boolean; reason?: string }
  ) => {
    const key = `${target.license_id}::${target.machine_id}`;
    setBusyPullKey(key);
    try {
      const res = await fetch("/api/admin/diagnostics/logs/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          license_id: target.license_id,
          machine_id: target.machine_id,
          include_hours: opts?.include_hours ?? 24,
          include_prev_log: opts?.include_prev_log ?? true,
          reason: opts?.reason || `Remote diagnostics pull for ${target.pharmacy_name} (${target.seat_label})`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not create log request");
      }
      toast.success(
        json.reused
          ? `Log pull already queued for ${target.pharmacy_name} (${target.seat_label})`
          : `Remote log pull queued for ${target.pharmacy_name} (${target.seat_label}). POS will upload automatically on next check-in (or instantly via Settings → Send Logs).`
      );
      setPullModalTarget(null);
      setPullReason("");
      await loadOverview(true);
    } catch (e: any) {
      toast.error(e?.message || "Failed to request remote logs");
    } finally {
      setBusyPullKey(null);
    }
  };

  const updateIncidentStatus = async (
    id: string,
    status: "open" | "acknowledged" | "resolved" | "ignored"
  ) => {
    try {
      const res = await fetch(`/api/admin/diagnostics/incidents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Update failed");
      toast.success(`Incident marked as ${status}`);
      await loadOverview(true);
    } catch (e: any) {
      toast.error(e?.message || "Failed to update incident");
    }
  };

  const analyzeIncidentWithAi = async (id: string) => {
    setAnalyzingId(id);
    setExpandedIncidentId(id);
    try {
      const res = await fetch(`/api/admin/diagnostics/incidents/${id}/analyze`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "AI diagnosis failed");
      toast.success(
        json.ai_diagnosis?.source === "ai"
          ? `AI diagnosis ready (${json.ai_diagnosis.model})`
          : "Smart rule diagnosis ready (AI key fallback)"
      );
      await loadOverview(true);
    } catch (e: any) {
      toast.error(e?.message || "Failed to analyze incident");
    } finally {
      setAnalyzingId(null);
    }
  };

  const openAlertSettings = async () => {
    setAlertSettingsOpen(true);
    setAlertSettingsLoading(true);
    try {
      const res = await fetch("/api/admin/diagnostics/settings", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Failed to load alert settings");
      setSmtpConfigured(Boolean(json.smtp_configured));
      setAlertEmailEnabled(Boolean(json.settings?.email_enabled));
      setAlertRecipientEmail(String(json.settings?.recipient_email || ""));
      setAlertCooldownMin(Number(json.settings?.cooldown_minutes || 60));
      setAlertAiEnabled(Boolean(json.settings?.ai_analysis_enabled));
    } catch (e: any) {
      toast.error(e?.message || "Could not load alert settings");
    } finally {
      setAlertSettingsLoading(false);
    }
  };

  const saveAlertSettings = async () => {
    setAlertSettingsSaving(true);
    try {
      const res = await fetch("/api/admin/diagnostics/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email_enabled: alertEmailEnabled,
          recipient_email: alertRecipientEmail.trim(),
          cooldown_minutes: alertCooldownMin,
          ai_analysis_enabled: alertAiEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Failed to save settings");
      setAlertRecipientEmail(json.settings.recipient_email);
      setAlertCooldownMin(json.settings.cooldown_minutes);
      toast.success("Critical alert & AI settings saved");
    } catch (e: any) {
      toast.error(e?.message || "Failed to save settings");
    } finally {
      setAlertSettingsSaving(false);
    }
  };

  const sendTestAlertEmail = async () => {
    setTestEmailSending(true);
    try {
      const res = await fetch("/api/admin/diagnostics/settings/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_email: alertRecipientEmail.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Test email failed");
      toast.success(
        `Test alert email sent to ${json.sent_to} (${json.ai_source === "ai" ? "AI diagnosis" : "rules fallback"})`
      );
    } catch (e: any) {
      toast.error(e?.message || "SMTP test failed");
    } finally {
      setTestEmailSending(false);
    }
  };

  const openLogViewer = async (requestId: string) => {
    setViewerOpen(true);
    setViewerLoading(true);
    setViewerData(null);
    setViewerTab("main");
    setViewerLevel("ALL");
    setViewerSearch("");
    try {
      const res = await fetch(`/api/admin/diagnostics/logs/${requestId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Failed to load log bundle");
      }
      setViewerData(json);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load exact logs");
      setViewerOpen(false);
    } finally {
      setViewerLoading(false);
    }
  };

  const deleteLogRequest = async (requestId: string) => {
    try {
      const res = await fetch(`/api/admin/diagnostics/logs/${requestId}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Delete failed");
      toast.success("Diagnostic log request removed");
      await loadOverview(true);
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove request");
    }
  };

  const filteredTerminals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.terminals || []).filter((t) => {
      if (riskFilter !== "all" && t.risk_level !== riskFilter) return false;
      if (!q) return true;
      return (
        t.pharmacy_name.toLowerCase().includes(q) ||
        t.client_name.toLowerCase().includes(q) ||
        t.license_key.toLowerCase().includes(q) ||
        (t.hostname || "").toLowerCase().includes(q) ||
        t.app_version.toLowerCase().includes(q)
      );
    });
  }, [data?.terminals, search, riskFilter]);

  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.incidents || []).filter((inc) => {
      if (incidentStatusFilter === "active" && !["open", "acknowledged"].includes(inc.status)) {
        return false;
      }
      if (incidentStatusFilter === "resolved" && !["resolved", "ignored"].includes(inc.status)) {
        return false;
      }
      if (!q) return true;
      return (
        (inc.pharmacy_name || "").toLowerCase().includes(q) ||
        (inc.client_name || "").toLowerCase().includes(q) ||
        inc.error_message.toLowerCase().includes(q) ||
        inc.category.toLowerCase().includes(q) ||
        (inc.route || "").toLowerCase().includes(q) ||
        inc.app_version.toLowerCase().includes(q)
      );
    });
  }, [data?.incidents, search, incidentStatusFilter]);

  const filteredLogLines = useMemo(() => {
    if (!viewerData?.bundle) return [];
    const lines =
      viewerTab === "prev"
        ? viewerData.bundle.prevLogLines || []
        : viewerData.bundle.mainLogLines || [];
    const q = viewerSearch.trim().toLowerCase();
    return lines
      .map((text, idx) => ({ lineNo: idx + 1, text }))
      .filter(({ text }) => {
        if (viewerLevel !== "ALL" && !text.includes(`[${viewerLevel}]`)) {
          return false;
        }
        if (q && !text.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [viewerData, viewerTab, viewerLevel, viewerSearch]);

  const copyText = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt).then(
      () => toast.success(`${label} copied`),
      () => toast.error("Copy failed")
    );
  };

  const downloadPlainLog = () => {
    if (!viewerData) return;
    const text = filteredLogLines.map((l) => l.text).join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(viewerData.request.pharmacy_name || "pos").replace(/[^a-zA-Z0-9_-]+/g, "-")}-${viewerData.request.role}-${viewerTab}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-6 w-6 text-orange-600" />
            Fleet Diagnostics, Crash Radar &amp; Remote Logs
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Real-time crash monitoring, multi-seat health intelligence, suspicious activity radar, and on-demand exact POS log pull (R2 backed, 0 DB bloat).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pharmacy, PC, error..."
              className="pl-8 h-9"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void openAlertSettings()}
          >
            <Settings2 className="h-4 w-4 mr-1.5" />
            Alert &amp; AI Settings
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadOverview(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        <Card>
          <CardHeader className="pb-1.5 pt-4 px-4">
            <CardDescription className="text-xs">Fleet Terminals</CardDescription>
            <CardTitle className="text-2xl">{kpis?.total_terminals ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-xs text-muted-foreground">
            {kpis?.online_terminals ?? 0} online · {kpis?.telemetry_reporting_terminals ?? 0} reporting telemetry
          </CardContent>
        </Card>
        <Card className={kpis && kpis.critical_terminals > 0 ? "border-red-300 bg-red-50/40" : ""}>
          <CardHeader className="pb-1.5 pt-4 px-4">
            <CardDescription className="text-xs flex items-center gap-1 text-red-700">
              <AlertOctagon className="h-3.5 w-3.5" /> Critical Seats
            </CardDescription>
            <CardTitle className="text-2xl text-red-700">{kpis?.critical_terminals ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-xs text-muted-foreground">
            {kpis?.warning_terminals ?? 0} warning · {kpis?.healthy_terminals ?? 0} healthy
          </CardContent>
        </Card>
        <Card className={kpis && kpis.open_incidents > 0 ? "border-orange-300 bg-orange-50/40" : ""}>
          <CardHeader className="pb-1.5 pt-4 px-4">
            <CardDescription className="text-xs flex items-center gap-1 text-orange-700">
              <Bug className="h-3.5 w-3.5" /> Open Crashes / Errors
            </CardDescription>
            <CardTitle className="text-2xl text-orange-700">{kpis?.open_incidents ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-xs text-muted-foreground">
            {kpis?.crashes_24h ?? 0} crash hit(s) in last 24h
          </CardContent>
        </Card>
        <Card className={kpis && kpis.suspicious_terminals > 0 ? "border-purple-300 bg-purple-50/40" : ""}>
          <CardHeader className="pb-1.5 pt-4 px-4">
            <CardDescription className="text-xs flex items-center gap-1 text-purple-700">
              <ShieldAlert className="h-3.5 w-3.5" /> Suspicious Signals
            </CardDescription>
            <CardTitle className="text-2xl text-purple-700">{kpis?.suspicious_terminals ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-xs text-muted-foreground">
            Overrides, stock loss, clock skew
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1.5 pt-4 px-4">
            <CardDescription className="text-xs flex items-center gap-1">
              <Terminal className="h-3.5 w-3.5" /> Remote Log Bundles
            </CardDescription>
            <CardTitle className="text-2xl">{kpis?.uploaded_log_bundles ?? "—"}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-xs text-muted-foreground">
            {kpis?.pending_log_requests ?? 0} pending pull(s) · 14d R2 auto-clean
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="fleet" className="space-y-4">
        <TabsList>
          <TabsTrigger value="fleet">
            Fleet Health ({filteredTerminals.length})
          </TabsTrigger>
          <TabsTrigger value="crashes">
            Crash &amp; Error Radar ({kpis?.open_incidents ?? 0})
          </TabsTrigger>
          <TabsTrigger value="intelligence">
            Intelligence &amp; Suspicious ({data?.intelligence_findings.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="logs">
            Remote Log Vault ({data?.log_requests.length ?? 0})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: FLEET HEALTH & TERMINALS */}
        <TabsContent value="fleet" className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "critical", "suspicious", "warning", "healthy"] as const).map((lvl) => (
              <Button
                key={lvl}
                size="sm"
                variant={riskFilter === lvl ? "default" : "outline"}
                onClick={() => setRiskFilter(lvl)}
                className="h-8 capitalize"
              >
                {lvl}
              </Button>
            ))}
          </div>

          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Pharmacy &amp; Seat</th>
                    <th className="py-2.5 px-3 text-left">Version &amp; Status</th>
                    <th className="py-2.5 px-3 text-left">Health</th>
                    <th className="py-2.5 px-3 text-left">Sync / Backup / Speed</th>
                    <th className="py-2.5 px-3 text-left">Active Findings</th>
                    <th className="py-2.5 px-4 text-right">Remote Logs</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {loading && !data ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        Loading fleet telemetry...
                      </td>
                    </tr>
                  ) : filteredTerminals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-muted-foreground">
                        No terminals match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTerminals.map((t) => {
                      const pullKey = `${t.license_id}::${t.machine_id}`;
                      const seatLabel = `${t.role === "client" ? "Client" : "Main"} #${t.terminal_number ?? (t.role === "client" ? 2 : 1)}`;
                      return (
                        <tr key={pullKey} className="hover:bg-muted/30 align-top">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-foreground">{t.pharmacy_name}</div>
                            <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5 mt-0.5">
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                <Monitor className="h-2.5 w-2.5 mr-1" />
                                {t.platform === "android" ? `Mobile · ${seatLabel}` : seatLabel}
                              </Badge>
                              {t.hostname && <span className="font-mono">{t.hostname}</span>}
                              <span className="font-mono opacity-75">· {t.license_key}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-semibold">v{t.app_version}</span>
                              {t.online ? (
                                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                                  <Wifi className="h-3 w-3" /> Online
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                  <WifiOff className="h-3 w-3" /> {fmtRelative(t.last_seen_at)}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {t.telemetry_connected ? "Telemetry active" : "Awaiting v1.8.9+ heartbeat"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className={`capitalize text-[11px] ${riskBadgeClass(t.risk_level)}`}>
                                {t.risk_level}
                              </Badge>
                              <span className="font-mono text-xs font-bold">{t.health_score}/100</span>
                            </div>
                            {t.free_disk_mb !== null && (
                              <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                                <HardDrive className="h-3 w-3" />
                                {t.free_disk_mb >= 1024
                                  ? `${(t.free_disk_mb / 1024).toFixed(1)} GB free`
                                  : `${t.free_disk_mb} MB free`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs space-y-1">
                            {t.telemetry_connected ? (
                              <>
                                <div>
                                  <span className="text-muted-foreground">Sync: </span>
                                  <span className="font-medium">
                                    {t.sync?.mode || "standalone"}
                                    {t.sync?.pending_count > 0 ? ` (${t.sync.pending_count} pending)` : ""}
                                    {t.sync?.review_count > 0 ? ` · ${t.sync.review_count} conflict` : ""}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Checkout: </span>
                                  <span className="font-mono">
                                    {t.performance?.avg_checkout_ms != null
                                      ? `${t.performance.avg_checkout_ms}ms avg`
                                      : "—"}
                                  </span>
                                  {t.performance?.failed_print_count > 0 && (
                                    <span className="text-red-600 ml-1">
                                      ({t.performance.failed_print_count} print err)
                                    </span>
                                  )}
                                </div>
                                {t.role === "main" && (
                                  <div>
                                    <span className="text-muted-foreground">Backup: </span>
                                    <span>
                                      {t.backup?.last_cloud_backup_at
                                        ? `Cloud ${fmtRelative(t.backup.last_cloud_backup_at)}`
                                        : t.backup?.last_local_backup_at
                                          ? `Local ${fmtRelative(t.backup.last_local_backup_at)}`
                                          : t.backup?.local_status || "—"}
                                    </span>
                                  </div>
                                )}
                              </>
                            ) : (
                              <span className="text-muted-foreground italic">
                                Will populate automatically after hot update
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 max-w-xs">
                            {t.active_findings.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" /> All checks passed
                              </span>
                            ) : (
                              <div className="space-y-1">
                                {t.active_findings.slice(0, 3).map((f, idx) => (
                                  <div key={`${f.code}-${idx}`} className="text-xs leading-snug">
                                    <span
                                      className={`font-semibold ${
                                        f.severity === "critical"
                                          ? "text-red-700"
                                          : f.severity === "suspicious"
                                            ? "text-purple-700"
                                            : "text-amber-700"
                                      }`}
                                    >
                                      • {f.title}
                                    </span>
                                  </div>
                                ))}
                                {t.active_findings.length > 3 && (
                                  <div className="text-[11px] text-muted-foreground">
                                    +{t.active_findings.length - 3} more in Intelligence tab
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-y-1.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {t.latest_log_request?.status === "uploaded" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 text-xs"
                                  onClick={() => void openLogViewer(t.latest_log_request!.id)}
                                >
                                  <Eye className="h-3.5 w-3.5 mr-1" />
                                  View Logs
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant={t.risk_level === "critical" ? "destructive" : "default"}
                                className="h-7 text-xs"
                                disabled={busyPullKey === pullKey}
                                onClick={() => {
                                  setPullModalTarget({
                                    license_id: t.license_id,
                                    machine_id: t.machine_id,
                                    pharmacy_name: t.pharmacy_name,
                                    seat_label: seatLabel,
                                  });
                                  setPullHours(24);
                                  setPullIncludePrev(true);
                                  setPullReason("");
                                }}
                              >
                                <Terminal className="h-3.5 w-3.5 mr-1" />
                                {t.latest_log_request?.status === "pending" ? "Queued…" : "Pull Logs"}
                              </Button>
                            </div>
                            {t.latest_log_request && (
                              <div className="text-[10px] text-muted-foreground">
                                Last pull: {t.latest_log_request.status} ({fmtRelative(t.latest_log_request.uploaded_at || t.latest_log_request.requested_at)})
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CRASH & ERROR RADAR */}
        <TabsContent value="crashes" className="space-y-3">
          <div className="flex items-center gap-2">
            {(["active", "resolved", "all"] as const).map((st) => (
              <Button
                key={st}
                size="sm"
                variant={incidentStatusFilter === st ? "default" : "outline"}
                onClick={() => setIncidentStatusFilter(st)}
                className="h-8 capitalize"
              >
                {st}
              </Button>
            ))}
          </div>

          {filteredIncidents.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
                No crashes or incidents in this filter.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredIncidents.map((inc) => {
                const expanded = expandedIncidentId === inc.id;
                const seatLabel = `${inc.role === "client" ? "Client" : "Main"} #${inc.terminal_number ?? (inc.role === "client" ? 2 : 1)}`;
                return (
                  <Card
                    key={inc.id}
                    className={
                      inc.severity === "critical" && inc.status === "open"
                        ? "border-red-300"
                        : undefined
                    }
                  >
                    <CardHeader className="py-3.5 px-4">
                      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="outline"
                              className={
                                inc.severity === "critical"
                                  ? "bg-red-100 text-red-800 border-red-300"
                                  : inc.severity === "error"
                                    ? "bg-orange-100 text-orange-800 border-orange-300"
                                    : "bg-amber-100 text-amber-800 border-amber-300"
                              }
                            >
                              {inc.severity.toUpperCase()} · {inc.category}
                            </Badge>
                            <span className="font-semibold text-sm">
                              {inc.pharmacy_name || inc.client_name || inc.license_key}
                            </span>
                            <Badge variant="secondary" className="text-[11px]">
                              {seatLabel} · v{inc.app_version}
                            </Badge>
                            {inc.route && (
                              <Badge variant="outline" className="font-mono text-[11px]">
                                Screen: {inc.route}
                              </Badge>
                            )}
                            <Badge variant="outline" className="font-mono text-[11px]">
                              ×{inc.occurrence_count}
                            </Badge>
                            {inc.risk_code && (
                              <Badge variant="outline" className="font-mono text-[10px] bg-slate-100 text-slate-800 border-slate-300">
                                {inc.risk_code}
                              </Badge>
                            )}
                            {inc.alert_email?.sent && (
                              <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 gap-1">
                                <Mail className="h-3 w-3" /> Email Sent
                              </Badge>
                            )}
                            {inc.ai_diagnosis && (
                              <Badge
                                variant="outline"
                                className={
                                  inc.ai_diagnosis.fix_mode === "development_fix"
                                    ? "text-[10px] bg-red-50 text-red-700 border-red-200"
                                    : inc.ai_diagnosis.fix_mode === "system_action"
                                      ? "text-[10px] bg-blue-50 text-blue-700 border-blue-200"
                                      : "text-[10px] bg-amber-50 text-amber-800 border-amber-200"
                                }
                              >
                                <Sparkles className="h-3 w-3 mr-1" />
                                {inc.ai_diagnosis.fix_mode === "development_fix"
                                  ? "DEV FIX"
                                  : inc.ai_diagnosis.fix_mode === "system_action"
                                    ? "SYSTEM FIX"
                                    : "CHECK"}
                              </Badge>
                            )}
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {fmtRelative(inc.last_seen_at)}
                            </span>
                          </div>
                          <div className="font-mono text-xs text-red-700 bg-red-50/70 border border-red-200/80 rounded px-2.5 py-1.5 break-all">
                            <span className="font-bold">{inc.error_name}: </span>
                            {inc.error_message}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs border-orange-300 text-orange-700 hover:bg-orange-50"
                            disabled={analyzingId === inc.id}
                            onClick={() => void analyzeIncidentWithAi(inc.id)}
                          >
                            <Sparkles className={`h-3.5 w-3.5 mr-1 ${analyzingId === inc.id ? "animate-spin" : ""}`} />
                            {analyzingId === inc.id ? "Analyzing..." : inc.ai_diagnosis ? "Re-analyze" : "AI Diagnose"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() =>
                              setExpandedIncidentId(expanded ? null : inc.id)
                            }
                          >
                            {expanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5 mr-1" /> Hide Exact Logs
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5 mr-1" /> Inspect Stack &amp; Logs
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() =>
                              void requestRemoteLogs({
                                license_id: inc.license_id,
                                machine_id: inc.machine_id,
                                pharmacy_name: inc.pharmacy_name || inc.license_key,
                                seat_label: seatLabel,
                              })
                            }
                          >
                            <Terminal className="h-3.5 w-3.5 mr-1" /> Pull Full Logs
                          </Button>
                          {inc.status !== "resolved" ? (
                            <Button
                              size="sm"
                              variant="default"
                              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700"
                              onClick={() => void updateIncidentStatus(inc.id, "resolved")}
                            >
                              Resolve
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => void updateIncidentStatus(inc.id, "open")}
                            >
                              Reopen
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    {expanded && (
                      <CardContent className="pt-0 px-4 pb-4 space-y-3 border-t bg-muted/20">
                        {/* AI Diagnosis & Fix Plan */}
                        {inc.ai_diagnosis && (
                          <div
                            className={`mt-3 rounded-lg border p-3.5 space-y-2 text-xs ${
                              inc.ai_diagnosis.fix_mode === "development_fix"
                                ? "bg-red-50/70 border-red-200"
                                : inc.ai_diagnosis.fix_mode === "system_action"
                                  ? "bg-blue-50/70 border-blue-200"
                                  : "bg-amber-50/70 border-amber-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold text-foreground">
                                <Sparkles className="h-4 w-4 text-orange-600" />
                                <span>
                                  {inc.ai_diagnosis.source === "ai" ? "AI Diagnosis" : "Smart Rule Diagnosis"}:{" "}
                                  {inc.ai_diagnosis.summary}
                                </span>
                              </div>
                              <Badge
                                variant="outline"
                                className={
                                  inc.ai_diagnosis.fix_mode === "development_fix"
                                    ? "bg-red-100 text-red-800 border-red-300"
                                    : inc.ai_diagnosis.fix_mode === "system_action"
                                      ? "bg-blue-100 text-blue-800 border-blue-300"
                                      : "bg-amber-100 text-amber-800 border-amber-300"
                                }
                              >
                                {inc.ai_diagnosis.fix_mode === "development_fix"
                                  ? "Development Fix Required"
                                  : inc.ai_diagnosis.fix_mode === "system_action"
                                    ? "System Fixable"
                                    : "Manual Review"}
                              </Badge>
                            </div>
                            <p className="text-foreground leading-relaxed">{inc.ai_diagnosis.root_cause}</p>
                            {inc.ai_diagnosis.suspected_area && (
                              <div className="text-[11px] text-muted-foreground">
                                Suspected Area:{" "}
                                <code className="bg-background border rounded px-1.5 py-0.5 text-foreground">
                                  {inc.ai_diagnosis.suspected_area}
                                </code>
                                {inc.ai_diagnosis.model && (
                                  <span className="ml-2 font-mono">· {inc.ai_diagnosis.model}</span>
                                )}
                              </div>
                            )}
                            {inc.ai_diagnosis.steps?.length > 0 && (
                              <ol className="list-decimal pl-5 space-y-1 text-foreground">
                                {inc.ai_diagnosis.steps.map((step, i) => (
                                  <li key={i}>{step}</li>
                                ))}
                              </ol>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {inc.ai_diagnosis.safe_action === "pull_logs" && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    void requestRemoteLogs({
                                      license_id: inc.license_id,
                                      machine_id: inc.machine_id,
                                      pharmacy_name: inc.pharmacy_name || inc.license_key,
                                      seat_label: seatLabel,
                                    })
                                  }
                                >
                                  <Terminal className="h-3.5 w-3.5 mr-1" />
                                  {inc.ai_diagnosis.fix_label || "Pull Full Logs"}
                                </Button>
                              )}
                              {inc.alert_email?.sent_at && (
                                <span className="text-[11px] text-muted-foreground">
                                  Alert emailed to {inc.alert_email.recipient} ({fmtRelative(inc.alert_email.sent_at)})
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                        <div className="grid gap-3 md:grid-cols-2 pt-3">
                          {/* Exact Stack Trace */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold uppercase text-muted-foreground">
                                Exact Stack Trace
                              </span>
                              {inc.stack_trace && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 text-[11px]"
                                  onClick={() => copyText(inc.stack_trace!, "Stack trace")}
                                >
                                  <Copy className="h-3 w-3 mr-1" /> Copy
                                </Button>
                              )}
                            </div>
                            <pre className="text-[11px] font-mono bg-zinc-950 text-zinc-100 p-3 rounded-md overflow-x-auto max-h-56 whitespace-pre-wrap break-all">
                              {inc.stack_trace || "No JS stack trace attached."}
                            </pre>
                          </div>

                          {/* Breadcrumbs */}
                          <div className="space-y-1">
                            <span className="text-xs font-semibold uppercase text-muted-foreground">
                              Last User Actions Before Error ({inc.breadcrumbs?.length || 0})
                            </span>
                            <div className="bg-background border rounded-md p-2.5 max-h-56 overflow-y-auto space-y-1 text-xs font-mono">
                              {inc.breadcrumbs && inc.breadcrumbs.length > 0 ? (
                                inc.breadcrumbs.map((b, i) => (
                                  <div key={i} className="flex gap-2">
                                    <span className="text-muted-foreground shrink-0">
                                      {b.ts.slice(11, 19)}
                                    </span>
                                    <span className="text-orange-700 font-semibold shrink-0">
                                      [{b.type}]
                                    </span>
                                    <span className="break-all">{b.message}</span>
                                  </div>
                                ))
                              ) : (
                                <span className="text-muted-foreground">No breadcrumbs recorded.</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Exact main.log tail lines captured at crash time */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold uppercase text-muted-foreground">
                              Exact main.log Lines Captured at Incident Time ({inc.exact_log_tail?.length || 0} lines)
                            </span>
                            {inc.exact_log_tail?.length > 0 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-[11px]"
                                onClick={() =>
                                  copyText(inc.exact_log_tail.join("\n"), "Exact log lines")
                                }
                              >
                                <Copy className="h-3 w-3 mr-1" /> Copy Logs
                              </Button>
                            )}
                          </div>
                          <pre className="text-[11px] font-mono bg-zinc-950 text-emerald-200 p-3 rounded-md overflow-x-auto max-h-64 whitespace-pre-wrap break-all">
                            {inc.exact_log_tail && inc.exact_log_tail.length > 0
                              ? inc.exact_log_tail.join("\n")
                              : "No main.log lines attached to this incident — click 'Pull Full Logs' to fetch full history."}
                          </pre>
                        </div>

                        {inc.component_stack && (
                          <div className="space-y-1">
                            <span className="text-xs font-semibold uppercase text-muted-foreground">
                              React Component Stack
                            </span>
                            <pre className="text-[11px] font-mono bg-zinc-900 text-zinc-200 p-2.5 rounded-md overflow-x-auto max-h-40 whitespace-pre-wrap">
                              {inc.component_stack}
                            </pre>
                          </div>
                        )}
                      </CardContent>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: INTELLIGENCE & SUSPICIOUS ACTIVITY */}
        <TabsContent value="intelligence" className="space-y-3">
          {!data || data.intelligence_findings.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto mb-2" />
                Zero anomalies or suspicious activity flags detected across the fleet.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.intelligence_findings.map((f, idx) => {
                const seatLabel = `${f.role === "client" ? "Client" : "Main"} #${f.terminal_number ?? (f.role === "client" ? 2 : 1)}`;
                return (
                  <Card
                    key={`${f.license_id}-${f.machine_id}-${f.code}-${idx}`}
                    className={
                      f.severity === "critical"
                        ? "border-red-300"
                        : f.severity === "suspicious"
                          ? "border-purple-300"
                          : "border-amber-300"
                    }
                  >
                    <CardHeader className="pb-2 pt-4 px-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge variant="outline" className={`text-[10px] uppercase ${riskBadgeClass(f.severity)}`}>
                              {f.severity} · {f.category}
                            </Badge>
                            <span className="font-semibold text-sm">{f.pharmacy_name}</span>
                            <Badge variant="secondary" className="text-[10px]">
                              {seatLabel} · v{f.app_version}
                            </Badge>
                          </div>
                          <CardTitle className="text-base">{f.title}</CardTitle>
                        </div>
                        {f.license_id && f.machine_id && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs shrink-0"
                            onClick={() =>
                              void requestRemoteLogs({
                                license_id: f.license_id!,
                                machine_id: f.machine_id!,
                                pharmacy_name: f.pharmacy_name || "Pharmacy",
                                seat_label: seatLabel,
                              })
                            }
                          >
                            <Terminal className="h-3.5 w-3.5 mr-1" /> Pull Logs
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="px-4 pb-4 space-y-2 text-xs">
                      <p className="text-foreground">{f.detail}</p>
                      <div className="rounded bg-muted/60 px-2.5 py-1.5 text-muted-foreground">
                        <span className="font-semibold text-foreground">Recommended Fix: </span>
                        {f.recommended_action}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 4: REMOTE LOG VAULT */}
        <TabsContent value="logs">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Pharmacy &amp; Seat</th>
                    <th className="py-2.5 px-3 text-left">Status &amp; Trigger</th>
                    <th className="py-2.5 px-3 text-left">Scope &amp; Stats</th>
                    <th className="py-2.5 px-3 text-left">Requested / Uploaded</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {!data || data.log_requests.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-muted-foreground">
                        No remote log bundles yet. Click &ldquo;Pull Logs&rdquo; on any terminal in Fleet Health.
                      </td>
                    </tr>
                  ) : (
                    data.log_requests.map((lr) => {
                      const seatLabel = `${lr.role === "client" ? "Client" : "Main"} #${lr.terminal_number ?? (lr.role === "client" ? 2 : 1)}`;
                      return (
                        <tr key={lr.id} className="hover:bg-muted/30">
                          <td className="py-3 px-4">
                            <div className="font-semibold">{lr.pharmacy_name || lr.client_name || lr.license_key}</div>
                            <div className="text-xs text-muted-foreground">
                              {seatLabel} {lr.hostname ? `· ${lr.hostname}` : ""} {lr.app_version ? `· v${lr.app_version}` : ""}
                            </div>
                            {lr.reason && (
                              <div className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-xs">
                                {lr.reason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <Badge
                              variant="outline"
                              className={
                                lr.status === "uploaded"
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                  : lr.status === "pending" || lr.status === "uploading"
                                    ? "bg-blue-100 text-blue-800 border-blue-300"
                                    : lr.status === "failed"
                                      ? "bg-red-100 text-red-800 border-red-300"
                                      : "bg-zinc-100 text-zinc-700"
                              }
                            >
                              {lr.status}
                            </Badge>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {lr.trigger === "pos_manual"
                                ? "Sent by POS user"
                                : `Requested by ${lr.requested_by || "Admin"}`}
                            </div>
                            {lr.failure_reason && (
                              <div className="text-[11px] text-red-600 mt-0.5">{lr.failure_reason}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs">
                            <div>
                              {lr.include_hours === 0 ? "Full log" : `Last ${lr.include_hours}h`}
                              {lr.include_prev_log ? " + prev" : ""}
                            </div>
                            {lr.status === "uploaded" && (
                              <div className="text-muted-foreground font-mono mt-0.5">
                                {fmtBytes(lr.size_bytes)} gz · {lr.line_count.toLocaleString()} lines
                                {lr.error_line_count > 0 && (
                                  <span className="text-red-600 font-semibold ml-1">
                                    ({lr.error_line_count} err)
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-muted-foreground">
                            <div>Req: {fmtRelative(lr.requested_at)}</div>
                            {lr.uploaded_at && <div>Up: {fmtRelative(lr.uploaded_at)}</div>}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {lr.status === "uploaded" && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="h-7 text-xs"
                                  onClick={() => void openLogViewer(lr.id)}
                                >
                                  <FileText className="h-3.5 w-3.5 mr-1" /> Open Exact Logs
                                </Button>
                              )}
                              {["pending", "uploaded"].includes(lr.status) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-red-600"
                                  title={lr.status === "pending" ? "Cancel request" : "Delete from R2"}
                                  onClick={() => void deleteLogRequest(lr.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Pull Logs Options Dialog */}
      <Dialog
        open={Boolean(pullModalTarget)}
        onOpenChange={(open) => {
          if (!open) setPullModalTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pull Exact Diagnostic Logs</DialogTitle>
            <DialogDescription>
              {pullModalTarget?.pharmacy_name} — {pullModalTarget?.seat_label}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Log Time Window</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Last 24 Hours", val: 24 },
                  { label: "Last 72 Hours", val: 72 },
                  { label: "Full Log File", val: 0 },
                ].map((opt) => (
                  <Button
                    key={opt.val}
                    type="button"
                    size="sm"
                    variant={pullHours === opt.val ? "default" : "outline"}
                    onClick={() => setPullHours(opt.val)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={pullIncludePrev}
                onChange={(e) => setPullIncludePrev(e.target.checked)}
              />
              Also include previous rotated log (<code>main.log.1</code>) if present
            </label>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Reason / Support Note (optional)</label>
              <Input
                value={pullReason}
                onChange={(e) => setPullReason(e.target.value)}
                placeholder="e.g. Investigating billing crash on Client PC"
              />
            </div>
            <div className="rounded-md bg-muted/60 p-2.5 text-xs text-muted-foreground">
              The terminal automatically checks for log pull commands every <strong>~12–30 seconds</strong> while online (or instantly on reconnect) and uploads its full secret-redacted logs directly to R2. This view auto-refreshes every 5 seconds while a pull is pending.
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPullModalTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!pullModalTarget || busyPullKey !== null}
                onClick={() => {
                  if (pullModalTarget) {
                    void requestRemoteLogs(pullModalTarget, {
                      include_hours: pullHours,
                      include_prev_log: pullIncludePrev,
                      reason: pullReason,
                    });
                  }
                }}
              >
                Queue Log Pull
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Interactive Exact Log Viewer Dialog */}
      <Dialog open={viewerOpen} onOpenChange={setViewerOpen}>
        <DialogContent className="max-w-5xl h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Terminal className="h-5 w-5 text-orange-600" />
              Exact POS Diagnostic Logs — {viewerData?.request.pharmacy_name || "Loading..."}
            </DialogTitle>
            <DialogDescription>
              {viewerData
                ? `${viewerData.request.role === "client" ? "Client" : "Main"} #${viewerData.request.terminal_number ?? "?"} · ${viewerData.request.hostname || "PC"} · v${viewerData.request.app_version || "?"} · ${fmtBytes(viewerData.request.size_bytes)} gzipped`
                : "Downloading & decompressing bundle from R2..."}
            </DialogDescription>
          </DialogHeader>

          {viewerLoading ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin mr-2" />
              Fetching exact logs from Cloudflare R2...
            </div>
          ) : viewerData ? (
            <div className="flex-1 flex flex-col min-h-0 space-y-3">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={viewerTab === "main" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setViewerTab("main")}
                  >
                    main.log ({viewerData.bundle.mainLogLines?.length || 0})
                  </Button>
                  <Button
                    size="sm"
                    variant={viewerTab === "prev" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setViewerTab("prev")}
                  >
                    main.log.1 ({viewerData.bundle.prevLogLines?.length || 0})
                  </Button>
                  <Button
                    size="sm"
                    variant={viewerTab === "snapshot" ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setViewerTab("snapshot")}
                  >
                    System Snapshot
                  </Button>
                </div>

                <div className="flex items-center gap-1.5">
                  {viewerTab !== "snapshot" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() =>
                          copyText(
                            filteredLogLines.map((l) => l.text).join("\n"),
                            `${filteredLogLines.length} log lines`
                          )
                        }
                      >
                        <Copy className="h-3.5 w-3.5 mr-1" /> Copy Visible
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={downloadPlainLog}
                      >
                        <Download className="h-3.5 w-3.5 mr-1" /> Download .log
                      </Button>
                    </>
                  )}
                  {viewerData.download_url && (
                    <Button size="sm" variant="outline" className="h-7 text-xs" asChild>
                      <a href={viewerData.download_url} target="_blank" rel="noreferrer">
                        <Download className="h-3.5 w-3.5 mr-1" /> Raw .json.gz
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              {viewerTab !== "snapshot" ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                      <Input
                        value={viewerSearch}
                        onChange={(e) => setViewerSearch(e.target.value)}
                        placeholder="Filter exact log lines (e.g. toLowerCase, print, sync, backup, EBUSY)..."
                        className="pl-8 h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      {(["ALL", "FATAL", "ERROR", "WARN", "INFO"] as const).map((lvl) => (
                        <Button
                          key={lvl}
                          size="sm"
                          variant={viewerLevel === lvl ? "default" : "outline"}
                          className="h-7 text-[11px] px-2"
                          onClick={() => setViewerLevel(lvl)}
                        >
                          {lvl}
                        </Button>
                      ))}
                    </div>
                    <span className="text-xs text-muted-foreground font-mono">
                      Showing {filteredLogLines.length.toLocaleString()} lines
                    </span>
                  </div>

                  <div className="flex-1 min-h-0 rounded-md bg-zinc-950 text-zinc-100 p-3 overflow-auto font-mono text-[11px] leading-relaxed">
                    {filteredLogLines.length === 0 ? (
                      <div className="text-zinc-400 py-8 text-center">
                        No log lines match the current filter.
                      </div>
                    ) : (
                      filteredLogLines.map(({ lineNo, text }) => {
                        const isFatal = text.includes("[FATAL]");
                        const isErr = text.includes("[ERROR]");
                        const isWarn = text.includes("[WARN]");
                        return (
                          <div
                            key={lineNo}
                            className={`flex gap-3 px-1 rounded ${
                              isFatal
                                ? "bg-red-950/80 text-red-200 font-semibold"
                                : isErr
                                  ? "bg-red-950/40 text-red-300"
                                  : isWarn
                                    ? "text-amber-300"
                                    : "text-zinc-200"
                            }`}
                          >
                            <span className="text-zinc-600 select-none w-10 text-right shrink-0">
                              {lineNo}
                            </span>
                            <span className="whitespace-pre-wrap break-all">{text}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              ) : (
                <pre className="flex-1 min-h-0 rounded-md bg-zinc-950 text-emerald-200 p-4 overflow-auto font-mono text-xs whitespace-pre-wrap break-all">
                  {JSON.stringify(viewerData.bundle.snapshot || {}, null, 2)}
                </pre>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Critical Alert & AI Settings Dialog */}
      <Dialog open={alertSettingsOpen} onOpenChange={setAlertSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-orange-600" />
              Critical Alerts &amp; AI Settings
            </DialogTitle>
            <DialogDescription>
              Email fires ONLY on genuine critical risks (crashes, corruption, record overwrite drops, duplicate invoices, sync conflicts, quarantined backups, disk full).
            </DialogDescription>
          </DialogHeader>
          {alertSettingsLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading settings...</div>
          ) : (
            <div className="space-y-4 text-sm">
              {!smtpConfigured && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                  SMTP_USER / SMTP_PASS env variables not detected in this environment.
                </div>
              )}
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-medium">SMTP Critical Email Alerts</div>
                  <div className="text-xs text-muted-foreground">Send instant email with pharmacy name, exact logs &amp; fix plan</div>
                </div>
                <input
                  type="checkbox"
                  checked={alertEmailEnabled}
                  onChange={(e) => setAlertEmailEnabled(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Admin Recipient Email</span>
                <Input
                  type="email"
                  value={alertRecipientEmail}
                  onChange={(e) => setAlertRecipientEmail(e.target.value)}
                  placeholder="admin@aivrasol.com"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Email Cooldown per Incident (minutes)</span>
                <Input
                  type="number"
                  min={5}
                  max={1440}
                  value={alertCooldownMin}
                  onChange={(e) => setAlertCooldownMin(Math.max(5, Math.min(1440, Number(e.target.value) || 60)))}
                />
              </label>
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-medium">Instant AI Root-Cause Advisor</div>
                  <div className="text-xs text-muted-foreground">Uses live AI key pool with smart deterministic fallback</div>
                </div>
                <input
                  type="checkbox"
                  checked={alertAiEnabled}
                  onChange={(e) => setAlertAiEnabled(e.target.checked)}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={testEmailSending || !alertRecipientEmail.trim()}
                  onClick={() => void sendTestAlertEmail()}
                >
                  <Mail className="h-3.5 w-3.5 mr-1.5" />
                  {testEmailSending ? "Sending Test..." : "Send Test Alert"}
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAlertSettingsOpen(false)}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={alertSettingsSaving}
                    onClick={() => void saveAlertSettings()}
                  >
                    {alertSettingsSaving ? "Saving..." : "Save Settings"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
