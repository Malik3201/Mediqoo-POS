"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Clock,
  Cpu,
  HardDrive,
  Globe,
  Zap,
  Database,
  Info,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";

// ─── Types (must match vercel-usage.ts) ──────────────────────────────────────

interface HobbyUnavailable {
  unavailable: true;
  reason: string;
}

interface RouteHit {
  route: string;
  requests: number;
}

interface FunctionInvocationRow {
  route: string;
  httpStatus: string;
  invocations: number;
  cpuMs: number;
  durationAvgMs: number;
  fotBytes: number;
}

interface MiddlewareRow {
  route: string;
  invocations: number;
  cpuMs: number;
}

interface RecentDeployment {
  url: string;
  state: string;
  environment: string;
  age: string;
  durationLabel: string;
  createdAt: string;
}

interface VercelUsageData {
  collectedAt: string;
  plan: string;
  projectName: string;
  projectId: string;
  teamId: string;
  req24hTotal: number | HobbyUnavailable;
  req24hByRoute: RouteHit[] | HobbyUnavailable;
  req24hEffectiveRange: { start: string; end: string } | null;
  fn30mRows: FunctionInvocationRow[] | HobbyUnavailable;
  fn30mEffectiveRange: { start: string; end: string } | null;
  mw30mRows: MiddlewareRow[] | HobbyUnavailable;
  mw30mCpuMs: number | HobbyUnavailable;
  req30dTotal: HobbyUnavailable;
  fnInvocations30d: HobbyUnavailable;
  activeCpu30d: HobbyUnavailable;
  provisionedMemory30d: HobbyUnavailable;
  fdt30d: HobbyUnavailable;
  fot30d: HobbyUnavailable;
  isrReads30d: HobbyUnavailable;
  isrWrites30d: HobbyUnavailable;
  cronInvocations30d: HobbyUnavailable;
  byStatus: HobbyUnavailable;
  byMethod: HobbyUnavailable;
  byCacheState: HobbyUnavailable;
  hobbyLimits: {
    functionInvocations: number;
    activeCpuHours: number;
    provisionedMemoryGbHrs: number;
    fastOriginTransferGb: number;
    fastDataTransferGb: number;
    cronJobsPerDay: number;
    deploymentStorageMb: number;
  };
  screenshotReference: {
    note: string;
    functionInvocations: string;
    cdnRequests: string;
    activeCpu: string;
    provisionedMemory: string;
    fastOriginTransfer: string;
    fastDataTransfer: string;
    isrReads: string;
    isrWrites: string;
    cronInvocations: string;
  };
  recentDeployments: RecentDeployment[];
  teamPlan: string;
  cronSchedules: Array<{ path: string; schedule: string }>;
  vercelDashboardUrl: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isUnavailable(v: unknown): v is HobbyUnavailable {
  return typeof v === "object" && v !== null && "unavailable" in v;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatMs(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  } catch {
    return iso;
  }
}

function statusColor(state: string): string {
  switch (state.toUpperCase()) {
    case "READY":
      return "bg-green-500/15 text-green-700 dark:text-green-400";
    case "ERROR":
    case "CANCELED":
      return "bg-red-500/15 text-red-700 dark:text-red-400";
    case "BUILDING":
      return "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function UnavailableBadge({ reason }: { reason: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-semibold text-muted-foreground">Unavailable</span>
        <button
          onClick={() => setOpen((o) => !o)}
          className="text-muted-foreground hover:text-foreground"
          title="Why unavailable?"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </div>
      {open && (
        <p className="text-xs text-muted-foreground leading-snug max-w-xs">{reason}</p>
      )}
    </div>
  );
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
  accent?: boolean;
}

function MetricCard({ icon, label, value, sub, accent }: MetricCardProps) {
  return (
    <Card className={accent ? "border-orange-500/40 bg-orange-500/5" : ""}>
      <CardContent className="pt-5 pb-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 text-muted-foreground">{icon}</div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider truncate">
              {label}
            </p>
            <div className="mt-1 text-xl font-bold leading-tight">{value}</div>
            {sub && (
              <p className="mt-0.5 text-xs text-muted-foreground leading-snug">{sub}</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function VercelUsagePage() {
  const [data, setData] = useState<VercelUsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [showAllFn, setShowAllFn] = useState(false);

  const loadData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/admin/infrastructure/vercel-usage${forceRefresh ? "?refresh=true" : ""}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? `HTTP ${res.status}`);
      }
      const json: VercelUsageData = await res.json();
      setData(json);
      if (forceRefresh) toast.success("Vercel usage data refreshed.");
    } catch (err: any) {
      setError(err.message ?? String(err));
      if (forceRefresh) toast.error(`Refresh failed: ${err.message}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // ─── Loading / Error States ────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-orange-500" />
          <h1 className="text-2xl font-bold">Vercel Usage</h1>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="pt-5 pb-4">
                <div className="animate-pulse space-y-2">
                  <div className="h-3 w-24 bg-muted rounded" />
                  <div className="h-6 w-16 bg-muted rounded" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-orange-500" />
          <h1 className="text-2xl font-bold">Vercel Usage</h1>
        </div>
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="pt-5 pb-4 flex items-center gap-3">
            <XCircle className="h-5 w-5 text-destructive flex-shrink-0" />
            <div>
              <p className="font-semibold">Failed to load usage data</p>
              <p className="text-sm text-muted-foreground">{error}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => loadData(false)}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  // ─── Computed values ───────────────────────────────────────────────────────

  const req24hRoutes = !isUnavailable(data.req24hByRoute)
    ? data.req24hByRoute
    : [];

  const topRoutes = showAllRoutes ? req24hRoutes : req24hRoutes.slice(0, 15);

  const fn30mRows = !isUnavailable(data.fn30mRows) ? data.fn30mRows : [];
  const topFnRows = showAllFn ? fn30mRows : fn30mRows.slice(0, 10);

  const mw30mRows = !isUnavailable(data.mw30mRows) ? data.mw30mRows : [];

  const req24hTotal = !isUnavailable(data.req24hTotal)
    ? formatNumber(data.req24hTotal)
    : null;

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Activity className="h-6 w-6 text-orange-500 flex-shrink-0" />
            <h1 className="text-2xl font-bold">Vercel Usage</h1>
            <Badge variant="outline" className="text-xs">
              {data.plan}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Project:{" "}
            <span className="font-mono font-medium">{data.projectName}</span> ·
            Read-only monitoring dashboard
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Refreshing…" : "Refresh"}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={data.vercelDashboardUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              Vercel Dashboard
            </a>
          </Button>
        </div>
      </div>

      {/* Last updated */}
      <p className="text-xs text-muted-foreground -mt-2">
        Last collected:{" "}
        <span className="font-medium">{formatTime(data.collectedAt)}</span>
        {data.req24hEffectiveRange && (
          <> · 24h window:{" "}
            {formatTime(data.req24hEffectiveRange.start)} →{" "}
            {formatTime(data.req24hEffectiveRange.end)}
          </>
        )}
      </p>

      {/* Hobby plan notice */}
      <Card className="border-blue-500/40 bg-blue-500/5">
        <CardContent className="pt-4 pb-3 flex items-start gap-3">
          <Info className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-900 dark:text-blue-200 leading-snug">
            <span className="font-semibold">Hobby Plan Observability Limits</span> — The
            Vercel Observability API on the free Hobby plan supports{" "}
            <code className="font-mono text-xs bg-blue-100 dark:bg-blue-900/40 px-1 rounded">
              vercel.request.count
            </code>{" "}
            grouped by route for ≤24 hours, and{" "}
            <code className="font-mono text-xs bg-blue-100 dark:bg-blue-900/40 px-1 rounded">
              vercel.function_invocation.*
            </code>{" "}
            for the last ≤30 minutes only. All 30-day totals (function invocations, active CPU,
            provisioned memory, ISR reads/writes, FDT/FOT bandwidth, cron counts) require
            Observability Plus (Pro/Enterprise). Visit the{" "}
            <a
              href={data.vercelDashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium"
            >
              official Vercel Dashboard
            </a>{" "}
            for the full 30-day billing period view.
          </div>
        </CardContent>
      </Card>

      {/* Screenshot Reference — 30-day billing period (user-provided) */}
      <section>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Database className="h-4 w-4 text-muted-foreground" />
          30-Day Billing Period (Screenshot Reference)
        </h2>
        <div className="rounded-lg border bg-muted/30 p-3 mb-3">
          <p className="text-xs text-muted-foreground leading-snug">
            {data.screenshotReference.note}
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              label: "Function Invocations",
              value: data.screenshotReference.functionInvocations,
              limit: `of ${formatNumber(data.hobbyLimits.functionInvocations)} limit`,
              icon: <Zap className="h-4 w-4" />,
            },
            {
              label: "CDN Requests",
              value: data.screenshotReference.cdnRequests,
              limit: "included",
              icon: <Globe className="h-4 w-4" />,
            },
            {
              label: "Active CPU",
              value: data.screenshotReference.activeCpu,
              limit: `of ${data.hobbyLimits.activeCpuHours}h limit`,
              icon: <Cpu className="h-4 w-4" />,
              accent: true,
            },
            {
              label: "Prov. Memory",
              value: data.screenshotReference.provisionedMemory,
              limit: `of ${data.hobbyLimits.provisionedMemoryGbHrs} GB-hrs limit`,
              icon: <HardDrive className="h-4 w-4" />,
            },
            {
              label: "Fast Origin Transfer",
              value: data.screenshotReference.fastOriginTransfer,
              limit: `of ${data.hobbyLimits.fastOriginTransferGb} GB limit`,
              icon: <Activity className="h-4 w-4" />,
              accent: true,
            },
            {
              label: "Fast Data Transfer",
              value: data.screenshotReference.fastDataTransfer,
              limit: `of ${data.hobbyLimits.fastDataTransferGb} GB limit`,
              icon: <Activity className="h-4 w-4" />,
            },
            {
              label: "ISR Reads",
              value: data.screenshotReference.isrReads,
              limit: "included",
              icon: <Database className="h-4 w-4" />,
            },
            {
              label: "ISR Writes",
              value: data.screenshotReference.isrWrites,
              limit: "included",
              icon: <Database className="h-4 w-4" />,
            },
            {
              label: "Cron Invocations",
              value: data.screenshotReference.cronInvocations,
              limit: "3 crons/day",
              icon: <Clock className="h-4 w-4" />,
            },
          ].map(({ label, value, limit, icon, accent }) => (
            <MetricCard
              key={label}
              icon={icon}
              label={label}
              value={<span className="font-mono">{value}</span>}
              sub={limit}
              accent={accent}
            />
          ))}
        </div>
      </section>

      {/* Live 24h Request Counts */}
      <section>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4 text-muted-foreground" />
          Live Requests — Last 23 Hours (Vercel Observability API)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <MetricCard
            icon={<Globe className="h-4 w-4" />}
            label="Total Requests (23h)"
            value={
              req24hTotal ? (
                <span className="font-mono">{req24hTotal}</span>
              ) : (
                <UnavailableBadge reason={((data.req24hTotal as HobbyUnavailable).reason)} />
              )
            }
            sub="All routes including CDN-served static assets"
          />
          <MetricCard
            icon={<Activity className="h-4 w-4" />}
            label="Unique Routes Hit (23h)"
            value={
              !isUnavailable(data.req24hByRoute) ? (
                <span className="font-mono">{data.req24hByRoute.length}</span>
              ) : (
                <UnavailableBadge reason={data.req24hByRoute.reason} />
              )
            }
            sub="Distinct route patterns with ≥1 request"
          />
        </div>

        {req24hRoutes.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Requests by Route (Last 23h)</CardTitle>
              <CardDescription className="text-xs">
                Sorted by highest request count · API data from Vercel Observability
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">#</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead className="text-right">Requests</TableHead>
                      <TableHead className="text-right pr-4">Share</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topRoutes.map((r, i) => {
                      const total =
                        typeof data.req24hTotal === "number" ? data.req24hTotal : 1;
                      const pct = ((r.requests / total) * 100).toFixed(1);
                      return (
                        <TableRow key={r.route}>
                          <TableCell className="pl-4 text-muted-foreground text-xs">
                            {i + 1}
                          </TableCell>
                          <TableCell>
                            <code className="text-xs font-mono break-all">{r.route}</code>
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">
                            {formatNumber(r.requests)}
                          </TableCell>
                          <TableCell className="text-right pr-4 text-xs text-muted-foreground">
                            {pct}%
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {req24hRoutes.length > 15 && (
                <div className="p-3 border-t text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAllRoutes((s) => !s)}
                  >
                    {showAllRoutes ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5 mr-1" />
                        Show Less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5 mr-1" />
                        Show all {req24hRoutes.length} routes
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {isUnavailable(data.req24hByRoute) && (
          <Card className="border-muted">
            <CardContent className="pt-4 pb-3 flex items-start gap-3">
              <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5" />
              <p className="text-sm text-muted-foreground">
                Route breakdown unavailable: {data.req24hByRoute.reason}
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Live 30-minute Function Invocations */}
      <section>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Zap className="h-4 w-4 text-muted-foreground" />
          Live Function Invocations — Last 30 Minutes
        </h2>
        {data.fn30mEffectiveRange && (
          <p className="text-xs text-muted-foreground mb-3">
            Window: {formatTime(data.fn30mEffectiveRange.start)} →{" "}
            {formatTime(data.fn30mEffectiveRange.end)}
          </p>
        )}

        {fn30mRows.length > 0 ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Function Invocations by Route (30m live)</CardTitle>
              <CardDescription className="text-xs">
                Grouped by route + HTTP status · CPU time, duration, FOT
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Route</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Invocations</TableHead>
                      <TableHead className="text-right">CPU Time</TableHead>
                      <TableHead className="text-right">Avg Duration</TableHead>
                      <TableHead className="text-right pr-4">FOT</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topFnRows.map((r, i) => (
                      <TableRow key={`${r.route}-${r.httpStatus}-${i}`}>
                        <TableCell className="pl-4">
                          <code className="text-xs font-mono break-all">{r.route}</code>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              r.httpStatus.startsWith("2")
                                ? "text-green-700 border-green-500/40"
                                : r.httpStatus.startsWith("4") || r.httpStatus.startsWith("5")
                                ? "text-red-700 border-red-500/40"
                                : ""
                            }
                          >
                            {r.httpStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {r.invocations}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatMs(r.cpuMs)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {formatMs(r.durationAvgMs)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm pr-4">
                          {formatBytes(r.fotBytes)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {fn30mRows.length > 10 && (
                <div className="p-3 border-t text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAllFn((s) => !s)}
                  >
                    {showAllFn ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5 mr-1" />
                        Show Less
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5 mr-1" />
                        Show all {fn30mRows.length} rows
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ) : !isUnavailable(data.fn30mRows) ? (
          <Card>
            <CardContent className="pt-4 pb-3 flex items-center gap-3">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <p className="text-sm text-muted-foreground">
                No function invocations in the last 30 minutes.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-muted">
            <CardContent className="pt-4 pb-3 flex items-start gap-3">
              <AlertCircle className="h-4 w-4 text-muted-foreground mt-0.5" />
              <p className="text-sm text-muted-foreground">
                Function invocation data unavailable: {data.fn30mRows.reason}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Middleware */}
        {mw30mRows.length > 0 && (
          <Card className="mt-4">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Middleware Invocations (30m live)</CardTitle>
              <CardDescription className="text-xs">
                Every page load + RSC prefetch triggers the middleware (proxy.ts). 
                High ratio of middleware vs. function invocations is expected.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Route</TableHead>
                      <TableHead className="text-right pr-4">Invocations</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mw30mRows.map((r, i) => (
                      <TableRow key={`${r.route}-${i}`}>
                        <TableCell className="pl-4">
                          <code className="text-xs font-mono">{r.route}</code>
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm pr-4">
                          {r.invocations}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {!isUnavailable(data.mw30mCpuMs) && (
                <div className="p-3 border-t text-xs text-muted-foreground">
                  Total middleware CPU (30m): <span className="font-mono font-medium">{formatMs(data.mw30mCpuMs)}</span>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </section>

      {/* Cron Schedules */}
      <section>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          Cron Job Schedules (Deployed)
        </h2>
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Route</TableHead>
                  <TableHead className="pr-4">Schedule</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.cronSchedules.map((c) => (
                  <TableRow key={c.path}>
                    <TableCell className="pl-4">
                      <code className="text-xs font-mono">{c.path}</code>
                    </TableCell>
                    <TableCell className="text-sm pr-4">{c.schedule}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="p-3 border-t text-xs text-muted-foreground">
              Hobby plan: 3 cron definitions deployed (official Hobby limit is 2/day — this project
              may inherit a legacy allowance). Screenshot reference: 66 cron invocations in the
              30-day period (≈2.2/day × 3 crons/day).
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Recent Deployments */}
      <section>
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          Recent Deployments
        </h2>
        {data.recentDeployments.length > 0 ? (
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Deployment URL</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Environment</TableHead>
                      <TableHead>Age</TableHead>
                      <TableHead className="pr-4">Build Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentDeployments.map((d, i) => (
                      <TableRow key={i}>
                        <TableCell className="pl-4">
                          <a
                            href={d.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-mono text-blue-600 dark:text-blue-400 hover:underline break-all"
                          >
                            {d.url.replace("https://", "")}
                          </a>
                        </TableCell>
                        <TableCell>
                          <Badge className={`text-xs ${statusColor(d.state)}`}>
                            {d.state}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm capitalize">{d.environment}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{d.age}</TableCell>
                        <TableCell className="text-sm pr-4 font-mono">{d.durationLabel}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="pt-4 pb-3 text-sm text-muted-foreground">
              No recent deployments found or API error.
            </CardContent>
          </Card>
        )}
      </section>

      {/* Official Dashboard Link */}
      <Card className="border-muted">
        <CardContent className="pt-4 pb-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Full 30-day billing period metrics</span>{" "}
            (function invocations, active CPU, ISR reads/writes, transfer totals, cron counts) are
            only available on the official Vercel Dashboard for Hobby plan accounts.
          </div>
          <Button variant="outline" size="sm" asChild className="flex-shrink-0">
            <a href={data.vercelDashboardUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              Open Vercel Dashboard
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
