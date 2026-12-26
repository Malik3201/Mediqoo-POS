"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CreditCard,
  FolderKanban,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  Repeat,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type PeriodKey = "this_month" | "last_month" | "this_year" | "all";

interface WorkspaceCounts {
  users: number;
  clients: number;
  projects: number;
  licenses: number;
  events24h: number;
  eventsTotal: number;
}

interface DashboardSummaryResponse {
  period: string;
  period_label: string;
  explanation_note: string;
  summary: {
    gross_collected: number;
    collected_count: number;
    collected_sources: {
      recurring_fixed: number;
      per_invoice: number;
      installation_setup: number;
      lifetime_sale: number;
      advance_or_other: number;
    };
    channels: { bank: number; wallet: number; cash: number; other: number };
    expected_this_period: number;
    past_overdue_arrears: number;
    unpaid_setup_fees: number;
    total_collectible: number;
    outstanding_total: number;
    commissions_paid_in_period: number;
    commissions_pending_all: number;
    estimated_ai_cost_usd: number;
    estimated_ai_cost_pkr: number;
    net_cash_retained: number;
    estimated_net_profit: number;
  };
  growth: {
    total_customers: number;
    active_paid_licenses: number;
    trial_licenses: number;
    expired_or_inactive_licenses: number;
    recurring_total: number;
    recurring_fixed_count: number;
    recurring_per_invoice_count: number;
    one_time_lifetime_count: number;
    one_time_install_only_count: number;
    unbilled_active_count: number;
    mrr_fixed: number;
    mrr_per_invoice_est: number;
    mrr_total: number;
    new_in_period: number;
    new_this_month: number;
    new_last_month: number;
    customer_growth_pct: number;
    this_month_collected: number;
    last_month_collected: number;
    revenue_growth_pct: number;
  };
  monthly_growth: Array<{
    key: string;
    month: string;
    new_customers: number;
    new_recurring: number;
    cumulative_customers: number;
    collected: number;
    commissions_paid: number;
    net_retained: number;
  }>;
}

const fmt = (n: number) => `Rs ${Math.round(Number(n) || 0).toLocaleString()}`;
const fmtShortK = (n: number) =>
  Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : String(Math.round(n));

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "this_year", label: "This Year" },
  { key: "all", label: "All Time" },
];

