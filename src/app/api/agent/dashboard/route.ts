import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Project from "@/models/Project";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import UserRole from "@/models/UserRole";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import {
  computeAgentTier,
  ensureAgentCodeForProfile,
  getAgentNotificationEmail,
  roundMoney,
} from "@/lib/sales-agents";
import { resolveAgentAvatarUrl } from "@/lib/agent-avatars";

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

    const nowDate = new Date(nowMs);
    const monthStartMs = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1).getTime();
    let thisMonthDeals = 0;
    let thisMonthRevenue = 0;
    for (const l of leads) {
      if (l.status !== "completed") continue;
      const dtMs = new Date(l.completed_at || l.created_at).getTime();
      if (dtMs >= monthStartMs) {
        thisMonthDeals += 1;
        thisMonthRevenue = roundMoney(thisMonthRevenue + Number(l.deal_amount || 0));
      }
    }

    const avatarInfo = resolveAgentAvatarUrl({
      avatar_url: profile.avatar_url,
      anime_avatar_id: profile.anime_avatar_id,
      agent_code: agentCode,
      id: profile.id,
    });
    const tier = computeAgentTier(completedLeads, profile.commission_tier);

    // Build unseen Congratulations Popup queue (only completed leads with congrats_popup_seen_at == null)
    const pendingCongrats = leads
      .filter((l) => l.status === "completed" && !l.congrats_popup_seen_at && l.congrats_code)
      .sort((a, b) => new Date(a.completed_at || a.created_at).getTime() - new Date(b.completed_at || b.created_at).getTime())
      .map((lead) => ({
        lead_id: lead.id,
        lead_code: lead.lead_code,
        congrats_code: lead.congrats_code,
        pharmacy_name: lead.pharmacy_name,
        client_name: lead.client_name,
        city: lead.city || null,
        deal_amount: Number(lead.deal_amount || 0),
        commission_pct: Number(lead.commission_pct || 0),
        commission_amount: Number(lead.commission_amount || 0),
        verified_days: lead.verified_days ?? null,
        verified_seats: Number(lead.verified_seats || 1),
        completed_at: lead.completed_at || lead.updated_at,
        congrats_email_status: lead.congrats_email_status || "not_sent",
        congrats_email_recipient: lead.congrats_email_recipient || null,
        agent: {
          id: profile.id,
          agent_code: agentCode,
          name: profile.name,
          designation: profile.designation || "Sales Executive",
          avatar_url: profile.avatar_url || null,
          anime_avatar_id: profile.anime_avatar_id || avatarInfo.anime.id,
          resolved_avatar: avatarInfo.src,
          tier,
        },
        stats: {
          completed_leads: completedLeads,
          total_commission_earned: totalCommissionEarned,
          pending_commission: pendingCommission,
        },
      }));

    // Compact motivational Leaderboard across active agents (rank, first name/code, deals, revenue)
    let leaderboard: Array<{
      rank: number;
      agent_code: string;
      name: string;
      deals: number;
      revenue: number;
      resolved_avatar: string;
      is_self: boolean;
    }> = [];
    try {
      const roleRows: any[] = await UserRole.find({ role: "sales_agent" }).select("user_id").lean();
      const ids = Array.from(new Set(roleRows.map((r) => String(r.user_id)).filter(Boolean)));
      if (ids.length > 0) {
        const [allAgentProfiles, allCompleted]: [any[], any[]] = await Promise.all([
          Profile.find({ id: { $in: ids }, status: { $ne: "disabled" } })
            .select("id name agent_code avatar_url anime_avatar_id")
            .lean(),
          SalesLead.find({ status: "completed", agent_user_id: { $in: ids } })
            .select("agent_user_id deal_amount")
            .lean(),
        ]);
        const boardMap = new Map<string, { deals: number; revenue: number }>();
        for (const cl of allCompleted) {
          const cur = boardMap.get(cl.agent_user_id) || { deals: 0, revenue: 0 };
          cur.deals += 1;
          cur.revenue = roundMoney(cur.revenue + Number(cl.deal_amount || 0));
          boardMap.set(cl.agent_user_id, cur);
        }
        leaderboard = allAgentProfiles
          .map((ap) => {
            const m = boardMap.get(ap.id) || { deals: 0, revenue: 0 };
            const av = resolveAgentAvatarUrl(ap);
            return {
              rank: 0,
              agent_code: ap.agent_code || "AGT",
              name: ap.name,
              deals: m.deals,
              revenue: m.revenue,
              resolved_avatar: av.src,
              is_self: ap.id === profile.id,
            };
          })
          .sort((a, b) => b.deals - a.deals || b.revenue - a.revenue)
          .slice(0, 5)
          .map((item, idx) => ({ ...item, rank: idx + 1 }));
      }
    } catch {
      // Non-fatal
    }

    return NextResponse.json({
      ok: true,
      agent: {
        id: profile.id,
        agent_code: agentCode,
        name: profile.name,
        email: profile.email,
        notification_email: profile.notification_email || "",
        effective_notification_email: getAgentNotificationEmail(profile),
        phone: profile.phone || null,
        city: profile.city || null,
        cnic: profile.cnic || "",
        designation: profile.designation || "Sales Executive",
        avatar_url: profile.avatar_url || null,
        anime_avatar_id: profile.anime_avatar_id || avatarInfo.anime.id,
        resolved_avatar: avatarInfo.src,
        tier,
        monthly_target_deals: Number(profile.monthly_target_deals || 0),
        monthly_target_revenue: Number(profile.monthly_target_revenue || 0),
        this_month_deals: thisMonthDeals,
        this_month_revenue: thisMonthRevenue,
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
        this_month_deals: thisMonthDeals,
        this_month_revenue: thisMonthRevenue,
      },
      pending_congrats: pendingCongrats,
      leaderboard,
      leads: enrichedLeads.map((el) => {
        const raw = leads.find((l) => l.id === el.id);
        return {
          ...el,
          congrats_code: raw?.congrats_code || null,
          congrats_email_status: raw?.congrats_email_status || "not_sent",
          follow_up_date: raw?.follow_up_date || null,
        };
      }),
      payouts: payouts.map((p) => ({
        id: p.id,
        payout_code: p.payout_code,
        voucher_number: p.voucher_number || null,
        voucher_issued_at: p.voucher_issued_at || null,
        verification_hash: p.verification_hash || null,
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
