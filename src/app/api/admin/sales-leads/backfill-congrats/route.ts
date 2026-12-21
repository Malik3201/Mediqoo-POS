import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import SalesLead from "@/models/SalesLead";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import { ensureLeadCongrats } from "@/lib/agent-voucher-service";
import { sendAgentLeadCongratsEmail } from "@/lib/agent-emails";
import { getAgentNotificationEmail } from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();
    const body = await req.json().catch(() => ({}));
    const sendEmails = Boolean(body?.send_emails);
    const queuePopups = body?.queue_popups !== false;

    const missing: any[] = await SalesLead.find({
      status: "completed",
      $or: [
        { congrats_code: { $exists: false } },
        { congrats_code: null },
        { congrats_code: "" },
      ],
    })
      .sort({ completed_at: 1, created_at: 1 })
      .select("id")
      .lean();

    let generated = 0;
    let emailed = 0;
    let emailFailed = 0;

    for (const row of missing) {
      const res = await ensureLeadCongrats(row.id, { resetPopupSeen: queuePopups });
      if (!res) continue;
      generated += 1;

      if (sendEmails) {
        const recipient = getAgentNotificationEmail(res.agentProfile || {});
        if (!recipient) continue;
        const mail = await sendAgentLeadCongratsEmail({
          to: recipient,
          agent: {
            id: res.congratsPayload.agent.id,
            name: res.congratsPayload.agent.name,
            agent_code: res.congratsPayload.agent.agent_code,
            avatar_url: res.congratsPayload.agent.avatar_url,
            anime_avatar_id: res.congratsPayload.agent.anime_avatar_id,
            tier_label: res.congratsPayload.agent.tier?.label,
          },
          lead: {
            lead_code: res.congratsPayload.lead_code,
            congrats_code: res.congratsPayload.congrats_code,
            pharmacy_name: res.congratsPayload.pharmacy_name,
            client_name: res.congratsPayload.client_name,
            city: res.congratsPayload.city,
            deal_amount: res.congratsPayload.deal_amount,
            commission_pct: res.congratsPayload.commission_pct,
            commission_amount: res.congratsPayload.commission_amount,
            verified_days: res.congratsPayload.verified_days,
            verified_seats: res.congratsPayload.verified_seats,
            completed_at: res.congratsPayload.completed_at,
          },
          stats: res.stats,
        });
        await SalesLead.updateOne(
          { id: row.id },
          {
            $set: {
              congrats_email_status: mail.sent ? "sent" : "failed",
              congrats_email_recipient: recipient,
              ...(mail.sent
                ? { congrats_email_sent_at: new Date(), congrats_email_error: null }
                : { congrats_email_error: mail.error || "SMTP failed" }),
            },
            $inc: { congrats_email_count: 1 },
          }
        );
        if (mail.sent) emailed += 1;
        else emailFailed += 1;
      }
    }

    await recordAdminActivity({
      actor,
      action: "sales_lead.backfill_congrats",
      entity_type: "sales_lead",
      entity_id: "bulk",
      summary: `Generated ${generated} historical lead congratulations template(s)${sendEmails ? ` (emailed: ${emailed}, failed: ${emailFailed})` : ""}`,
      metadata: { generated, sendEmails, emailed, emailFailed },
    });

    return NextResponse.json({
      ok: true,
      generated,
      emailed,
      email_failed: emailFailed,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to backfill congrats" }, { status });
  }
}
