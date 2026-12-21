import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireAdminRequest, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import { ensurePayoutVoucher } from "@/lib/agent-voucher-service";
import { generateAgentPayoutVoucherPdfBuffer } from "@/lib/agent-voucher-pdf";
import { sendAgentPayoutVoucherEmail } from "@/lib/agent-emails";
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
    const format = req.nextUrl.searchParams.get("format");

    const rawPayout: any = await AgentCommissionPayout.findOne({ id }).lean();
    if (!rawPayout) {
      return NextResponse.json({ ok: false, error: "Payout not found." }, { status: 404 });
    }
    if (actor.isSalesAgent && rawPayout.agent_user_id !== actor.userId) {
      return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    }

    const ensured = await ensurePayoutVoucher(id, actor.name);
    if (!ensured) {
      return NextResponse.json({ ok: false, error: "Could not build voucher." }, { status: 404 });
    }

    if (format === "pdf") {
      const pdfBuf = await generateAgentPayoutVoucherPdfBuffer(ensured.payload);
      const safeName = `AivraSol-Agent-Voucher-${ensured.payload.voucher_number}.pdf`.replace(
        /[^a-zA-Z0-9._-]/g,
        "-"
      );
      return new NextResponse(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({
      ok: true,
      voucher: ensured.payload,
      payout: ensured.payout,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load voucher" }, { status });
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
    const shouldEmail = Boolean(body?.send_email);
    const overrideEmail = typeof body?.recipient_email === "string" ? body.recipient_email.trim().toLowerCase() : "";

    const ensured = await ensurePayoutVoucher(id, actor.name);
    if (!ensured) {
      return NextResponse.json({ ok: false, error: "Payout not found." }, { status: 404 });
    }

    let emailResult: { sent: boolean; email?: string; error?: string; skipped?: boolean } | null = null;
    if (shouldEmail) {
      const recipient = overrideEmail || getAgentNotificationEmail(ensured.payload.agent);
      if (!recipient) {
        emailResult = { sent: false, skipped: true, error: "No email configured for this agent." };
        await AgentCommissionPayout.updateOne(
          { id },
          { $set: { email_status: "skipped", email_error: "No email configured" } }
        );
      } else {
        const res = await sendAgentPayoutVoucherEmail({
          to: recipient,
          voucher: ensured.payload,
        });
        emailResult = res;
        await AgentCommissionPayout.updateOne(
          { id },
          {
            $set: {
              email_status: res.sent ? "sent" : "failed",
              email_recipient: recipient,
              ...(res.sent ? { email_sent_at: new Date(), email_error: null } : { email_error: res.error || "SMTP failed" }),
            },
            $inc: { email_attempt_count: 1 },
          }
        );
      }
    }

    await recordAdminActivity({
      actor,
      action: shouldEmail ? "sales_payout.voucher_email" : "sales_payout.voucher_generate",
      entity_type: "sales_payout",
      entity_id: id,
      summary: `${shouldEmail ? "Generated & emailed" : "Generated"} commission voucher ${ensured.payload.voucher_number} for ${ensured.payload.agent.agent_code}${emailResult?.email ? ` (${emailResult.sent ? "sent" : "failed"} -> ${emailResult.email})` : ""}`,
      metadata: { voucher_number: ensured.payload.voucher_number, email_sent: Boolean(emailResult?.sent) },
    });

    return NextResponse.json({
      ok: true,
      voucher: ensured.payload,
      email_result: emailResult,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to generate/email voucher" }, { status });
  }
}
