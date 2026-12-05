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
