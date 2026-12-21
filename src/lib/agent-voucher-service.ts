import Profile from "@/models/Profile";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import {
  allocateNextAgentVoucherNumber,
  allocateNextCongratsCode,
  buildAgentVoucherHash,
  computeAgentTier,
  ensureAgentCodeForProfile,
  roundMoney,
} from "./sales-agents";
import type { AgentPayoutVoucherPdfPayload } from "./agent-voucher-pdf";
import { resolveAgentAvatarUrl } from "./agent-avatars";

/**
 * Ensures an `AgentCommissionPayout` (new OR historical!) has an official Voucher # (`APV-YYYY-XXXX`),
 * verification hash, and chronological commission ledger snapshot — strictly additive, never mutating
 * the historical payout amount, date, method, or reference.
 */
export async function ensurePayoutVoucher(
  payoutId: string,
  generatedBy = "Super Admin"
): Promise<{ payout: any; payload: AgentPayoutVoucherPdfPayload } | null> {
  const payout: any = await AgentCommissionPayout.findOne({ id: payoutId });
  if (!payout) return null;

  const [profile, allLeads, allPayouts]: [any, any[], any[]] = await Promise.all([
    Profile.findOne({ id: payout.agent_user_id }).lean(),
    SalesLead.find({ agent_user_id: payout.agent_user_id, status: "completed" })
      .sort({ completed_at: -1, created_at: -1 })
      .lean(),
    AgentCommissionPayout.find({ agent_user_id: payout.agent_user_id })
      .sort({ paid_at: 1, created_at: 1 })
      .lean(),
  ]);

  const agentCode =
    payout.agent_code ||
    profile?.agent_code ||
    (profile ? await ensureAgentCodeForProfile(profile.id) : "AGT-0000");

  // Compute chronological snapshots accurately for historical OR new payouts
  const thisPaidMs = new Date(payout.paid_at || payout.created_at || Date.now()).getTime();
  const thisCreatedMs = new Date(payout.created_at || payout.paid_at || Date.now()).getTime();
  let earnedUpToNow = 0;
  for (const l of allLeads) {
    earnedUpToNow = roundMoney(earnedUpToNow + Number(l.commission_amount || 0));
  }
  let paidBefore = 0;
  for (const p of allPayouts) {
    if (p.id === payout.id) continue;
    const pMs = new Date(p.paid_at || p.created_at || 0).getTime();
    const pCr = new Date(p.created_at || p.paid_at || 0).getTime();
    if (pMs < thisPaidMs || (pMs === thisPaidMs && pCr < thisCreatedMs)) {
      paidBefore = roundMoney(paidBefore + Number(p.amount || 0));
    }
  }

  let dirty = false;
  if (!payout.voucher_number) {
    const paidYear = new Date(payout.paid_at || payout.created_at || Date.now()).getFullYear();
    payout.voucher_number = await allocateNextAgentVoucherNumber(paidYear);
    payout.voucher_issued_at = payout.voucher_issued_at || new Date();
    payout.voucher_generated_by = payout.voucher_generated_by || generatedBy;
    dirty = true;
  }
  if (!payout.verification_hash) {
    payout.verification_hash = buildAgentVoucherHash({
      voucher_number: payout.voucher_number,
      payout_code: payout.payout_code,
      agent_code: agentCode,
      amount: Number(payout.amount || 0),
      paid_at: payout.paid_at || payout.created_at || new Date(),
    });
    dirty = true;
  }
  if (payout.earned_snapshot === null || payout.earned_snapshot === undefined) {
    payout.earned_snapshot = earnedUpToNow;
    payout.paid_before_snapshot = paidBefore;
    payout.balance_before = roundMoney(Math.max(0, earnedUpToNow - paidBefore));
    payout.balance_after = roundMoney(Math.max(0, earnedUpToNow - paidBefore - Number(payout.amount || 0)));
    dirty = true;
  }
  if (!payout.payout_account_snapshot && profile?.payout_account) {
    payout.payout_account_snapshot = profile.payout_account;
    dirty = true;
  }
  if (dirty) {
    await payout.save();
  }

  const linkedIds: string[] = Array.isArray(payout.linked_lead_ids) && payout.linked_lead_ids.length > 0
    ? payout.linked_lead_ids
    : [];
  const linkedLeads = linkedIds.length > 0
    ? allLeads.filter((l) => linkedIds.includes(l.id))
    : allLeads.slice(0, 6);

  const payload: AgentPayoutVoucherPdfPayload = {
    voucher_number: payout.voucher_number,
    payout_code: payout.payout_code,
    issued_at: payout.voucher_issued_at || payout.created_at || new Date(),
    paid_at: payout.paid_at || payout.created_at || new Date(),
    amount: Number(payout.amount || 0),
    method: payout.method || "Bank Transfer",
    reference: payout.reference || "",
    notes: payout.notes || "",
    period_label:
      payout.period_label ||
      new Date(payout.paid_at || payout.created_at || Date.now()).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      }),
    recorded_by_name: payout.recorded_by_name || generatedBy,
    verification_hash: payout.verification_hash,
    agent: {
      agent_code: agentCode,
      name: profile?.name || payout.agent_name || "Sales Agent",
      email: profile?.email || "",
      notification_email: profile?.notification_email || "",
      phone: profile?.phone || "",
      city: profile?.city || "",
      cnic: profile?.cnic || "",
      designation: profile?.designation || "Sales Executive",
      payout_account: payout.payout_account_snapshot || profile?.payout_account || "",
    },
    summary: {
      earned_snapshot: Number(payout.earned_snapshot ?? earnedUpToNow),
      paid_before_snapshot: Number(payout.paid_before_snapshot ?? paidBefore),
      this_payout: Number(payout.amount || 0),
      balance_before: Number(payout.balance_before ?? roundMoney(Math.max(0, earnedUpToNow - paidBefore))),
      balance_after: Number(
        payout.balance_after ?? roundMoney(Math.max(0, earnedUpToNow - paidBefore - Number(payout.amount || 0)))
      ),
    },
    linked_leads: linkedLeads.map((l) => ({
      lead_code: l.lead_code,
      pharmacy_name: l.pharmacy_name,
      deal_amount: Number(l.deal_amount || 0),
      commission_pct: Number(l.commission_pct || 0),
      commission_amount: Number(l.commission_amount || 0),
      completed_at: l.completed_at || null,
    })),
  };

  return { payout: payout.toJSON ? payout.toJSON() : payout, payload };
}

