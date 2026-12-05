import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Project from "@/models/Project";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { ensureAgentCodeForProfile, roundMoney } from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();

    // Sales Agents ALWAYS see only their own data. Super Admin may optionally pass ?agent_id= for preview.
    const targetAgentId =
      actor.isSuperAdmin && req.nextUrl.searchParams.get("agent_id")
        ? String(req.nextUrl.searchParams.get("agent_id")).trim()
        : actor.userId;

    const profile: any = await Profile.findOne({ id: targetAgentId }).lean();
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Sales Agent profile not found." }, { status: 404 });
    }

    const agentCode = profile.agent_code || (await ensureAgentCodeForProfile(profile.id));

    const [leads, payouts] = await Promise.all([
      SalesLead.find({ agent_user_id: profile.id }).sort({ created_at: -1 }).lean<any[]>(),
      AgentCommissionPayout.find({ agent_user_id: profile.id }).sort({ paid_at: -1, created_at: -1 }).lean<any[]>(),
    ]);

    const licenseIds = leads.map((l) => l.license_id).filter(Boolean);
    const projectIds = leads.map((l) => l.project_id).filter(Boolean);

    const [licenses, seats, projects] = await Promise.all([
      licenseIds.length ? License.find({ id: { $in: licenseIds } }).lean<any[]>() : [],
      licenseIds.length ? LicenseSeat.find({ license_id: { $in: licenseIds } }).lean<any[]>() : [],
      projectIds.length ? Project.find({ id: { $in: projectIds } }).lean<any[]>() : [],
    ]);

    const licenseMap = new Map(licenses.map((l) => [l.id, l]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const seatCountMap = new Map<string, number>();
    for (const s of seats) {
      seatCountMap.set(s.license_id, (seatCountMap.get(s.license_id) || 0) + 1);
    }

    const nowMs = Date.now();
    let comingLeads = 0;
    let completedLeads = 0;
    let rejectedLeads = 0;
    let totalDealVolume = 0;
    let totalCommissionEarned = 0;

    const enrichedLeads = leads.map((lead) => {
      const lic = licenseMap.get(lead.license_id);
      const proj = projectMap.get(lead.project_id);
      const isTrial = lic ? Boolean(lic.features?.is_trial) : lead.status !== "completed";
      const expMs = lic?.expires_at ? new Date(lic.expires_at).getTime() : null;
      const expired = Boolean(expMs && nowMs > expMs);

      let trialState: "active" | "expired" | "converted" | "suspended" = "active";
      if (lead.status === "completed" || !isTrial) trialState = "converted";
      else if (lic && lic.status !== "active") trialState = "suspended";
      else if (expired) trialState = "expired";

      if (lead.status === "completed") {
        completedLeads += 1;
        totalDealVolume = roundMoney(totalDealVolume + Number(lead.deal_amount || 0));
        totalCommissionEarned = roundMoney(totalCommissionEarned + Number(lead.commission_amount || 0));
      } else if (lead.status === "rejected") {
        rejectedLeads += 1;
      } else {
        comingLeads += 1;
      }

      return {
        id: lead.id,
        lead_code: lead.lead_code,
        license_id: lead.license_id,
        license_key: lead.license_key,
        client_name: lead.client_name,
        pharmacy_name: lead.pharmacy_name,
        phone: lead.phone || null,
        city: lead.city || null,
        status: lead.status,
        trial_state: trialState,
        is_trial: isTrial,
        trial_days: Number(lead.trial_days || 3),
        expires_at: lic?.expires_at || null,
        seats: lic?.seats || 1,
        seats_used: seatCountMap.get(lead.license_id) || 0,
        logo_url: lic?.branding?.logo_url || proj?.branding?.logo_url || null,
        deal_amount: Number(lead.deal_amount || 0),
        commission_pct: Number(lead.commission_pct || 0),
        commission_amount: Number(lead.commission_amount || 0),
        verified_days: lead.verified_days ?? null,
        completed_at: lead.completed_at || null,
        rejected_reason: lead.rejected_reason || null,
        admin_notes: lead.admin_notes || "",
        agent_notes: lead.agent_notes || "",
        created_at: lead.created_at,
      };
    });

    const totalCommissionPaid = roundMoney(
      payouts.reduce((sum, p) => sum + Number(p.amount || 0), 0)
    );
    const pendingCommission = roundMoney(Math.max(0, totalCommissionEarned - totalCommissionPaid));
    const totalLeads = leads.length;
    const conversionRate =
      totalLeads > 0 ? Math.round((completedLeads / totalLeads) * 1000) / 10 : 0;

    return NextResponse.json({
      ok: true,
      agent: {
        id: profile.id,
        agent_code: agentCode,
        name: profile.name,
        email: profile.email,
        phone: profile.phone || null,
        city: profile.city || null,
        status: profile.status || "active",
        default_commission_pct: Number(profile.default_commission_pct || 0),
        payout_account: profile.payout_account || null,
        joined_at: profile.created_at,
      },
      summary: {
        total_leads: totalLeads,
        coming_leads: comingLeads,
        completed_leads: completedLeads,
        rejected_leads: rejectedLeads,
        conversion_rate: conversionRate,
        total_deal_volume: totalDealVolume,
        total_commission_earned: totalCommissionEarned,
        total_commission_paid: totalCommissionPaid,
        pending_commission: pendingCommission,
      },
      leads: enrichedLeads,
      payouts: payouts.map((p) => ({
        id: p.id,
        payout_code: p.payout_code,
        amount: Number(p.amount || 0),
        method: p.method || "Bank Transfer",
        reference: p.reference || "",
        notes: p.notes || "",
        paid_at: p.paid_at,
        recorded_by_name: p.recorded_by_name || "Super Admin",
      })),
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to load sales agent dashboard" },
      { status }
    );
  }
}
