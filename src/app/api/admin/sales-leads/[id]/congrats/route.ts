import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import SalesLead from "@/models/SalesLead";
import { AdminAuthError, requireAdminRequest, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import { ensureLeadCongrats } from "@/lib/agent-voucher-service";
import { sendAgentLeadCongratsEmail } from "@/lib/agent-emails";
import { getAgentNotificationEmail } from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();
    const { id } = await context.params;

    const rawLead: any = await SalesLead.findOne({ id }).lean();
    if (!rawLead) {
      return NextResponse.json({ ok: false, error: "Lead not found." }, { status: 404 });
    }
    if (actor.isSalesAgent && rawLead.agent_user_id !== actor.userId) {
      return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    }
    if (rawLead.status !== "completed") {
      return NextResponse.json(
        { ok: false, error: "Congratulations card is available for completed leads only." },
        { status: 400 }
      );
    }

    const ensured = await ensureLeadCongrats(id);
    if (!ensured) {
      return NextResponse.json({ ok: false, error: "Could not load congrats card." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      congrats: ensured.congratsPayload,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load congrats card" }, { status });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const sendEmail = Boolean(body?.send_email);
    const resetPopup = Boolean(body?.reset_popup);
    const overrideEmail = typeof body?.recipient_email === "string" ? body.recipient_email.trim().toLowerCase() : "";

    const ensured = await ensureLeadCongrats(id, { resetPopupSeen: resetPopup });
    if (!ensured) {
      return NextResponse.json({ ok: false, error: "Completed lead not found." }, { status: 404 });
    }

    let emailResult: { sent: boolean; email?: string; error?: string; skipped?: boolean } | null = null;
    if (sendEmail) {
      const recipient = overrideEmail || getAgentNotificationEmail(ensured.agentProfile || {});
      if (!recipient) {
        emailResult = { sent: false, skipped: true, error: "No email configured for this agent." };
        await SalesLead.updateOne(
          { id },
          { $set: { congrats_email_status: "skipped", congrats_email_error: "No email configured" } }
        );
      } else {
        const res = await sendAgentLeadCongratsEmail({
          to: recipient,
          agent: {
            id: ensured.congratsPayload.agent.id,
            name: ensured.congratsPayload.agent.name,
            agent_code: ensured.congratsPayload.agent.agent_code,
            avatar_url: ensured.congratsPayload.agent.avatar_url,
            anime_avatar_id: ensured.congratsPayload.agent.anime_avatar_id,
            tier_label: ensured.congratsPayload.agent.tier?.label,
          },
          lead: {
            lead_code: ensured.congratsPayload.lead_code,
            congrats_code: ensured.congratsPayload.congrats_code,
            pharmacy_name: ensured.congratsPayload.pharmacy_name,
            client_name: ensured.congratsPayload.client_name,
            city: ensured.congratsPayload.city,
            deal_amount: ensured.congratsPayload.deal_amount,
            commission_pct: ensured.congratsPayload.commission_pct,
            commission_amount: ensured.congratsPayload.commission_amount,
            verified_days: ensured.congratsPayload.verified_days,
            verified_seats: ensured.congratsPayload.verified_seats,
            completed_at: ensured.congratsPayload.completed_at,
          },
          stats: ensured.stats,
        });
        emailResult = res;
        await SalesLead.updateOne(
          { id },
          {
            $set: {
              congrats_email_status: res.sent ? "sent" : "failed",
              congrats_email_recipient: recipient,
              ...(res.sent
                ? { congrats_email_sent_at: new Date(), congrats_email_error: null }
                : { congrats_email_error: res.error || "SMTP failed" }),
            },
            $inc: { congrats_email_count: 1 },
          }
        );
        ensured.congratsPayload.congrats_email_status = res.sent ? "sent" : "failed";
        ensured.congratsPayload.congrats_email_recipient = recipient;
        if (res.sent) ensured.congratsPayload.congrats_email_sent_at = new Date().toISOString();
      }
    }

    await recordAdminActivity({
      actor,
      action: sendEmail ? "sales_lead.congrats_email" : "sales_lead.congrats_generate",
      entity_type: "sales_lead",
      entity_id: id,
      summary: `${sendEmail ? "Sent" : "Generated"} congratulations template ${ensured.congratsPayload.congrats_code} for Lead ${ensured.congratsPayload.lead_code}${resetPopup ? " (re-queued agent popup)" : ""}`,
      metadata: {
        congrats_code: ensured.congratsPayload.congrats_code,
        email_sent: Boolean(emailResult?.sent),
        reset_popup: resetPopup,
      },
    });

    return NextResponse.json({
      ok: true,
      congrats: ensured.congratsPayload,
      email_result: emailResult,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to generate congrats template" }, { status });
  }
}
