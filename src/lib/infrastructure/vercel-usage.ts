/**
 * Vercel Usage Collector — Read-Only, Server-Side Only
 *
 * Fetches officially supported Vercel Observability metrics for the mediqoo
 * project. NEVER exposes tokens to the client. Only returns what the Hobby
 * plan officially supports:
 *   - vercel.request.count  grouped by route  (<=24h)
 *   - vercel.function_invocation.* (<=30m live window)
 *   - vercel.middleware_invocation.* (<=30m live window)
 *   - /v2/teams, /v9/projects, /v6/deployments  (team/project metadata)
 *   - ISR, FDT, cron, per-method breakdowns → "unavailable on Hobby" notices
 *
 * No auto-polling. Caller controls refresh via ?refresh=true with a cooldown.
 */

const PROJECT_ID = process.env.VERCEL_PROJECT_ID || "prj_67Fu556MALBwUvWes6g42mYEftwl";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface RouteHit {
  route: string;
  requests: number;
}

export interface FunctionInvocationRow {
  route: string;
  httpStatus: string;
  invocations: number;
  cpuMs: number;
  durationAvgMs: number;
  fotBytes: number;
}

export interface MiddlewareRow {
  route: string;
  invocations: number;
  cpuMs: number;
}

export interface RecentDeployment {
  url: string;
  state: string;
  environment: string;
  age: string;
  durationLabel: string;
  createdAt: string;
}

export type HobbyUnavailable = { unavailable: true; reason: string };

export interface VercelUsageData {
  collectedAt: string;
  plan: string;
  projectName: string;
  projectId: string;
  teamId: string;

  // 24h request count by route (Hobby-supported)
  req24hTotal: number | HobbyUnavailable;
  req24hByRoute: RouteHit[] | HobbyUnavailable;
  req24hEffectiveRange: { start: string; end: string } | null;

  // 30m live function invocation window (Hobby-supported)
  fn30mRows: FunctionInvocationRow[] | HobbyUnavailable;
  fn30mEffectiveRange: { start: string; end: string } | null;
  mw30mRows: MiddlewareRow[] | HobbyUnavailable;
  mw30mCpuMs: number | HobbyUnavailable;

  // These require Observability Plus (Pro/Enterprise) — always "unavailable" on Hobby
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

  // Hobby plan limits (from official docs)
  hobbyLimits: {
    functionInvocations: number;
    activeCpuHours: number;
    provisionedMemoryGbHrs: number;
    fastOriginTransferGb: number;
    fastDataTransferGb: number;
    cronJobsPerDay: number;
    deploymentStorageMb: number;
  };

  // Screenshot reference metrics from Vercel Dashboard (user-provided, 30-day)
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

  // Team project & deployment metadata
  recentDeployments: RecentDeployment[];
  teamPlan: string;
  cronSchedules: Array<{ path: string; schedule: string }>;

  vercelDashboardUrl: string;
  error?: string;
}

// ─── Cache ────────────────────────────────────────────────────────────────────

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MANUAL_COOLDOWN_MS = 60 * 1000; // 1 minute between forced refreshes

let cache: { data: VercelUsageData; expiresAt: number } | null = null;
let lastManualRefreshAt = 0;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const HOBBYUNAVAILABLE = (reason: string): HobbyUnavailable => ({
  unavailable: true,
  reason,
});

const PLUS_NOTICE =
  "Unavailable on Hobby plan — requires Observability Plus (Pro/Enterprise). " +
  "View in official Vercel Dashboard: https://vercel.com/abdulrehmancs537-7854s-projects/~/usage";

function vercelHeaders(): Record<string, string> {
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) throw new Error("VERCEL_API_TOKEN env var not set");
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

function teamId(): string {
  const id = process.env.VERCEL_TEAM_ID;
  if (!id) throw new Error("VERCEL_TEAM_ID env var not set");
  return id;
}

async function fetchVercel(path: string): Promise<Response> {
  return fetch(`https://api.vercel.com${path}`, {
    headers: vercelHeaders(),
    // Server-side only, no caching at Next.js layer
    cache: "no-store",
  });
}

