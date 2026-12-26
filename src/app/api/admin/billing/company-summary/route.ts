import { NextRequest, NextResponse } from "next/server";
import { startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear } from "date-fns";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import Client from "@/models/Client";
import Project from "@/models/Project";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import LicensePayment from "@/models/LicensePayment";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import DrSaraUsageLog from "@/models/DrSaraUsageLog";
import { isSetupPayment, isRecurringBillingEnabled, deriveOutstanding } from "@/lib/billing";
import { USD_TO_PKR } from "@/lib/ai/dr-sara-quota";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

function resolvePeriodRange(period: string, fromParam?: string | null, toParam?: string | null) {
  const now = new Date();
  if (period === "last_month") {
    const lm = subMonths(now, 1);
    return {
      label: lm.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      start: startOfMonth(lm),
      end: endOfMonth(lm),
      isAll: false,
    };
  }
  if (period === "this_year") {
    return {
      label: String(now.getFullYear()),
      start: startOfYear(now),
      end: endOfYear(now),
      isAll: false,
    };
  }
  if (period === "custom" && fromParam && toParam) {
    return {
      label: `${fromParam} → ${toParam}`,
      start: new Date(`${fromParam}T00:00:00.000`),
      end: new Date(`${toParam}T23:59:59.999`),
      isAll: false,
    };
  }
  if (period === "all") {
    return {
      label: "All Time",
      start: new Date(2020, 0, 1, 0, 0, 0, 0),
      end: new Date(2099, 11, 31, 23, 59, 59, 999),
      isAll: true,
    };
  }
  // Default: this_month
  return {
    label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    start: startOfMonth(now),
    end: endOfMonth(now),
    isAll: false,
  };
}

