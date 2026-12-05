import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import {
  allocateNextPayoutCode,
  ensureAgentCodeForProfile,
  roundMoney,
} from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const body = await req.json();
    const agentUserId = String(body?.agent_user_id || "").trim();
    const amount = roundMoney(Number(body?.amount || 0));
    const method = String(body?.method || "Bank Transfer").trim() || "Bank Transfer";
    const reference = String(body?.reference || "").trim();
    const notes = String(body?.notes || "").trim();
    const paidAt = body?.paid_at ? new Date(body.paid_at) : new Date();

    if (!agentUserId) {
      return NextResponse.json({ ok: false, error: "Sales Agent is required." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ ok: false, error: "Payout amount must be greater than 0." }, { status: 400 });
    }

    const profile: any = await Profile.findOne({ id: agentUserId }).lean();
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Sales Agent not found." }, { status: 404 });
    }

    const agentCode = profile.agent_code || (await ensureAgentCodeForProfile(profile.id));
    const payoutCode = await allocateNextPayoutCode();

    const payout = await AgentCommissionPayout.create({
      payout_code: payoutCode,
      agent_user_id: profile.id,
      agent_code: agentCode,
      agent_name: profile.name,
      amount,
      method,
      reference,
      notes,
      paid_at: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
      recorded_by: actor.userId,
      recorded_by_name: actor.name,
    });

    await recordAdminActivity({
      actor,
      action: "sales_payout.create",
      entity_type: "sales_payout",
      entity_id: payout.id,
      summary: `Recorded commission payout ${payoutCode} of Rs ${amount.toLocaleString()} to ${profile.name} (${agentCode}) via ${method}`,
      metadata: {
        payout_code: payoutCode,
        agent_user_id: profile.id,
        agent_code: agentCode,
        amount,
        method,
        reference,
      },
    });

    return NextResponse.json({ ok: true, payout: payout.toJSON() }, { status: 201 });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to record payout" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const id = String(req.nextUrl.searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Payout id is required." }, { status: 400 });
    }

    const payout: any = await AgentCommissionPayout.findOne({ id }).lean();
    if (!payout) {
      return NextResponse.json({ ok: false, error: "Payout record not found." }, { status: 404 });
    }

    await AgentCommissionPayout.deleteOne({ id });

    await recordAdminActivity({
      actor,
      action: "sales_payout.delete",
      entity_type: "sales_payout",
      entity_id: id,
      summary: `Deleted payout ${payout.payout_code} (Rs ${Number(payout.amount || 0).toLocaleString()} to ${payout.agent_code})`,
      metadata: { payout_code: payout.payout_code, amount: payout.amount, agent_code: payout.agent_code },
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to delete payout" }, { status });
  }
}
