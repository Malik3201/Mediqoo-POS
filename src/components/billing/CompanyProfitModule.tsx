"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type PeriodKey = "this_month" | "last_month" | "this_year" | "all";

interface SummaryData {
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
    collected_timing: {
      for_current_period: number;
      for_past_arrears: number;
      for_future_advance: number;
      one_time_setup: number;
    };
    channels: { bank: number; wallet: number; cash: number; other: number };
    expected_this_period: number;
    expected_current_fixed: number;
    expected_current_per_invoice: number;
    past_overdue_arrears: number;
    unpaid_setup_fees: number;
    total_collectible: number;
    outstanding_total: number;
    commissions_paid_in_period: number;
    commissions_earned_in_period: number;
    commissions_paid_all: number;
    commissions_earned_all: number;
    commissions_pending_all: number;
    estimated_ai_cost_usd: number;
    estimated_ai_cost_pkr: number;
    net_cash_retained: number;
    net_after_earned_commission: number;
    estimated_net_profit: number;
  };
  collected_items: Array<{
    id: string;
    paid_at: string;
    client_name: string;
    project_name: string;
    source_label: string;
    timing: string;
    payment_method: string;
    payment_reference: string;
    receipt_number: string;
    amount: number;
  }>;
  expected_items: Array<{
    id: string;
    license_id: string;
    client_name: string;
    project_name: string;
    category_label: string;
    due_at: string | null;
    amount_due: number;
    amount_paid: number;
    remaining: number;
    status: string;
  }>;
  agents_breakdown: Array<{
    agent_user_id: string;
    agent_code: string;
    agent_name: string;
    deals_total: number;
    deals_in_period: number;
    deal_volume_total: number;
    earned_total: number;
    paid_in_period: number;
    paid_total: number;
    pending_payable: number;
    company_net_from_deals: number;
  }>;
  commission_payouts: Array<{
    id: string;
    agent_name: string;
    agent_code: string;
    voucher_number: string | null;
    method: string;
    paid_at: string;
    amount: number;
  }>;
}

const fmt = (n: number) => `Rs ${Math.round(Number(n) || 0).toLocaleString()}`;

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "this_year", label: "This Year" },
  { key: "all", label: "All Time" },
];