export function AdminExecutiveDashboard({
  displayName,
  counts,
}: {
  displayName: string;
  counts: WorkspaceCounts;
}) {
  const [period, setPeriod] = useState<PeriodKey>("this_month");
  const [data, setData] = useState<DashboardSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [restricted, setRestricted] = useState(false);

  const load = useCallback(async (p: PeriodKey) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/billing/company-summary?period=${p}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setRestricted(true);
        return;
      }
      const json = await res.json();
      if (res.ok && json.ok) {
        setData(json);
        setRestricted(false);
      }
    } catch {
      /* keep previous data */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [load, period]);

  const s = data?.summary;
  const g = data?.growth;
  const timeline = data?.monthly_growth || [];

  const revenueMix = s
    ? [
        { name: "Recurring Fixed", value: s.collected_sources.recurring_fixed, color: "#10b981" },
        { name: "Per-Invoice", value: s.collected_sources.per_invoice, color: "#3b82f6" },
        { name: "Installation", value: s.collected_sources.installation_setup, color: "#8b5cf6" },
        { name: "Lifetime Sale", value: s.collected_sources.lifetime_sale, color: "#f97316" },
        { name: "Advance / Early", value: s.collected_sources.advance_or_other, color: "#eab308" },
      ].filter((x) => x.value > 0)
    : [];

  const customerMix = g
    ? [
        { label: "Recurring Fixed", count: g.recurring_fixed_count, color: "bg-emerald-500" },
        { label: "Per-Invoice Usage", count: g.recurring_per_invoice_count, color: "bg-blue-500" },
        { label: "Lifetime (1-Time)", count: g.one_time_lifetime_count, color: "bg-orange-500" },
        { label: "Install Only", count: g.one_time_install_only_count, color: "bg-violet-500" },
        { label: "Active Trials", count: g.trial_licenses, color: "bg-amber-500" },
        { label: "Unbilled / Free", count: g.unbilled_active_count, color: "bg-slate-400" },
        { label: "Expired / Inactive", count: g.expired_or_inactive_licenses, color: "bg-rose-400" },
      ]
    : [];
  const totalMix = customerMix.reduce((sum, r) => sum + r.count, 0) || 1;

  const workspaceTiles = [
    { label: "Clients", value: counts.clients, icon: Building2, href: "/clients" },
    { label: "Licenses", value: counts.licenses, icon: KeyRound, href: "/licenses" },
    { label: "Projects", value: counts.projects, icon: FolderKanban, href: "/projects" },
    { label: "Events (24h)", value: counts.events24h, icon: Activity, href: "/audit" },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Welcome & Period Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back, {displayName}</h1>
          <p className="text-sm text-muted-foreground">
            Simple real-time snapshot of company cash, commissions, customers &amp; growth
            {data?.period_label ? ` · ${data.period_label}` : ""}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!restricted && (
            <div className="inline-flex items-center rounded-xl border bg-muted/40 p-1">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPeriod(opt.key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                    period === opt.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5"
            disabled={loading}
            onClick={() => void load(period)}
            title="Refresh live data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Link href="/billing">
            <Button size="sm" className="h-8 gap-1.5 text-xs">
              <CreditCard className="h-3.5 w-3.5" />
              Billing Details
            </Button>
          </Link>
        </div>
      </div>

      {/* Loading State */}
      {!restricted && loading && !data && (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading live business metrics &amp; graphs…
          </CardContent>
        </Card>
      )}

      {/* Super Admin Executive Snapshot */}
      {!restricted && s && g && (
        <>
          {/* ROW 1: 4 Crystal-Clear Money Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-slate-900 p-5 text-white shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Net Retained (Company)</span>
                <Wallet className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight">{fmt(s.net_cash_retained)}</div>
              <div className="mt-1.5 text-[11.5px] text-slate-300">
                After agent payouts
                {s.estimated_ai_cost_pkr > 0
                  ? ` · Est. Profit ${fmt(s.estimated_net_profit)}`
                  : " · Net profit ready"}
              </div>
            </div>

            <div className="rounded-2xl border bg-emerald-50/60 p-5 shadow-sm dark:bg-emerald-950/25">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <span>Gross Collected</span>
                <ArrowUpRight className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-emerald-950 dark:text-emerald-100">
                {fmt(s.gross_collected)}
              </div>
              <div className="mt-1.5 text-[11.5px] text-emerald-800/80 dark:text-emerald-300/80">
                {s.collected_count} payment(s) · Bank {fmtShortK(s.channels.bank)} · Cash {fmtShortK(s.channels.cash)}
              </div>
            </div>

            <div className="rounded-2xl border bg-amber-50/60 p-5 shadow-sm dark:bg-amber-950/25">
              <div className="flex items-center justify-between text-xs font-medium text-amber-900 dark:text-amber-300">
                <span>Agent Commissions</span>
                <Users className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-amber-950 dark:text-amber-100">
                −{fmt(s.commissions_paid_in_period)}
              </div>
              <div className="mt-1.5 text-[11.5px] text-amber-900/80 dark:text-amber-300/80">
                Paid in period · Pending: <strong>{fmt(s.commissions_pending_all)}</strong>
              </div>
            </div>

            <div className="rounded-2xl border bg-rose-50/55 p-5 shadow-sm dark:bg-rose-950/25">
              <div className="flex items-center justify-between text-xs font-medium text-rose-800 dark:text-rose-300">
                <span>Expected &amp; Pending</span>
                <AlertCircle className="h-4 w-4" />
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-rose-700 dark:text-rose-200">
                {fmt(s.outstanding_total)}
              </div>
              <div className="mt-1.5 text-[11.5px] text-rose-800/80 dark:text-rose-300/80">
                Period due: <strong>{fmt(s.expected_this_period)}</strong> · Overdue: {fmtShortK(s.past_overdue_arrears)}
              </div>
            </div>
          </div>

          {/* Auto Explanation Note (Only shown when Collected > Period Expected) */}
          {data?.explanation_note && (
            <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                <strong>Quick Insight:</strong> {data.explanation_note}
              </span>
            </div>
          )}

          {/* ROW 2: 4 Simple Customer & Growth Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="shadow-none">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>New Customers</span>
                  <UserPlus className="h-4 w-4 text-indigo-500" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-2xl font-bold">{g.new_in_period}</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      g.customer_growth_pct >= 0
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-rose-300 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {g.customer_growth_pct >= 0 ? "+" : ""}
                    {g.customer_growth_pct}% MoM
                  </Badge>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {g.new_this_month} this mo vs {g.new_last_month} last mo · Total {g.total_customers}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Recurring Customers</span>
                  <Repeat className="h-4 w-4 text-cyan-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold">
                  {g.recurring_total}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    / {g.active_paid_licenses} active paid
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {g.recurring_fixed_count} Fixed · {g.recurring_per_invoice_count} Per-Inv · {g.one_time_lifetime_count} Lifetime
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Est. Monthly Recurring (MRR)</span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-1.5 text-2xl font-bold">
                  {fmt(g.mrr_total)}
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">/mo</span>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Fixed {fmtShortK(g.mrr_fixed)} + Per-Inv avg {fmtShortK(g.mrr_per_invoice_est)}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-none">
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Revenue Growth (MoM)</span>
                  {g.revenue_growth_pct >= 0 ? (
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-rose-600" />
                  )}
                </div>
                <div
                  className={`mt-1.5 text-2xl font-bold ${
                    g.revenue_growth_pct >= 0 ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {g.revenue_growth_pct >= 0 ? "+" : ""}
                  {g.revenue_growth_pct}%
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {fmtShortK(g.this_month_collected)} this mo vs {fmtShortK(g.last_month_collected)} last mo
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ROW 3: Two Big Rich Real-Data Graphs */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Money Flow (Last 12 Months)</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Collected revenue, agent payouts, and what AivraSol actually kept.
                    </p>
                  </div>
                  <Link href="/billing" className="text-xs font-medium text-primary hover:underline">
                    Details →
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={timeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="month" tick={{ fontSize: 10.5 }} />
                      <YAxis tickFormatter={fmtShortK} tick={{ fontSize: 10.5 }} width={46} />
                      <Tooltip formatter={(val: any) => fmt(Number(val) || 0)} />
                      <Legend wrapperStyle={{ fontSize: 11.5 }} />
                      <Bar dataKey="collected" name="Collected" fill="#10b981" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="commissions_paid" name="Agent Payouts" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="net_retained"
                        name="Net Retained"
                        stroke="#0f172a"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">Customer Growth (Last 12 Months)</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Total registered pharmacies vs new signups &amp; recurring joins each month.
                    </p>
                  </div>
                  <Link href="/clients" className="text-xs font-medium text-primary hover:underline">
                    Clients →
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={timeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis dataKey="month" tick={{ fontSize: 10.5 }} />
                      <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 10.5 }} width={34} />
                      <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 10.5 }} width={32} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11.5 }} />
                      <Area
                        yAxisId="left"
                        type="monotone"
                        dataKey="cumulative_customers"
                        name="Total Customers"
                        fill="#6366f1"
                        fillOpacity={0.18}
                        stroke="#4f46e5"
                        strokeWidth={2.4}
                      />
                      <Bar yAxisId="right" dataKey="new_customers" name="New Joined" fill="#f97316" radius={[5, 5, 0, 0]} />
                      <Bar yAxisId="right" dataKey="new_recurring" name="New Recurring" fill="#06b6d4" radius={[5, 5, 0, 0]} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ROW 4: Revenue Donut + Customer Mix + Channels */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Revenue Sources Donut */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-1">
                <CardTitle className="text-sm font-semibold">Where Money Came From</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {revenueMix.length > 0 ? (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={revenueMix}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={72}
                          paddingAngle={2}
                        >
                          {revenueMix.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(val: any) => fmt(Number(val) || 0)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-44 items-center justify-center text-xs text-muted-foreground">
                    No collections in {data?.period_label}
                  </div>
                )}
                <div className="space-y-1.5 text-xs">
                  {revenueMix.map((r) => (
                    <div key={r.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                        {r.name}
                      </span>
                      <span className="font-mono font-semibold">{fmt(r.value)}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Customer & License Mix */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Customer &amp; License Mix</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {customerMix.map((row) => {
                  const pct = Math.round((row.count / totalMix) * 100);
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{row.label}</span>
                        <span className="font-mono font-semibold">
                          {row.count}{" "}
                          <span className="text-[10.5px] font-normal text-muted-foreground">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Payment Channels + Quick Actions */}
            <Card className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Channels &amp; Quick Access</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <Building2 className="h-3 w-3" /> Bank
                    </div>
                    <div className="mt-0.5 font-mono font-bold">{fmtShortK(s.channels.bank)}</div>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <Wallet className="h-3 w-3" /> Wallet
                    </div>
                    <div className="mt-0.5 font-mono font-bold">{fmtShortK(s.channels.wallet)}</div>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <div className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <Banknote className="h-3 w-3" /> Cash
                    </div>
                    <div className="mt-0.5 font-mono font-bold">{fmtShortK(s.channels.cash)}</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {[
                    { label: "Full Billing, Ledgers & Vouchers", href: "/billing" },
                    { label: "Sales Agents & Commission Payouts", href: "/sales-agents" },
                    { label: "Dr. Sara Access & Monthly Plans", href: "/ai-management?tab=dr-sara-plans" },
                    { label: "POS Live Map & City Footprint", href: "/pos-map" },
                  ].map((ln) => (
                    <Link
                      key={ln.href}
                      href={ln.href}
                      className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium hover:bg-muted/50 transition-colors"
                    >
                      <span>{ln.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Workspace Counts & Live Map */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {workspaceTiles.map((t) => (
          <Link key={t.label} href={t.href}>
            <Card className="shadow-none transition-colors hover:bg-muted/40">
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <div className="text-xs text-muted-foreground">{t.label}</div>
                  <div className="text-2xl font-bold">{t.value}</div>
                </div>
                <t.icon className="h-5 w-5 text-primary/75" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="rounded-2xl border-emerald-500/30 bg-emerald-500/5">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">POS Live Map &amp; City Footprint</CardTitle>
              <p className="text-xs text-muted-foreground">
                Live pharmacies across Pakistan with city-wise counts and terminal status.
              </p>
            </div>
          </div>
          <Link
            href="/pos-map"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Open Live Map
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
      </Card>
    </div>
  );
}