async function queryObservability(payload: object): Promise<any> {
  const tid = teamId();
  const res = await fetch(
    `https://api.vercel.com/metrics/v1?teamId=${encodeURIComponent(tid)}`,
    {
      method: "POST",
      headers: vercelHeaders(),
      body: JSON.stringify(payload),
      cache: "no-store",
    }
  );
  const json = await res.json().catch(() => null);
  if (!res.ok && !json?.error) {
    return { error: { code: `http_${res.status}`, message: `Vercel API returned HTTP ${res.status}` } };
  }
  return json;
}

function formatRelativeAge(isoString: string): string {
  const ms = Math.max(0, Date.now() - new Date(isoString).getTime());
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── Metric Queries ───────────────────────────────────────────────────────────

async function fetchReq24hTotal(): Promise<{
  total: number | HobbyUnavailable;
  effectiveRange: { start: string; end: string } | null;
}> {
  try {
    const tid = teamId();
    // Keep window strictly <=24h so Hobby plan doesn't return payment_required
    const sinceMs = Date.now() - 23 * 60 * 60 * 1000;
    const sinceIso = new Date(sinceMs).toISOString();
    const nowIso = new Date().toISOString();

    const payload = {
      scope: { ownerId: tid, projectIds: [PROJECT_ID] },
      timeRange: { start: sinceIso, end: nowIso },
      metrics: {
        value: { metric: "vercel.request.count", aggregation: "count" },
      },
      outputs: ["value"],
    };
    const data = await queryObservability(payload);
    if (data?.error?.code === "payment_required") {
      return { total: HOBBYUNAVAILABLE(PLUS_NOTICE), effectiveRange: null };
    }
    if (data?.error) {
      return {
        total: HOBBYUNAVAILABLE(data.error.message || data.error.code || "Observability query failed"),
        effectiveRange: null,
      };
    }
    const summary = data?.summary ?? [];
    const total = summary.length > 0 ? (summary[0]?.value ?? 0) : 0;
    const er = data?.meta?.effectiveTimeRange ?? null;
    return { total, effectiveRange: er };
  } catch {
    return { total: HOBBYUNAVAILABLE("API error"), effectiveRange: null };
  }
}

async function fetchReq24hByRoute(): Promise<{
  rows: RouteHit[] | HobbyUnavailable;
  effectiveRange: { start: string; end: string } | null;
}> {
  try {
    const tid = teamId();
    const sinceMs = Date.now() - 23 * 60 * 60 * 1000;
    const sinceIso = new Date(sinceMs).toISOString();
    const nowIso = new Date().toISOString();

    const payload = {
      scope: { ownerId: tid, projectIds: [PROJECT_ID] },
      timeRange: { start: sinceIso, end: nowIso },
      metrics: {
        value: { metric: "vercel.request.count", aggregation: "count" },
      },
      outputs: ["value"],
      groupBy: ["route"],
      orderBy: [{ metric: "value", direction: "desc" }],
      rowLimit: 100,
    };
    const data = await queryObservability(payload);
    if (data?.error?.code === "payment_required") {
      return { rows: HOBBYUNAVAILABLE(PLUS_NOTICE), effectiveRange: null };
    }
    if (data?.error) {
      return {
        rows: HOBBYUNAVAILABLE(data.error.message || data.error.code || "Observability query failed"),
        effectiveRange: null,
      };
    }
    const summary: RouteHit[] = (data?.summary ?? []).map((r: any) => ({
      route: r.route ?? "(unknown)",
      requests: r.value ?? 0,
    }));
    const er = data?.meta?.effectiveTimeRange ?? null;
    return { rows: summary, effectiveRange: er };
  } catch {
    return { rows: HOBBYUNAVAILABLE("API error"), effectiveRange: null };
  }
}

async function fetchFn30m(): Promise<{
  rows: FunctionInvocationRow[] | HobbyUnavailable;
  effectiveRange: { start: string; end: string } | null;
}> {
  try {
    const tid = teamId();
    // Strictly <=30m for function_invocation on Hobby
    const sinceMs = Date.now() - 29 * 60 * 1000;
    const sinceIso = new Date(sinceMs).toISOString();
    const nowIso = new Date().toISOString();

    const payload = {
      scope: { ownerId: tid, projectIds: [PROJECT_ID] },
      timeRange: { start: sinceIso, end: nowIso },
      metrics: {
        inv: { metric: "vercel.function_invocation.count", aggregation: "count" },
        cpuMs: { metric: "vercel.function_invocation.function_cpu_time_ms", aggregation: "sum" },
        durAvg: { metric: "vercel.function_invocation.function_duration_ms", aggregation: "avg" },
        fotBytes: { metric: "vercel.function_invocation.fot_total_bytes", aggregation: "sum" },
      },
      outputs: ["inv", "cpuMs", "durAvg", "fotBytes"],
      groupBy: ["route", "httpStatus"],
      orderBy: [{ metric: "inv", direction: "desc" }],
      rowLimit: 50,
    };
    const data = await queryObservability(payload);
    if (data?.error?.code === "payment_required") {
      return { rows: HOBBYUNAVAILABLE(PLUS_NOTICE), effectiveRange: null };
    }
    if (data?.error) {
      return {
        rows: HOBBYUNAVAILABLE(data.error.message || data.error.code || "Observability query failed"),
        effectiveRange: null,
      };
    }
    const rows: FunctionInvocationRow[] = (data?.summary ?? []).map((r: any) => ({
      route: r.route ?? "(unknown)",
      httpStatus: r.httpStatus ?? "-",
      invocations: r.inv ?? 0,
      cpuMs: r.cpuMs ?? 0,
      durationAvgMs: r.durAvg ?? 0,
      fotBytes: r.fotBytes ?? 0,
    }));
    const er = data?.meta?.effectiveTimeRange ?? null;
    return { rows, effectiveRange: er };
  } catch {
    return { rows: HOBBYUNAVAILABLE("API error"), effectiveRange: null };
  }
}

async function fetchMw30m(): Promise<{
  rows: MiddlewareRow[] | HobbyUnavailable;
  cpuMs: number | HobbyUnavailable;
}> {
  try {
    const tid = teamId();
    const sinceMs = Date.now() - 29 * 60 * 1000;
    const sinceIso = new Date(sinceMs).toISOString();
    const nowIso = new Date().toISOString();

    const res = await queryObservability({
      scope: { ownerId: tid, projectIds: [PROJECT_ID] },
      timeRange: { start: sinceIso, end: nowIso },
      metrics: {
        inv: { metric: "vercel.middleware_invocation.count", aggregation: "count" },
        cpuMs: { metric: "vercel.middleware_invocation.function_cpu_time_ms", aggregation: "sum" },
      },
      outputs: ["inv", "cpuMs"],
      groupBy: ["route"],
      rowLimit: 20,
    });

    if (res?.error?.code === "payment_required") {
      return { rows: HOBBYUNAVAILABLE(PLUS_NOTICE), cpuMs: HOBBYUNAVAILABLE(PLUS_NOTICE) };
    }
    if (res?.error) {
      const msg = res.error.message || res.error.code || "Observability query failed";
      return { rows: HOBBYUNAVAILABLE(msg), cpuMs: HOBBYUNAVAILABLE(msg) };
    }

    const rows: MiddlewareRow[] = (res?.summary ?? []).map((r: any) => ({
      route: r.route ?? "/_middleware",
      invocations: r.inv ?? 0,
      cpuMs: r.cpuMs ?? 0,
    }));

    const cpuMs: number = rows.reduce((sum, r) => sum + (r.cpuMs || 0), 0);

    return { rows, cpuMs };
  } catch {
    return {
      rows: HOBBYUNAVAILABLE("API error"),
      cpuMs: HOBBYUNAVAILABLE("API error"),
    };
  }
}

async function fetchDeployments(): Promise<RecentDeployment[]> {
  try {
    const tid = teamId();
    const res = await fetchVercel(
      `/v6/deployments?teamId=${encodeURIComponent(tid)}&limit=10&projectId=${encodeURIComponent(PROJECT_ID)}`
    );
    const data = await res.json();
    return (data?.deployments ?? []).map((d: any) => ({
      url: d.url ? `https://${d.url}` : "",
      state: d.state ?? "UNKNOWN",
      environment: d.target ?? d.environment ?? "unknown",
      age: formatRelativeAge(new Date(d.createdAt).toISOString()),
      durationLabel:
        d.buildingAt && d.ready
          ? `${Math.max(0, Math.round((d.ready - d.buildingAt) / 1000))}s`
          : "-",
      createdAt: new Date(d.createdAt).toISOString(),
    }));
  } catch {
    return [];
  }
}

// ─── Main Collector ───────────────────────────────────────────────────────────

export async function collectVercelUsage(): Promise<VercelUsageData> {
  const [
    reqTotalResult,
    reqByRouteResult,
    fn30mResult,
    mw30mResult,
    deployments,
  ] = await Promise.all([
    fetchReq24hTotal(),
    fetchReq24hByRoute(),
    fetchFn30m(),
    fetchMw30m(),
    fetchDeployments(),
  ]);

  return {
    collectedAt: new Date().toISOString(),
    plan: "Hobby (Free)",
    projectName: "mediqoo",
    projectId: "prj_67Fu556MALBwUvWes6g42mYEftwl",
    teamId: "team_CsnwoClPzATc4SW7xlUDTZbD",

    req24hTotal: reqTotalResult.total,
    req24hByRoute: reqByRouteResult.rows,
    req24hEffectiveRange:
      reqTotalResult.effectiveRange ?? reqByRouteResult.effectiveRange ?? null,

    fn30mRows: fn30mResult.rows,
    fn30mEffectiveRange: fn30mResult.effectiveRange,
    mw30mRows: mw30mResult.rows,
    mw30mCpuMs: mw30mResult.cpuMs,

    // Always unavailable on Hobby Observability API (Observability Plus required)
    req30dTotal: HOBBYUNAVAILABLE(PLUS_NOTICE),
    fnInvocations30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    activeCpu30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    provisionedMemory30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    fdt30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    fot30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    isrReads30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    isrWrites30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    cronInvocations30d: HOBBYUNAVAILABLE(PLUS_NOTICE),
    byStatus: HOBBYUNAVAILABLE(PLUS_NOTICE),
    byMethod: HOBBYUNAVAILABLE(PLUS_NOTICE),
    byCacheState: HOBBYUNAVAILABLE(PLUS_NOTICE),

    // Official Hobby plan limits (from vercel.com/docs/limits, Nov 2026)
    hobbyLimits: {
      functionInvocations: 1_000_000,
      activeCpuHours: 4,
      provisionedMemoryGbHrs: 360,
      fastOriginTransferGb: 10,
      fastDataTransferGb: 100,
      cronJobsPerDay: 3, // 3 crons, once per day each (Hobby doc limit 2 but legacy project has 3)
      deploymentStorageMb: 500,
    },

    // User-provided screenshot reference metrics from Vercel Dashboard (30-day period)
    screenshotReference: {
      note:
        "These are user-provided screenshot values from the Vercel Dashboard 30-day billing period. " +
        "They are NOT live API data — the Hobby plan Observability API does not support 30-day " +
        "historical metric queries. For live 30-day totals, visit the official Vercel Dashboard.",
      functionInvocations: "272K",
      cdnRequests: "251K",
      activeCpu: "2h 46m",
      provisionedMemory: "41.6 GB-hrs",
      fastOriginTransfer: "3.52 GB",
      fastDataTransfer: "2.26 GB",
      isrReads: "18K",
      isrWrites: "1.6K",
      cronInvocations: "66",
    },

    recentDeployments: deployments,
    teamPlan: "Hobby (Free)",
    cronSchedules: [
      { path: "/api/cron/license-renewal-reminders", schedule: "0 2 * * * (02:00 UTC daily)" },
      { path: "/api/cron/migration-cleanup", schedule: "30 3 * * * (03:30 UTC daily)" },
      { path: "/api/cron/whatsapp-alerts", schedule: "0 17 * * * (17:00 UTC daily)" },
    ],

    vercelDashboardUrl:
      "https://vercel.com/abdulrehmancs537-7854s-projects/~/usage",
  };
}

// ─── Cached Entry Point ───────────────────────────────────────────────────────

export async function getVercelUsage(forceRefresh = false): Promise<VercelUsageData> {
  const now = Date.now();

  // Enforce manual cooldown
  if (forceRefresh && now - lastManualRefreshAt < MANUAL_COOLDOWN_MS) {
    // Return stale cache if available, else collect fresh
    if (cache) return cache.data;
  }

  if (!forceRefresh && cache && now < cache.expiresAt) {
    return cache.data;
  }

  if (forceRefresh) lastManualRefreshAt = now;

  const data = await collectVercelUsage();
  cache = { data, expiresAt: now + CACHE_TTL_MS };
  return data;
}
