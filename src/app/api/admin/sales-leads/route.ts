import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Client from "@/models/Client";
import Project from "@/models/Project";
import License from "@/models/License";
import SalesLead from "@/models/SalesLead";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import {
  computeCommissionAmount,
  getAgentNotificationEmail,
  roundMoney,
} from "@/lib/sales-agents";
import { ensureLeadCongrats } from "@/lib/agent-voucher-service";
import { sendAgentLeadCongratsEmail } from "@/lib/agent-emails";

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const body = await req.json();
    const leadId = String(body?.lead_id || "").trim();
    const action = String(body?.action || "").trim();

    if (!leadId || !action) {
      return NextResponse.json({ ok: false, error: "lead_id and action are required." }, { status: 400 });
    }

    const lead: any = await SalesLead.findOne({ id: leadId });
    if (!lead) {
      return NextResponse.json({ ok: false, error: "Sales lead not found." }, { status: 404 });
    }

    const now = new Date();

    if (action === "complete") {
      if (lead.status === "completed") {
        return NextResponse.json(
          { ok: false, error: "This lead is already completed. Use Update Commission to edit amounts." },
          { status: 409 }
        );
      }

      const dealAmount = roundMoney(Math.max(0, Number(body?.deal_amount ?? 0)));
      const commissionPct = Math.min(100, Math.max(0, Number(body?.commission_pct ?? 0)));
      if (!Number.isFinite(dealAmount) || dealAmount <= 0) {
        return NextResponse.json(
          { ok: false, error: "Please enter a valid Total Deal Amount (PKR > 0)." },
          { status: 400 }
        );
      }

      const commissionAmount = computeCommissionAmount(dealAmount, commissionPct);
      const isLifetime = Boolean(body?.is_lifetime) || body?.verified_days === null || body?.verified_days === "lifetime";
      const verifiedDays = isLifetime ? null : Math.min(3650, Math.max(30, Number(body?.verified_days || 365)));
      const verifiedSeats = Math.min(50, Math.max(1, Number(body?.seats || 1)));

      const finalClientName = String(body?.client_name || lead.client_name || "").trim() || lead.client_name;
      const finalPharmacyName = String(body?.pharmacy_name || lead.pharmacy_name || "").trim() || lead.pharmacy_name;
      const finalPhone = String(body?.phone ?? lead.phone ?? "").trim();
      const finalCity = String(body?.city ?? lead.city ?? "").trim();
      const adminNotes = String(body?.admin_notes ?? "").trim();

      // 1. Auto-shift backing Client into Verified Clients section (`status: "active"`)
      //    Zero changes to Client ID -> POS activation & license_id -> client_id link stays 100% intact!
      const existingClient: any = await Client.findOne({ id: lead.client_id });
      if (existingClient) {
        existingClient.name = finalPharmacyName;
        existingClient.contact_name = finalClientName;
        if (finalPhone) existingClient.contact_phone = finalPhone;
        if (finalCity) existingClient.address = finalCity;
        existingClient.status = "active";
        existingClient.notes = `Verified Client · Converted from Sales Agent ${lead.agent_name} (${lead.agent_code}, Lead ${lead.lead_code})`;
        await existingClient.save();
      } else {
        await Client.create({
          id: lead.client_id,
          name: finalPharmacyName,
          contact_name: finalClientName,
          contact_phone: finalPhone || undefined,
          address: finalCity || undefined,
          status: "active",
          notes: `Verified Client · Converted from Sales Agent ${lead.agent_name} (${lead.agent_code}, Lead ${lead.lead_code})`,
          created_by: actor.name,
        });
      }

      // 2. Keep Project store name aligned with confirmed Pharmacy Name
      if (lead.project_id) {
        await Project.updateOne(
          { id: lead.project_id },
          {
            $set: {
              name: finalPharmacyName,
              "branding.store_name": finalPharmacyName,
              status: "active",
            },
          }
        );
      }

      // 3. Auto-shift Trial License into Verified Licenses (`features.is_trial = false`)
      //    Preserves the EXACT `license_key`, `LicenseSeat`, and Ed25519 verification contract so
      //    running POS terminals unlock cleanly as Verified Full Licenses on next status refresh!
      const lic: any = await License.findOne({ id: lead.license_id });
      if (!lic) {
        return NextResponse.json({ ok: false, error: "Backing trial license record not found." }, { status: 404 });
      }

      const nextExpiry = verifiedDays ? new Date(now.getTime() + verifiedDays * 24 * 60 * 60 * 1000) : null;
      lic.status = "active";
      lic.seats = verifiedSeats;
      lic.expires_at = nextExpiry as any;
      lic.notes = `Verified License · Lead ${lead.lead_code} by ${lead.agent_name} (${lead.agent_code}) · Deal Rs ${dealAmount.toLocaleString()}`;
      lic.features = {
        ...(lic.features || {}),
        is_trial: false,
        trial_converted: true,
        trial_converted_at: now.toISOString(),
        trial_converted_by: actor.name,
        lead_status: "completed",
        sales_lead_id: lead.id,
        sales_lead_code: lead.lead_code,
        sales_agent_id: lead.agent_user_id,
        sales_agent_code: lead.agent_code,
        sales_agent_name: lead.agent_name,
      };
      lic.markModified("features");
      lic.license_version = Number(lic.license_version || 1) + 1;
      await lic.save();

      // 4. Mark SalesLead Completed & lock in deal amount + commission
      lead.client_name = finalClientName;
      lead.pharmacy_name = finalPharmacyName;
      lead.phone = finalPhone || undefined;
      lead.city = finalCity || undefined;
      lead.status = "completed";
      lead.deal_amount = dealAmount;
      lead.commission_pct = commissionPct;
      lead.commission_amount = commissionAmount;
      lead.verified_days = verifiedDays;
      lead.verified_seats = verifiedSeats;
      lead.completed_at = now;
      lead.completed_by = actor.userId;
      lead.completed_by_name = actor.name;
      lead.rejected_at = null;
      lead.rejected_reason = null;
      lead.admin_notes = adminNotes;
      await lead.save();

      await recordAdminActivity({
        actor,
        action: "sales_lead.complete",
        entity_type: "sales_lead",
        entity_id: lead.id,
        summary: `Completed Lead ${lead.lead_code} ("${finalPharmacyName}") by ${lead.agent_code} — Deal Rs ${dealAmount.toLocaleString()}, Commission ${commissionPct}% (Rs ${commissionAmount.toLocaleString()}). Shifted to Verified Licenses & Clients.`,
        metadata: {
          lead_code: lead.lead_code,
          agent_code: lead.agent_code,
          license_id: lic.id,
          license_key: lic.license_key,
          client_id: lead.client_id,
          deal_amount: dealAmount,
          commission_pct: commissionPct,
          commission_amount: commissionAmount,
          verified_days: verifiedDays,
          verified_seats: verifiedSeats,
        },
      });

      // 5. Generate Congratulations certificate code, queue Agent Portal celebration popup,
      //    and dispatch celebratory HTML SMTP email (non-blocking — never fails lead completion!).
      let congratsPayload: any = null;
      let emailResult: { sent: boolean; email?: string; error?: string; skipped?: boolean } | null = null;
      try {
        const ensuredCongrats = await ensureLeadCongrats(lead.id, { resetPopupSeen: true });
        if (ensuredCongrats) {
          congratsPayload = ensuredCongrats.congratsPayload;
          const sendEmailFlag = body?.send_congrats_email !== false;
          if (sendEmailFlag) {
            const recipient = getAgentNotificationEmail(ensuredCongrats.agentProfile || {});
            if (!recipient) {
              emailResult = { sent: false, skipped: true, error: "No email configured for this agent." };
              await SalesLead.updateOne(
                { id: lead.id },
                { $set: { congrats_email_status: "skipped", congrats_email_error: "No email configured" } }
              );
              congratsPayload.congrats_email_status = "skipped";
            } else {
              const mail = await sendAgentLeadCongratsEmail({
                to: recipient,
                agent: {
                  id: ensuredCongrats.congratsPayload.agent.id,
                  name: ensuredCongrats.congratsPayload.agent.name,
                  agent_code: ensuredCongrats.congratsPayload.agent.agent_code,
                  avatar_url: ensuredCongrats.congratsPayload.agent.avatar_url,
                  anime_avatar_id: ensuredCongrats.congratsPayload.agent.anime_avatar_id,
                  tier_label: ensuredCongrats.congratsPayload.agent.tier?.label,
                },
                lead: {
                  lead_code: ensuredCongrats.congratsPayload.lead_code,
                  congrats_code: ensuredCongrats.congratsPayload.congrats_code,
                  pharmacy_name: ensuredCongrats.congratsPayload.pharmacy_name,
                  client_name: ensuredCongrats.congratsPayload.client_name,
                  city: ensuredCongrats.congratsPayload.city,
                  deal_amount: ensuredCongrats.congratsPayload.deal_amount,
                  commission_pct: ensuredCongrats.congratsPayload.commission_pct,
                  commission_amount: ensuredCongrats.congratsPayload.commission_amount,
                  verified_days: ensuredCongrats.congratsPayload.verified_days,
                  verified_seats: ensuredCongrats.congratsPayload.verified_seats,
                  completed_at: ensuredCongrats.congratsPayload.completed_at,
                },
                stats: ensuredCongrats.stats,
              });
              emailResult = mail;
              await SalesLead.updateOne(
                { id: lead.id },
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
              congratsPayload.congrats_email_status = mail.sent ? "sent" : "failed";
              congratsPayload.congrats_email_recipient = recipient;
              if (mail.sent) congratsPayload.congrats_email_sent_at = new Date().toISOString();
            }
          }
        }
      } catch (e: any) {
        console.warn("[sales-leads] congrats post-hook error:", e?.message || e);
      }

      return NextResponse.json({
        ok: true,
        lead: lead.toJSON(),
        license: {
          id: lic.id,
          license_key: lic.license_key,
          expires_at: lic.expires_at,
          seats: lic.seats,
          is_trial: false,
        },
        congrats: congratsPayload,
        email_result: emailResult,
      });
    }

    if (action === "update_commission") {
      if (lead.status !== "completed") {
        return NextResponse.json(
          { ok: false, error: "Commission can only be updated on completed leads." },
          { status: 400 }
        );
      }
      const dealAmount = roundMoney(Math.max(0, Number(body?.deal_amount ?? lead.deal_amount)));
      const commissionPct = Math.min(100, Math.max(0, Number(body?.commission_pct ?? lead.commission_pct)));
      const commissionAmount = computeCommissionAmount(dealAmount, commissionPct);

      lead.deal_amount = dealAmount;
      lead.commission_pct = commissionPct;
      lead.commission_amount = commissionAmount;
      if (typeof body?.admin_notes === "string") {
        lead.admin_notes = body.admin_notes.trim();
      }
      await lead.save();

      await recordAdminActivity({
        actor,
        action: "sales_lead.update_commission",
        entity_type: "sales_lead",
        entity_id: lead.id,
        summary: `Updated commission for Lead ${lead.lead_code} (${lead.agent_code}): Deal Rs ${dealAmount.toLocaleString()}, ${commissionPct}% = Rs ${commissionAmount.toLocaleString()}`,
        metadata: { deal_amount: dealAmount, commission_pct: commissionPct, commission_amount: commissionAmount },
      });

      return NextResponse.json({ ok: true, lead: lead.toJSON() });
    }

    if (action === "reject") {
      if (lead.status === "completed") {
        return NextResponse.json(
          { ok: false, error: "Cannot reject an already completed/verified lead." },
          { status: 409 }
        );
      }
      const reason = String(body?.reason || "Marked rejected by Super Admin").trim();
      const suspendTrial = body?.suspend_trial !== false;

      lead.status = "rejected";
      lead.rejected_at = now;
      lead.rejected_reason = reason;
      await lead.save();

      if (suspendTrial) {
        const lic: any = await License.findOne({ id: lead.license_id });
        if (lic && lic.features?.is_trial) {
          lic.status = "suspended";
          lic.features = { ...(lic.features || {}), lead_status: "rejected" };
          lic.markModified("features");
          lic.license_version = Number(lic.license_version || 1) + 1;
          await lic.save();
        }
      }

      await recordAdminActivity({
        actor,
        action: "sales_lead.reject",
        entity_type: "sales_lead",
        entity_id: lead.id,
        summary: `Rejected Lead ${lead.lead_code} ("${lead.pharmacy_name}") by ${lead.agent_code}: ${reason}`,
        metadata: { lead_code: lead.lead_code, reason, suspend_trial: suspendTrial },
      });

      return NextResponse.json({ ok: true, lead: lead.toJSON() });
    }

    if (action === "reopen") {
      if (lead.status !== "rejected") {
        return NextResponse.json({ ok: false, error: "Only rejected leads can be reopened." }, { status: 400 });
      }
      lead.status = "coming_lead";
      lead.rejected_at = null;
      lead.rejected_reason = null;
      await lead.save();

      const lic: any = await License.findOne({ id: lead.license_id });
      if (lic && lic.features?.is_trial) {
        lic.status = "active";
        lic.features = { ...(lic.features || {}), lead_status: "coming_lead" };
        lic.markModified("features");
        lic.license_version = Number(lic.license_version || 1) + 1;
        await lic.save();
      }

      return NextResponse.json({ ok: true, lead: lead.toJSON() });
    }

    if (action === "extend_trial") {
      const days = Math.min(30, Math.max(1, Number(body?.extend_days || 3)));
      const lic: any = await License.findOne({ id: lead.license_id });
      if (!lic) {
        return NextResponse.json({ ok: false, error: "License not found." }, { status: 404 });
      }
      const baseMs =
        lic.expires_at && new Date(lic.expires_at).getTime() > now.getTime()
          ? new Date(lic.expires_at).getTime()
          : now.getTime();
      lic.expires_at = new Date(baseMs + days * 24 * 60 * 60 * 1000);
      lic.status = "active";
      lic.grace_until = null;
      lic.license_version = Number(lic.license_version || 1) + 1;
      await lic.save();

      await recordAdminActivity({
        actor,
        action: "sales_lead.extend_trial",
        entity_type: "sales_lead",
        entity_id: lead.id,
        summary: `Extended trial for Lead ${lead.lead_code} ("${lead.pharmacy_name}") by +${days} days`,
        metadata: { extend_days: days, expires_at: lic.expires_at },
      });

      return NextResponse.json({ ok: true, expires_at: lic.expires_at });
    }

    if (action === "update_follow_up") {
      if (body?.follow_up_date === null || body?.follow_up_date === "") {
        lead.follow_up_date = null;
      } else if (body?.follow_up_date) {
        const dt = new Date(body.follow_up_date);
        if (!Number.isNaN(dt.getTime())) lead.follow_up_date = dt;
      }
      if (body?.mark_contacted) {
        lead.last_contacted_at = now;
      }
      if (typeof body?.admin_notes === "string") {
        lead.admin_notes = body.admin_notes.trim();
      }
      await lead.save();
      return NextResponse.json({ ok: true, lead: lead.toJSON() });
    }

    return NextResponse.json({ ok: false, error: "Unsupported lead action." }, { status: 400 });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to update sales lead" }, { status });
  }
}