export function CompanyProfitModule({ refreshKey = 0 }: { refreshKey?: number }) {
  const [period, setPeriod] = useState<PeriodKey>("this_month");
  const [data, setData] = useState<SummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (p: PeriodKey) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/billing/company-summary?period=${p}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || "Failed to load company revenue breakdown.");
      setData(json);
    } catch (e: any) {
      setError(e?.message || "Could not load revenue breakdown.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [load, period, refreshKey]);

  const s = data?.summary;

  const sourceRows = s
    ? [
        { label: "Recurring Fixed (Monthly / Yearly)", amount: s.collected_sources.recurring_fixed, color: "bg-emerald-500" },
        { label: "Per-Invoice Usage", amount: s.collected_sources.per_invoice, color: "bg-blue-500" },
        { label: "Installation / Setup Fees", amount: s.collected_sources.installation_setup, color: "bg-violet-500" },
        { label: "Lifetime License Sales", amount: s.collected_sources.lifetime_sale, color: "bg-orange-500" },
        { label: "Advance / Early Renewals", amount: s.collected_sources.advance_or_other, color: "bg-amber-500" },
      ]
    : [];

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
      {/* Header & Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <TrendingUp className="h-5 w-5 text-emerald-600" />
            Company Revenue, Commissions &amp; Net Profit
          </h2>
          <p className="text-xs text-muted-foreground">
            Exact Rupee breakdown: where collected money came from, agent commissions paid/pending, and net cash retained by AivraSol.
            {data?.period_label ? ` · ${data.period_label}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <Button
              key={opt.key}
              type="button"
              size="sm"
              variant={period === opt.key ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setPeriod(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 px-2"
            disabled={loading}
            onClick={() => void load(period)}
            title="Refresh breakdown"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculating exact company revenue &amp; commissions…
        </div>
      ) : s ? (
        <>
          {/* 4 Unambiguous Executive KPI Cards */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-emerald-50/50 p-4 dark:bg-emerald-950/20">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <span>Gross Collected</span>
                <ArrowUpRight className="h-4 w-4" />
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-100">
                {fmt(s.gross_collected)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                {s.collected_count} payment(s) · Bank {fmt(s.channels.bank)} · Cash {fmt(s.channels.cash)}
              </div>
            </div>

            <div className="rounded-xl border bg-amber-50/50 p-4 dark:bg-amber-950/20">
              <div className="flex items-center justify-between text-xs font-medium text-amber-800 dark:text-amber-300">
                <span>Agent Commissions</span>
                <Users className="h-4 w-4" />
              </div>
              <div className="mt-1 text-2xl font-bold text-amber-900 dark:text-amber-100">
                −{fmt(s.commissions_paid_in_period)}
              </div>
              <div className="mt-1 text-[11px] text-amber-800/80 dark:text-amber-300/80">
                Paid this period · Pending payable: <strong>{fmt(s.commissions_pending_all)}</strong>
              </div>
            </div>

            <div className="rounded-xl border bg-slate-900 p-4 text-white">
              <div className="flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Net Retained by Company</span>
                <Wallet className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1 text-2xl font-bold text-white">
                {fmt(s.net_cash_retained)}
              </div>
              <div className="mt-1 text-[11px] text-slate-300">
                After paid comm.
                {s.estimated_ai_cost_pkr > 0
                  ? ` · Est. AI cost −${fmt(s.estimated_ai_cost_pkr)} → ${fmt(s.estimated_net_profit)}`
                  : ` · Zero Dr. Sara API cost`}
              </div>
            </div>

            <div className="rounded-xl border bg-rose-50/45 p-4 dark:bg-rose-950/20">
              <div className="flex items-center justify-between text-xs font-medium text-rose-800 dark:text-rose-300">
                <span>Expected &amp; Outstanding</span>
                <AlertCircle className="h-4 w-4" />
              </div>
              <div className="mt-1 text-2xl font-bold text-rose-700 dark:text-rose-200">
                {fmt(s.outstanding_total)}
              </div>
              <div className="mt-1 text-[11px] text-rose-800/80 dark:text-rose-300/80">
                Period Expected: <strong>{fmt(s.expected_this_period)}</strong> · Overdue: {fmt(s.past_overdue_arrears)}
              </div>
            </div>
          </div>

          {/* Crystal-Clear Auto-Explanation When Collected > Expected */}
          {data?.explanation_note && (
            <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                <strong>Why is Collected higher than Expected?</strong> {data.explanation_note}
              </span>
            </div>
          )}

          {/* Tabbed Detailed Views */}
          <Tabs defaultValue="overview" className="space-y-3">
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="overview" className="text-xs">Overview &amp; P&amp;L</TabsTrigger>
              <TabsTrigger value="collected" className="text-xs">
                Collected Details ({data?.collected_items.length || 0})
              </TabsTrigger>
              <TabsTrigger value="expected" className="text-xs">
                Expected &amp; Who Owes ({data?.expected_items.length || 0})
              </TabsTrigger>
              <TabsTrigger value="agents" className="text-xs">
                Agent Commissions ({data?.agents_breakdown.length || 0})
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: OVERVIEW & P&L */}
            <TabsContent value="overview" className="grid gap-4 lg:grid-cols-2">
              {/* Where Collected Money Came From */}
              <div className="rounded-xl border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Where Collected Came From
                  </h3>
                  <span className="font-mono text-xs font-bold">{fmt(s.gross_collected)}</span>
                </div>
                <div className="space-y-2.5">
                  {sourceRows.map((row) => {
                    const pct = s.gross_collected > 0 ? Math.round((row.amount / s.gross_collected) * 100) : 0;
                    return (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">{row.label}</span>
                          <span className="font-mono font-semibold">
                            {fmt(row.amount)} <span className="text-[10.5px] font-normal text-muted-foreground">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-3 gap-2 border-t pt-3 text-[11px]">
                  <div className="rounded-lg bg-muted/50 p-2">
                    <div className="text-muted-foreground flex items-center gap-1"><Building2 className="h-3 w-3" /> Bank</div>
                    <div className="font-mono font-bold">{fmt(s.channels.bank)}</div>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2">
                    <div className="text-muted-foreground flex items-center gap-1"><Wallet className="h-3 w-3" /> Wallet</div>
                    <div className="font-mono font-bold">{fmt(s.channels.wallet)}</div>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2">
                    <div className="text-muted-foreground flex items-center gap-1"><Banknote className="h-3 w-3" /> Cash</div>
                    <div className="font-mono font-bold">{fmt(s.channels.cash)}</div>
                  </div>
                </div>
              </div>

              {/* Net Profit Statement + Expected Pool */}
              <div className="space-y-3">
                <div className="rounded-xl border p-4 space-y-2 text-xs">
                  <h3 className="text-sm font-semibold mb-2">Company Net Profit Statement ({data?.period_label})</h3>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Gross Collected Revenue</span>
                    <span className="font-mono font-semibold text-emerald-700">+{fmt(s.gross_collected)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Less: Agent Commissions Paid</span>
                    <span className="font-mono font-semibold text-amber-700">−{fmt(s.commissions_paid_in_period)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2 font-bold text-sm">
                    <span>Net Cash Retained by Company</span>
                    <span className="font-mono">{fmt(s.net_cash_retained)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground pt-1">
                    <span>Less: Est. Dr. Sara AI API Cost (${s.estimated_ai_cost_usd.toFixed(3)})</span>
                    <span className="font-mono">−{fmt(s.estimated_ai_cost_pkr)}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                    <span>Estimated Net Profit</span>
                    <span className="font-mono">{fmt(s.estimated_net_profit)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-muted-foreground pt-1">
                    <span>Note: Pending Unpaid Agent Commissions (All-Time)</span>
                    <span className="font-mono font-semibold text-amber-700">{fmt(s.commissions_pending_all)}</span>
                  </div>
                </div>

                <div className="rounded-xl border p-4 space-y-1.5 text-xs">
                  <h3 className="text-sm font-semibold mb-1">Expected &amp; Collectible Breakdown</h3>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Recurring Fixed Due ({data?.period_label})</span>
                    <span className="font-mono">{fmt(s.expected_current_fixed)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Per-Invoice Usage Due ({data?.period_label})</span>
                    <span className="font-mono">{fmt(s.expected_current_per_invoice)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Prior-Month Overdue Arrears</span>
                    <span className="font-mono text-rose-600">{fmt(s.past_overdue_arrears)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Unpaid Installation / Lifetime Fees</span>
                    <span className="font-mono text-violet-700">{fmt(s.unpaid_setup_fees)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1.5 font-bold">
                    <span>Total Collectible Pool</span>
                    <span className="font-mono">{fmt(s.total_collectible)}</span>
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: COLLECTED DETAILS */}
            <TabsContent value="collected">
              <div className="max-h-80 overflow-y-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Pharmacy / Client</th>
                      <th className="py-2 px-3">Source</th>
                      <th className="py-2 px-3">Method &amp; Ref</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(data?.collected_items || []).map((it) => (
                      <tr key={it.id} className="hover:bg-muted/30">
                        <td className="py-2 px-3 whitespace-nowrap text-muted-foreground">
                          {new Date(it.paid_at).toLocaleDateString("en-GB")}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-semibold">{it.client_name}</div>
                          <div className="text-[10.5px] text-muted-foreground">{it.project_name}</div>
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant="outline" className="text-[10px]">{it.source_label}</Badge>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground">
                          {it.payment_method}
                          {it.payment_reference ? ` · ${it.payment_reference}` : ""}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                          {fmt(it.amount)}
                        </td>
                      </tr>
                    ))}
                    {(data?.collected_items.length || 0) === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No payments collected in this period.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            {/* TAB 3: EXPECTED & WHO OWES */}
            <TabsContent value="expected">
              <div className="max-h-80 overflow-y-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 px-3">Pharmacy / Client</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Due Date</th>
                      <th className="py-2 px-3 text-right">Due</th>
                      <th className="py-2 px-3 text-right">Paid</th>
                      <th className="py-2 px-3 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(data?.expected_items || []).map((it) => (
                      <tr key={it.id} className="hover:bg-muted/30">
                        <td className="py-2 px-3">
                          <div className="font-semibold">{it.client_name}</div>
                          <div className="text-[10.5px] text-muted-foreground">{it.project_name}</div>
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant={it.status === "overdue" ? "destructive" : "outline"} className="text-[10px]">
                            {it.category_label}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground whitespace-nowrap">
                          {it.due_at ? new Date(it.due_at).toLocaleDateString("en-GB") : "—"}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{fmt(it.amount_due)}</td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700">{fmt(it.amount_paid)}</td>
                        <td className={`py-2 px-3 text-right font-mono font-bold ${it.remaining > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {fmt(it.remaining)}
                        </td>
                      </tr>
                    ))}
                    {(data?.expected_items.length || 0) === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No expected or outstanding bills in this period.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            {/* TAB 4: AGENT COMMISSIONS IMPACT */}
            <TabsContent value="agents" className="space-y-3">
              <div className="max-h-72 overflow-y-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 px-3">Sales Agent</th>
                      <th className="py-2 px-3 text-right">Deals (Total / Period)</th>
                      <th className="py-2 px-3 text-right">Earned (All)</th>
                      <th className="py-2 px-3 text-right">Paid (Period)</th>
                      <th className="py-2 px-3 text-right">Pending Payable</th>
                      <th className="py-2 px-3 text-right">Company Net Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(data?.agents_breakdown || []).map((ag) => (
                      <tr key={ag.agent_user_id} className="hover:bg-muted/30">
                        <td className="py-2 px-3">
                          <div className="font-semibold">{ag.agent_name}</div>
                          <div className="font-mono text-[10.5px] text-muted-foreground">{ag.agent_code}</div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{ag.deals_total} / {ag.deals_in_period}</td>
                        <td className="py-2 px-3 text-right font-mono">{fmt(ag.earned_total)}</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-700">
                          <span className="inline-flex items-center gap-0.5"><ArrowDownRight className="h-3 w-3" />{fmt(ag.paid_in_period)}</span>
                        </td>
                        <td className={`py-2 px-3 text-right font-mono font-bold ${ag.pending_payable > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                          {fmt(ag.pending_payable)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                          {fmt(ag.company_net_from_deals)}
                        </td>
                      </tr>
                    ))}
                    {(data?.agents_breakdown.length || 0) === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No completed agent deals or payouts yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {(data?.commission_payouts.length || 0) > 0 && (
                <div className="text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Payouts in {data?.period_label}:</span>{" "}
                  {data?.commission_payouts.slice(0, 6).map((p) => `${p.agent_name} ${fmt(p.amount)}${p.voucher_number ? ` (${p.voucher_number})` : ""}`).join(" · ")}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </>
      ) : null}
    </div>
  );
}
