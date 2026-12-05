import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import UserRole from "@/models/UserRole";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Project from "@/models/Project";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import {
  AdminAuthError,
  ensureSystemAdminRoles,
  requireSuperAdminRequest,
} from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import {
  allocateNextAgentCode,
  ensureAgentCodeForProfile,
  roundMoney,
} from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireSuperAdminRequest(req);
    await connectToDatabase();
    await ensureSystemAdminRoles();

    const agentRoleRows = (await UserRole.find({ role: "sales_agent" }).lean()) as any[];
    const agentUserIds = Array.from(new Set(agentRoleRows.map((r) => String(r.user_id)).filter(Boolean)));

    const [profiles, leads, payouts] = await Promise.all([
      agentUserIds.length
        ? Profile.find({ id: { $in: agentUserIds } }).sort({ created_at: -1 }).lean<any[]>()
        : [],
      SalesLead.find({}).sort({ created_at: -1 }).lean<any[]>(),
      AgentCommissionPayout.find({}).sort({ paid_at: -1, created_at: -1 }).lean<any[]>(),
    ]);

    // Ensure every sales agent has an Agent ID (AGT-XXXX)
    for (const p of profiles) {
      if (!p.agent_code) {
        p.agent_code = await ensureAgentCodeForProfile(p.id);
      }
    }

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

    // Aggregate metrics per agent
    const statsByAgent = new Map<
      string,
      {
        coming_leads: number;
        completed_leads: number;
        rejected_leads: number;
        total_deal_volume: number;
        commission_earned: number;
        commission_paid: number;
      }
    >();
    const ensureStats = (agentId: string) => {
      let s = statsByAgent.get(agentId);
      if (!s) {
        s = {
          coming_leads: 0,
          completed_leads: 0,
          rejected_leads: 0,
          total_deal_volume: 0,
          commission_earned: 0,
          commission_paid: 0,
        };
        statsByAgent.set(agentId, s);
      }
      return s;
    };

    const nowMs = Date.now();
    let totalComingLeads = 0;
    let totalCompletedLeads = 0;
    let totalRejectedLeads = 0;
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

      const st = ensureStats(lead.agent_user_id);
      if (lead.status === "completed") {
        st.completed_leads += 1;
        st.total_deal_volume = roundMoney(st.total_deal_volume + Number(lead.deal_amount || 0));
        st.commission_earned = roundMoney(st.commission_earned + Number(lead.commission_amount || 0));
        totalCompletedLeads += 1;
        totalDealVolume = roundMoney(totalDealVolume + Number(lead.deal_amount || 0));
        totalCommissionEarned = roundMoney(totalCommissionEarned + Number(lead.commission_amount || 0));
      } else if (lead.status === "rejected") {
        st.rejected_leads += 1;
        totalRejectedLeads += 1;
      } else {
        st.coming_leads += 1;
        totalComingLeads += 1;
      }

      return {
        id: lead.id,
        lead_code: lead.lead_code,
        agent_user_id: lead.agent_user_id,
        agent_code: lead.agent_code,
        agent_name: lead.agent_name,
        license_id: lead.license_id,
        license_key: lead.license_key,
        client_id: lead.client_id,
        project_id: lead.project_id,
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
        verified_seats: lead.verified_seats ?? 1,
        completed_at: lead.completed_at || null,
        completed_by_name: lead.completed_by_name || null,
        rejected_at: lead.rejected_at || null,
        rejected_reason: lead.rejected_reason || null,
        admin_notes: lead.admin_notes || "",
        agent_notes: lead.agent_notes || "",
        created_at: lead.created_at,
      };
    });

    let totalCommissionPaid = 0;
    for (const p of payouts) {
      const amt = Number(p.amount || 0);
      totalCommissionPaid = roundMoney(totalCommissionPaid + amt);
      const st = ensureStats(p.agent_user_id);
      st.commission_paid = roundMoney(st.commission_paid + amt);
    }

    const enrichedAgents = profiles.map((p) => {
      const st = ensureStats(p.id);
      const pending = roundMoney(Math.max(0, st.commission_earned - st.commission_paid));
      const totalAgentLeads = st.coming_leads + st.completed_leads + st.rejected_leads;
      return {
        id: p.id,
        agent_code: p.agent_code,
        name: p.name,
        email: p.email,
        phone: p.phone || "",
        city: p.city || "",
        status: p.status || "active",
        default_commission_pct: Number(p.default_commission_pct || 0),
        payout_account: p.payout_account || "",
        notes: p.notes || "",
        last_login_at: p.last_login_at || null,
        created_at: p.created_at,
        total_leads: totalAgentLeads,
        coming_leads: st.coming_leads,
        completed_leads: st.completed_leads,
        rejected_leads: st.rejected_leads,
        total_deal_volume: st.total_deal_volume,
        commission_earned: st.commission_earned,
        commission_paid: st.commission_paid,
        pending_commission: pending,
      };
    });

    return NextResponse.json({
      ok: true,
      summary: {
        total_agents: enrichedAgents.length,
        active_agents: enrichedAgents.filter((a) => a.status === "active").length,
        coming_leads: totalComingLeads,
        completed_leads: totalCompletedLeads,
        rejected_leads: totalRejectedLeads,
        total_deal_volume: totalDealVolume,
        total_commission_earned: totalCommissionEarned,
        total_commission_paid: totalCommissionPaid,
        pending_commission: roundMoney(Math.max(0, totalCommissionEarned - totalCommissionPaid)),
      },
      agents: enrichedAgents,
      leads: enrichedLeads,
      payouts: payouts.map((p) => ({
        id: p.id,
        payout_code: p.payout_code,
        agent_user_id: p.agent_user_id,
        agent_code: p.agent_code,
        agent_name: p.agent_name,
        amount: Number(p.amount || 0),
        method: p.method || "Bank Transfer",
        reference: p.reference || "",
        notes: p.notes || "",
        paid_at: p.paid_at,
        recorded_by_name: p.recorded_by_name || "Super Admin",
        created_at: p.created_at,
      })),
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load sales agents" }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();
    await ensureSystemAdminRoles();

    const body = await req.json();
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const phone = String(body?.phone || "").trim();
    const city = String(body?.city || "").trim();
    const payoutAccount = String(body?.payout_account || "").trim();
    const notes = String(body?.notes || "").trim();
    const defaultCommPct = Math.min(100, Math.max(0, Number(body?.default_commission_pct || 0)));

    if (!name || name.length < 2) {
      return NextResponse.json({ ok: false, error: "Sales Agent name is required." }, { status: 400 });
    }
    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "A valid email address is required." }, { status: 400 });
    }
    if (!password || password.length < 6) {
      return NextResponse.json({ ok: false, error: "Password must be at least 6 characters." }, { status: 400 });
    }

    const masterEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    if (masterEmail && email === masterEmail) {
      return NextResponse.json({ ok: false, error: "This email is reserved for Master Super Admin." }, { status: 409 });
    }

    const existing = await Profile.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json({ ok: false, error: "An account with this email already exists." }, { status: 409 });
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    const agentCode = await allocateNextAgentCode();

    await Profile.create({
      id: userId,
      name,
      email,
      password_hash: passwordHash,
      status: "active",
      agent_code: agentCode,
      phone: phone || undefined,
      city: city || undefined,
      default_commission_pct: defaultCommPct,
      payout_account: payoutAccount || undefined,
      notes: notes || undefined,
      created_by: actor.userId,
      created_by_name: actor.name,
    });

    await UserRole.create({
      user_id: userId,
      role: "sales_agent",
    });

    await recordAdminActivity({
      actor,
      action: "sales_agent.create",
      entity_type: "sales_agent",
      entity_id: userId,
      summary: `Created Sales Agent "${name}" (${agentCode}, ${email}, Default Comm: ${defaultCommPct}%)`,
      metadata: { agent_code: agentCode, name, email, phone, default_commission_pct: defaultCommPct },
    });

    return NextResponse.json(
      {
        ok: true,
        agent: {
          id: userId,
          agent_code: agentCode,
          name,
          email,
          phone,
          city,
          default_commission_pct: defaultCommPct,
          payout_account: payoutAccount,
          status: "active",
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to create Sales Agent" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const body = await req.json();
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Agent id is required." }, { status: 400 });
    }

    const profile: any = await Profile.findOne({ id });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Sales Agent not found." }, { status: 404 });
    }

    const changes: string[] = [];
    if (typeof body.name === "string" && body.name.trim().length >= 2 && body.name.trim() !== profile.name) {
      profile.name = body.name.trim();
      changes.push("name");
    }
    if (typeof body.phone === "string") {
      profile.phone = body.phone.trim();
      changes.push("phone");
    }
    if (typeof body.city === "string") {
      profile.city = body.city.trim();
      changes.push("city");
    }
    if (typeof body.payout_account === "string") {
      profile.payout_account = body.payout_account.trim();
      changes.push("payout_account");
    }
    if (typeof body.notes === "string") {
      profile.notes = body.notes.trim();
      changes.push("notes");
    }
    if (body.default_commission_pct !== undefined) {
      const pct = Math.min(100, Math.max(0, Number(body.default_commission_pct || 0)));
      profile.default_commission_pct = pct;
      changes.push(`default_commission_pct=${pct}%`);
    }
    if (body.status === "active" || body.status === "disabled") {
      profile.status = body.status;
      changes.push(`status=${body.status}`);
    }
    if (typeof body.password === "string" && body.password.trim().length > 0) {
      if (body.password.length < 6) {
        return NextResponse.json({ ok: false, error: "Password must be at least 6 characters." }, { status: 400 });
      }
      profile.password_hash = await bcrypt.hash(body.password, 10);
      changes.push("password");
    }

    if (!profile.agent_code) {
      profile.agent_code = await allocateNextAgentCode();
    }

    await profile.save();

    if (changes.includes("name")) {
      await Promise.all([
        SalesLead.updateMany({ agent_user_id: profile.id }, { $set: { agent_name: profile.name } }),
        AgentCommissionPayout.updateMany({ agent_user_id: profile.id }, { $set: { agent_name: profile.name } }),
      ]);
    }

    await recordAdminActivity({
      actor,
      action: "sales_agent.update",
      entity_type: "sales_agent",
      entity_id: profile.id,
      summary: `Updated Sales Agent "${profile.name}" (${profile.agent_code}): ${changes.join(", ") || "details"}`,
      metadata: { agent_code: profile.agent_code, changes },
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to update Sales Agent" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const id = String(req.nextUrl.searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Agent id is required." }, { status: 400 });
    }

    const profile: any = await Profile.findOne({ id }).lean();
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Sales Agent not found." }, { status: 404 });
    }

    const [leadCount, payoutCount] = await Promise.all([
      SalesLead.countDocuments({ agent_user_id: id }),
      AgentCommissionPayout.countDocuments({ agent_user_id: id }),
    ]);

    if (leadCount > 0 || payoutCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `This agent has ${leadCount} lead(s) and ${payoutCount} payout record(s). Disable the account instead to preserve commission history.`,
        },
        { status: 409 }
      );
    }

    await Promise.all([UserRole.deleteMany({ user_id: id }), Profile.deleteOne({ id })]);

    await recordAdminActivity({
      actor,
      action: "sales_agent.delete",
      entity_type: "sales_agent",
      entity_id: id,
      summary: `Deleted Sales Agent "${profile.name}" (${profile.agent_code || profile.email})`,
      metadata: { agent_code: profile.agent_code, email: profile.email },
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to delete Sales Agent" }, { status });
  }
}