function classifyPaymentChannel(method?: string | null): "bank" | "wallet" | "cash" | "other" {
  const m = String(method || "").toLowerCase();
  if (m.includes("cash") && !m.includes("jazz") && !m.includes("easy")) return "cash";
  if (m.includes("jazz") || m.includes("easy") || m.includes("wallet") || m.includes("sada") || m.includes("naya")) {
    return "wallet";
  }
  if (m.includes("bank") || m.includes("transfer") || m.includes("raast") || m.includes("ibft") || m.includes("online") || m.includes("cheque")) {
    return "bank";
  }
  return "other";
}

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdminRequest(req);
    await connectToDatabase();

    const periodKey = (req.nextUrl.searchParams.get("period") || "this_month").toLowerCase();
    const range = resolvePeriodRange(
      periodKey,
      req.nextUrl.searchParams.get("from"),
      req.nextUrl.searchParams.get("to")
    );
    const startMs = range.start.getTime();
    const endMs = range.end.getTime();

    const startDayKey = range.start.toISOString().slice(0, 10);
    const endDayKey = range.end.toISOString().slice(0, 10);

    const [licenses, clients, projects, periods, payments, leads, payouts, aiUsage] = await Promise.all([
      License.find({}).lean<any[]>(),
      Client.find({}).select("id name contact_name contact_phone").lean<any[]>(),
      Project.find({}).select("id name").lean<any[]>(),
      LicenseBillingPeriod.find({}).lean<any[]>(),
      LicensePayment.find({}).sort({ paid_at: -1 }).lean<any[]>(),
      SalesLead.find({ status: "completed" }).lean<any[]>(),
      AgentCommissionPayout.find({}).sort({ paid_at: -1 }).lean<any[]>(),
      DrSaraUsageLog.find(
        range.isAll ? {} : { day_key: { $gte: startDayKey, $lte: endDayKey } }
      )
        .select("estimated_cost_usd voice_seconds_used vision_scans_used day_key")
        .lean<any[]>(),
    ]);

    const licenseMap = new Map(licenses.map((l) => [String(l.id), l]));
    const clientMap = new Map(clients.map((c) => [String(c.id), c]));
    const projectMap = new Map(projects.map((p) => [String(p.id), p]));
    const periodMap = new Map(periods.map((bp) => [String(bp.id), bp]));

    // 1. COLLECTED BREAKDOWN (exact Rupee reconciliation — sum of sources ALWAYS equals gross_collected!)
    const collectedSources = {
      recurring_fixed: 0,
      per_invoice: 0,
      installation_setup: 0,
      lifetime_sale: 0,
      advance_or_other: 0,
    };
    const collectedTiming = {
      for_current_period: 0,
      for_past_arrears: 0,
      for_future_advance: 0,
      one_time_setup: 0,
    };
    const channels = { bank: 0, wallet: 0, cash: 0, other: 0 };

    const collectedItems: any[] = [];
    let grossCollected = 0;

    for (const p of payments) {
      const amt = round2(Number(p.amount_paid || 0));
      if (amt <= 0) continue;
      const paidAt = p.paid_at ? new Date(p.paid_at) : new Date(p.created_at || Date.now());
      const paidMs = paidAt.getTime();
      if (!range.isAll && (paidMs < startMs || paidMs > endMs)) continue;

      const lic = licenseMap.get(String(p.license_id));
      const cli = clientMap.get(String(p.client_id || lic?.client_id || ""));
      const proj = projectMap.get(String(lic?.project_id || ""));
      const bp = periodMap.get(String(p.billing_period_id || ""));

      let source: keyof typeof collectedSources = "recurring_fixed";
      let sourceLabel = "Recurring Fixed";
      let timing: keyof typeof collectedTiming = "for_current_period";

      if (p.action === "lifetime_activation") {
        source = "lifetime_sale";
        sourceLabel = "Lifetime License";
        timing = "one_time_setup";
      } else if (isSetupPayment(p)) {
        source = "installation_setup";
        sourceLabel = "Installation / Setup";
        timing = "one_time_setup";
      } else {
        const isPerInv =
          bp?.billing_model === "per_invoice" || lic?.billing?.model === "per_invoice";
        if (bp?.due_at) {
          const dueMs = new Date(bp.due_at).getTime();
          if (dueMs > endMs && !range.isAll) timing = "for_future_advance";
          else if (dueMs < startMs && !range.isAll) timing = "for_past_arrears";
          else timing = "for_current_period";
        }
        if (timing === "for_future_advance") {
          source = "advance_or_other";
          sourceLabel = "Advance / Early Renewal";
        } else if (isPerInv) {
          source = "per_invoice";
          sourceLabel = "Per-Invoice Usage";
        } else {
          source = "recurring_fixed";
          sourceLabel = "Recurring Fixed";
        }
      }

      collectedSources[source] = round2(collectedSources[source] + amt);
      collectedTiming[timing] = round2(collectedTiming[timing] + amt);
      const ch = classifyPaymentChannel(p.payment_method);
      channels[ch] = round2(channels[ch] + amt);
      grossCollected = round2(grossCollected + amt);

      collectedItems.push({
        id: String(p.id),
        paid_at: paidAt.toISOString(),
        client_name: String(cli?.name || "Pharmacy Client"),
        project_name: String(proj?.name || "AivraSol POS"),
        license_key: String(lic?.license_key || ""),
        source,
        source_label: sourceLabel,
        timing,
        payment_method: String(p.payment_method || "Other"),
        payment_reference: String(p.payment_reference || ""),
        receipt_number: String(p.receipt_number || ""),
        amount: amt,
        currency: String(p.currency || lic?.billing?.currency || "PKR"),
      });
    }

    // 2. EXPECTED & OUTSTANDING POOL (with exact who-owes breakdown!)
    let expectedCurrentFixed = 0;
    let expectedCurrentPerInvoice = 0;
    let pastOverdueArrears = 0;
    let unpaidSetupFees = 0;
    let totalOutstandingAll = 0;

    const expectedItems: any[] = [];

    for (const bp of periods) {
      const lic = licenseMap.get(String(bp.license_id));
      if (!lic?.billing?.enabled || !isRecurringBillingEnabled(lic.billing)) continue;
      const cli = clientMap.get(String(bp.client_id || lic.client_id || ""));
      const proj = projectMap.get(String(lic.project_id || ""));

      const dueAt = bp.due_at ? new Date(bp.due_at) : null;
      const dueMs = dueAt ? dueAt.getTime() : 0;
      const amountDue = round2(Number(bp.amount_due || 0));
      const amountPaid = round2(Number(bp.amount_paid || 0));
      const remaining =
        bp.billing_model === "per_invoice"
          ? round2(Math.max(0, Number(bp.amount_due || 0) - Number(bp.amount_paid || 0)))
          : bp.status === "unpaid" || bp.status === "partially_paid" || bp.status === "overdue"
          ? round2(Math.max(0, deriveOutstanding(amountDue, [], amountPaid)))
          : 0;

      const isPerInv = bp.billing_model === "per_invoice" || lic?.billing?.model === "per_invoice";
      const inCurrentPeriod = range.isAll || (dueMs >= startMs && dueMs <= endMs);
      const isPastDue = !range.isAll && dueMs < startMs && remaining > 0;

      if (inCurrentPeriod) {
        if (isPerInv) expectedCurrentPerInvoice = round2(expectedCurrentPerInvoice + amountDue);
        else expectedCurrentFixed = round2(expectedCurrentFixed + amountDue);
      }
      if (isPastDue) {
        pastOverdueArrears = round2(pastOverdueArrears + remaining);
      }
      if (remaining > 0) {
        totalOutstandingAll = round2(totalOutstandingAll + remaining);
      }

      if (inCurrentPeriod || remaining > 0) {
        expectedItems.push({
          id: String(bp.id),
          license_id: String(lic.id),
          client_name: String(cli?.name || "Pharmacy Client"),
          project_name: String(proj?.name || "AivraSol POS"),
          category: isPastDue
            ? "past_overdue"
            : isPerInv
            ? "per_invoice"
            : "recurring_fixed",
          category_label: isPastDue
            ? "Overdue Arrear"
            : isPerInv
            ? "Per-Invoice Usage"
            : "Recurring Fixed",
          due_at: dueAt ? dueAt.toISOString() : null,
          amount_due: amountDue,
          amount_paid: amountPaid,
          remaining,
          status: remaining <= 0 ? "paid" : isPastDue ? "overdue" : amountPaid > 0 ? "partially_paid" : "unpaid",
          currency: String(bp.currency || lic.billing?.currency || "PKR"),
        });
      }
    }

    // Add unpaid Installation / Lifetime setup fees (matching Billing & Renewals page exactly!)
    for (const lic of licenses) {
      if (!lic?.billing?.enabled) continue;
      const setupType = lic.billing?.setup_type || "none";
      if (setupType === "none") continue;
      const setupFee = round2(
        setupType === "lifetime"
          ? Number(lic.billing?.lifetime_amount || 0)
          : Number(lic.billing?.installation_charges || 0)
      );
      const setupPaid = round2(Number(lic.billing?.setup_paid_amount || 0));
      const setupRem = round2(Math.max(0, setupFee - setupPaid));
      if (setupRem <= 0) continue;

      const isRecurring = isRecurringBillingEnabled(lic.billing);
      // Avoid double-counting setup if recurring already tracks setup separately: add non-recurring setup balances
      if (!isRecurring) {
        unpaidSetupFees = round2(unpaidSetupFees + setupRem);
        totalOutstandingAll = round2(totalOutstandingAll + setupRem);
      }

      const cli = clientMap.get(String(lic.client_id || ""));
      const proj = projectMap.get(String(lic.project_id || ""));
      expectedItems.push({
        id: `setup-${lic.id}`,
        license_id: String(lic.id),
        client_name: String(cli?.name || "Pharmacy Client"),
        project_name: String(proj?.name || "AivraSol POS"),
        category: setupType === "lifetime" ? "lifetime_sale" : "installation_setup",
        category_label: setupType === "lifetime" ? "Lifetime Setup Balance" : "Installation Balance",
        due_at: lic.issued_at ? new Date(lic.issued_at).toISOString() : null,
        amount_due: setupFee,
        amount_paid: setupPaid,
        remaining: setupRem,
        status: setupPaid > 0 ? "partially_paid" : "unpaid",
        currency: String(lic.billing?.currency || "PKR"),
      });
    }

    expectedItems.sort((a, b) => b.remaining - a.remaining);

    // 3. AGENT COMMISSIONS & COMPANY NET PROFIT
    let commissionsEarnedAll = 0;
    let commissionsEarnedInPeriod = 0;
    let commissionsPaidAll = 0;
    let commissionsPaidInPeriod = 0;

    const agentMap = new Map<
      string,
      {
        agent_user_id: string;
        agent_code: string;
        agent_name: string;
        deals_total: number;
        deals_in_period: number;
        deal_volume_total: number;
        earned_total: number;
        earned_in_period: number;
        paid_total: number;
        paid_in_period: number;
      }
    >();

    const ensureAgent = (id: string, code: string, name: string) => {
      let row = agentMap.get(id);
      if (!row) {
        row = {
          agent_user_id: id,
          agent_code: code || "",
          agent_name: name || "Sales Agent",
          deals_total: 0,
          deals_in_period: 0,
          deal_volume_total: 0,
          earned_total: 0,
          earned_in_period: 0,
          paid_total: 0,
          paid_in_period: 0,
        };
        agentMap.set(id, row);
      }
      return row;
    };

    for (const lead of leads) {
      const cAmt = round2(Number(lead.commission_amount || 0));
      const dAmt = round2(Number(lead.deal_amount || 0));
      const completedAt = lead.completed_at ? new Date(lead.completed_at) : new Date(lead.created_at || Date.now());
      const inPeriod = range.isAll || (completedAt.getTime() >= startMs && completedAt.getTime() <= endMs);
      commissionsEarnedAll = round2(commissionsEarnedAll + cAmt);
      if (inPeriod) commissionsEarnedInPeriod = round2(commissionsEarnedInPeriod + cAmt);

      const ag = ensureAgent(String(lead.agent_user_id), String(lead.agent_code || ""), String(lead.agent_name || "Sales Agent"));
      ag.deals_total += 1;
      ag.deal_volume_total = round2(ag.deal_volume_total + dAmt);
      ag.earned_total = round2(ag.earned_total + cAmt);
      if (inPeriod) {
        ag.deals_in_period += 1;
        ag.earned_in_period = round2(ag.earned_in_period + cAmt);
      }
    }

    const commissionPayoutItems: any[] = [];
    for (const pay of payouts) {
      const pAmt = round2(Number(pay.amount || 0));
      const paidAt = pay.paid_at ? new Date(pay.paid_at) : new Date(pay.created_at || Date.now());
      const inPeriod = range.isAll || (paidAt.getTime() >= startMs && paidAt.getTime() <= endMs);
      commissionsPaidAll = round2(commissionsPaidAll + pAmt);
      if (inPeriod) {
        commissionsPaidInPeriod = round2(commissionsPaidInPeriod + pAmt);
        commissionPayoutItems.push({
          id: String(pay.id),
          agent_name: String(pay.agent_name || "Sales Agent"),
          agent_code: String(pay.agent_code || ""),
          voucher_number: pay.voucher_number || null,
          method: String(pay.method || "Bank Transfer"),
          paid_at: paidAt.toISOString(),
          amount: pAmt,
        });
      }
      const ag = ensureAgent(String(pay.agent_user_id), String(pay.agent_code || ""), String(pay.agent_name || "Sales Agent"));
      ag.paid_total = round2(ag.paid_total + pAmt);
      if (inPeriod) ag.paid_in_period = round2(ag.paid_in_period + pAmt);
    }

    const commissionsPendingAll = round2(Math.max(0, commissionsEarnedAll - commissionsPaidAll));

    const agentsBreakdown = Array.from(agentMap.values())
      .map((a) => ({
        ...a,
        pending_payable: round2(Math.max(0, a.earned_total - a.paid_total)),
        company_net_from_deals: round2(Math.max(0, a.deal_volume_total - a.earned_total)),
      }))
      .sort((a, b) => b.earned_total - a.earned_total);

    // 4. ESTIMATED AI API COST (Dr. Sara Usage inside period)
    const aiCostUsd = aiUsage.reduce((s, r) => s + Number(r.estimated_cost_usd || 0), 0);
    const estimatedAiCostPkr = Math.round(aiCostUsd * USD_TO_PKR);

    // 5. EXECUTIVE PROFIT & EXPLANATION
    const expectedThisPeriod = round2(expectedCurrentFixed + expectedCurrentPerInvoice);
    const totalCollectible = round2(expectedThisPeriod + pastOverdueArrears + unpaidSetupFees);
    const netCashRetained = round2(grossCollected - commissionsPaidInPeriod);
    const netAfterEarnedCommission = round2(grossCollected - commissionsEarnedInPeriod);
    const estimatedNetProfit = round2(netCashRetained - estimatedAiCostPkr);

    const extraFromNonCurrent = round2(
      collectedTiming.one_time_setup + collectedTiming.for_future_advance + collectedTiming.for_past_arrears
    );
    let explanationNote = "";
    if (!range.isAll && grossCollected > expectedThisPeriod && extraFromNonCurrent > 0) {
      const parts: string[] = [];
      if (collectedTiming.one_time_setup > 0) {
        parts.push(`Rs ${collectedTiming.one_time_setup.toLocaleString()} Installation/Lifetime fees`);
      }
      if (collectedTiming.for_future_advance > 0) {
        parts.push(`Rs ${collectedTiming.for_future_advance.toLocaleString()} advance/early renewals`);
      }
      if (collectedTiming.for_past_arrears > 0) {
        parts.push(`Rs ${collectedTiming.for_past_arrears.toLocaleString()} prior-month arrears`);
      }
      explanationNote = `Collected (Rs ${grossCollected.toLocaleString()}) exceeds This Period's Recurring Expected (Rs ${expectedThisPeriod.toLocaleString()}) because it includes ${parts.join(" + ")}.`;
    }

    return NextResponse.json({
      ok: true,
      period: periodKey,
      period_label: range.label,
      explanation_note: explanationNote,
      summary: {
        gross_collected: grossCollected,
        collected_count: collectedItems.length,
        collected_sources: collectedSources,
        collected_timing: collectedTiming,
        channels,
        expected_this_period: expectedThisPeriod,
        expected_current_fixed: expectedCurrentFixed,
        expected_current_per_invoice: expectedCurrentPerInvoice,
        past_overdue_arrears: pastOverdueArrears,
        unpaid_setup_fees: unpaidSetupFees,
        total_collectible: totalCollectible,
        outstanding_total: totalOutstandingAll,
        commissions_paid_in_period: commissionsPaidInPeriod,
        commissions_earned_in_period: commissionsEarnedInPeriod,
        commissions_paid_all: commissionsPaidAll,
        commissions_earned_all: commissionsEarnedAll,
        commissions_pending_all: commissionsPendingAll,
        estimated_ai_cost_usd: Number(aiCostUsd.toFixed(4)),
        estimated_ai_cost_pkr: estimatedAiCostPkr,
        net_cash_retained: netCashRetained,
        net_after_earned_commission: netAfterEarnedCommission,
        estimated_net_profit: estimatedNetProfit,
      },
      collected_items: collectedItems,
      expected_items: expectedItems,
      agents_breakdown: agentsBreakdown,
      commission_payouts: commissionPayoutItems,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load company billing summary." }, { status });
  }
}
