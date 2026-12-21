import crypto from "crypto";
import Counter from "@/models/Counter";
import Profile from "@/models/Profile";

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeCommissionAmount(dealAmount: number, commissionPct: number): number {
  const safeDeal = Math.max(0, Number.isFinite(dealAmount) ? dealAmount : 0);
  const safePct = Math.min(100, Math.max(0, Number.isFinite(commissionPct) ? commissionPct : 0));
  return roundMoney((safeDeal * safePct) / 100);
}

export function computeAgentTier(completedLeads: number, overrideTier?: string | null): {
  id: string;
  label: string;
  color: string;
  nextAt: number | null;
} {
  const custom = String(overrideTier || "").trim();
  if (custom) {
    return { id: custom.toLowerCase(), label: custom, color: "#D85A30", nextAt: null };
  }
  if (completedLeads >= 25) return { id: "diamond", label: "Diamond Closer", color: "#0284C7", nextAt: null };
  if (completedLeads >= 15) return { id: "gold", label: "Gold Executive", color: "#D97706", nextAt: 25 };
  if (completedLeads >= 8) return { id: "silver", label: "Silver Performer", color: "#475569", nextAt: 15 };
  if (completedLeads >= 3) return { id: "bronze", label: "Bronze Achiever", color: "#B45309", nextAt: 8 };
  return { id: "rising", label: "Rising Star", color: "#059669", nextAt: 3 };
}

export function getAgentNotificationEmail(profile: {
  email?: string | null;
  notification_email?: string | null;
}): string {
  const pref = String(profile?.notification_email || "").trim().toLowerCase();
  if (pref && pref.includes("@")) return pref;
  const login = String(profile?.email || "").trim().toLowerCase();
  if (login && login.includes("@")) return login;
  return "";
}

export function buildAgentVoucherHash(parts: {
  voucher_number: string;
  payout_code: string;
  agent_code: string;
  amount: number;
  paid_at: string | Date;
}): string {
  const dateStr = parts.paid_at instanceof Date ? parts.paid_at.toISOString() : String(parts.paid_at || "");
  return crypto
    .createHash("sha256")
    .update(`${parts.voucher_number}|${parts.payout_code}|${parts.agent_code}|${roundMoney(parts.amount)}|${dateStr}`)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();
}

export async function allocateNextAgentCode(): Promise<string> {
  const counter: any = await Counter.findOneAndUpdate(
    { _id: "sales_agent_code" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const seq = Math.max(1, Number(counter?.seq || 1));
  return `AGT-${String(seq).padStart(4, "0")}`;
}

export async function allocateNextLeadCode(): Promise<string> {
  const counter: any = await Counter.findOneAndUpdate(
    { _id: "sales_lead_code" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const seq = Math.max(1, Number(counter?.seq || 1));
  return `LD-${String(seq).padStart(4, "0")}`;
}

export async function allocateNextPayoutCode(): Promise<string> {
  const counter: any = await Counter.findOneAndUpdate(
    { _id: "sales_payout_code" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const seq = Math.max(1, Number(counter?.seq || 1));
  return `PAY-${String(seq).padStart(4, "0")}`;
}

export async function allocateNextAgentVoucherNumber(year?: number): Promise<string> {
  const yr = year && Number.isFinite(year) ? year : new Date().getFullYear();
  const counter: any = await Counter.findOneAndUpdate(
    { _id: `agent_payout_voucher_${yr}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const seq = Math.max(1, Number(counter?.seq || 1));
  return `APV-${yr}-${String(seq).padStart(4, "0")}`;
}

export async function allocateNextCongratsCode(): Promise<string> {
  const counter: any = await Counter.findOneAndUpdate(
    { _id: "sales_congrats_code" },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const seq = Math.max(1, Number(counter?.seq || 1));
  return `CGR-${String(seq).padStart(4, "0")}`;
}

/**
 * Guarantees every Sales Agent profile has a stable, unique Agent ID (e.g. AGT-0001).
 */
export async function ensureAgentCodeForProfile(profileId: string): Promise<string> {
  const existing: any = await Profile.findOne({ id: profileId }).select("agent_code").lean();
  if (existing?.agent_code) return String(existing.agent_code);
  const code = await allocateNextAgentCode();
  await Profile.updateOne(
    { id: profileId, $or: [{ agent_code: { $exists: false } }, { agent_code: null }, { agent_code: "" }] },
    { $set: { agent_code: code } }
  );
  const updated: any = await Profile.findOne({ id: profileId }).select("agent_code").lean();
  return String(updated?.agent_code || code);
}