/**
 * Ensures a completed `SalesLead` has a `congrats_code` (`CGR-XXXX`) and builds the rich
 * celebration popup payload shared by Admin UI, Agent Portal, and PNG card export.
 */
export async function ensureLeadCongrats(
  leadId: string,
  options?: { resetPopupSeen?: boolean }
): Promise<{ lead: any; congratsPayload: any; agentProfile: any; stats: any } | null> {
  const lead: any = await SalesLead.findOne({ id: leadId });
  if (!lead || lead.status !== "completed") return null;

  let dirty = false;
  if (!lead.congrats_code) {
    lead.congrats_code = await allocateNextCongratsCode();
    lead.congrats_generated_at = lead.congrats_generated_at || new Date();
    dirty = true;
  }
  if (options?.resetPopupSeen) {
    lead.congrats_popup_seen_at = null;
    dirty = true;
  }
  if (dirty) {
    await lead.save();
  }

  const [profile, completedLeads, payouts]: [any, any[], any[]] = await Promise.all([
    Profile.findOne({ id: lead.agent_user_id }).lean(),
    SalesLead.find({ agent_user_id: lead.agent_user_id, status: "completed" }).lean(),
    AgentCommissionPayout.find({ agent_user_id: lead.agent_user_id }).lean(),
  ]);

  const totalEarned = roundMoney(completedLeads.reduce((s, l) => s + Number(l.commission_amount || 0), 0));
  const totalPaid = roundMoney(payouts.reduce((s, p) => s + Number(p.amount || 0), 0));
  const pending = roundMoney(Math.max(0, totalEarned - totalPaid));
  const tier = computeAgentTier(completedLeads.length, profile?.commission_tier);
  const avatarInfo = resolveAgentAvatarUrl({
    avatar_url: profile?.avatar_url,
    anime_avatar_id: profile?.anime_avatar_id,
    agent_code: lead.agent_code,
    id: lead.agent_user_id,
  });

  const congratsPayload = {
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
    completed_at: lead.completed_at || lead.updated_at || new Date(),
    congrats_email_status: lead.congrats_email_status || "not_sent",
    congrats_email_sent_at: lead.congrats_email_sent_at || null,
    congrats_email_recipient: lead.congrats_email_recipient || null,
    congrats_popup_seen_at: lead.congrats_popup_seen_at || null,
    agent: {
      id: lead.agent_user_id,
      agent_code: lead.agent_code,
      name: profile?.name || lead.agent_name,
      email: profile?.email || "",
      notification_email: profile?.notification_email || "",
      designation: profile?.designation || "Sales Executive",
      avatar_url: profile?.avatar_url || null,
      anime_avatar_id: profile?.anime_avatar_id || avatarInfo.anime.id,
      resolved_avatar: avatarInfo.src,
      tier,
    },
    stats: {
      completed_leads: completedLeads.length,
      total_commission_earned: totalEarned,
      pending_commission: pending,
    },
  };

  return {
    lead: lead.toJSON ? lead.toJSON() : lead,
    congratsPayload,
    agentProfile: profile,
    stats: congratsPayload.stats,
  };
}
