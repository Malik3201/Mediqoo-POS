import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import {
  allocateNextPayoutCode,
  ensureAgentCodeForProfile,
  getAgentNotificationEmail,
  roundMoney,
} from "@/lib/sales-agents";
import { ensurePayoutVoucher } from "@/lib/agent-voucher-service";
import { sendAgentPayoutVoucherEmail } from "@/lib/agent-emails";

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
      period_label: typeof body?.period_label === "string" ? body.period_label.trim() : "",
      linked_lead_ids: Array.isArray(body?.linked_lead_ids)
        ? body.linked_lead_ids.map((x: unknown) => String(x)).filter(Boolean)
        : [],
      payout_account_snapshot: profile.payout_account || "",
      paid_at: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
      recorded_by: actor.userId,
      recorded_by_name: actor.name,
    });

    // Auto-issue official Agent Payout Voucher (APV-YYYY-XXXX) & optionally email PDF to agent
    let voucherPayload: any = null;
    let emailResult: { sent: boolean; email?: string; error?: string; skipped?: boolean } | null = null;
    try {
      const ensured = await ensurePayoutVoucher(payout.id, actor.name);
      if (ensured) {
        voucherPayload = ensured.payload;
        if (body?.send_email !== false) {
          const recipient = getAgentNotificationEmail(profile);
          if (!recipient) {
            emailResult = { sent: false, skipped: true, error: "No email configured for this agent." };
            await AgentCommissionPayout.updateOne(
              { id: payout.id },
              { $set: { email_status: "skipped", email_error: "No email configured" } }
            );
          } else {
            const res = await sendAgentPayoutVoucherEmail({
              to: recipient,
              voucher: ensured.payload,
            });
            emailResult = res;
            await AgentCommissionPayout.updateOne(
              { id: payout.id },
              {
                $set: {
                  email_status: res.sent ? "sent" : "failed",
                  email_recipient: recipient,
                  ...(res.sent
                    ? { email_sent_at: new Date(), email_error: null }
                    : { email_error: res.error || "SMTP failed" }),
                },
                $inc: { email_attempt_count: 1 },
              }
            );
          }
        }
      }
    } catch (e: any) {
      console.warn("[sales-payouts] voucher post-hook error:", e?.message || e);
    }

    await recordAdminActivity({
      actor,
      action: "sales_payout.create",
      entity_type: "sales_payout",
      entity_id: payout.id,
      summary: `Recorded commission payout ${payoutCode}${voucherPayload?.voucher_number ? ` (Voucher ${voucherPayload.voucher_number})` : ""} of Rs ${amount.toLocaleString()} to ${profile.name} (${agentCode}) via ${method}`,
      metadata: {
        payout_code: payoutCode,
        voucher_number: voucherPayload?.voucher_number || null,
        agent_user_id: profile.id,
        agent_code: agentCode,
        amount,
        method,
        reference,
        email_sent: Boolean(emailResult?.sent),
      },
    });

    return NextResponse.json(
      { ok: true, payout: payout.toJSON(), voucher: voucherPayload, email_result: emailResult },
      { status: 201 }
    );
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
