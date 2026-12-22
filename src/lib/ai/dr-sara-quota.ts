import connectToDatabase from "@/lib/db";
import DrSaraPlan from "@/models/DrSaraPlan";
import DrSaraSubscription from "@/models/DrSaraSubscription";
import DrSaraUsageLog from "@/models/DrSaraUsageLog";
import { periodKeys } from "./quota";

/** Conservative production API cost estimates (Gemini Live Audio + Flash Lite Vision) */
export const COST_PER_VOICE_MINUTE_USD = 0.035;
export const COST_PER_VISION_SCAN_USD = 0.002;
export const USD_TO_PKR = 278;

export const FREE_QUOTA_EXHAUSTED_LINE_UR =
  "Dear Owner, mera Free quota khatam ho gaya hai, main mazeed kaam ya aap se baat nahi kar sakti. Mera mazeed quota lene ke liye customer support se contact karein.";

export const PAID_QUOTA_EXHAUSTED_LINE_UR =
  "Dear Owner, aaj ka aap ka daily Dr. Sara quota khatam ho gaya hai. Kal phir refresh ho jayega, ya plan upgrade ke liye customer support se contact karein.";

export const DEFAULT_DR_SARA_PLANS = [
  {
    code: "free_trial",
    name: "Free Quota (Smart Decay)",
    description: "Day 1 heavy showcase (15 min voice, 25 invoice scans), tapering daily to Day 4+ (2 min, 3 scans).",
    monthly_price_pkr: 0,
    is_free_trial: true,
    day1_voice_seconds: 900,
    day1_vision_scans: 25,
    day1_requests: 80,
    day2_voice_seconds: 420,
    day2_vision_scans: 12,
    day2_requests: 40,
    day3_voice_seconds: 240,
    day3_vision_scans: 6,
    day3_requests: 20,
    daily_voice_seconds: 120,
    daily_vision_scans: 3,
    daily_requests: 10,
    enabled: true,
    sort_order: 1,
  },
  {
    code: "starter",
    name: "Starter Monthly",
    description: "For small single-counter medical stores: 10 min/day live voice + 15 invoice scans/day.",
    monthly_price_pkr: 1500,
    is_free_trial: false,
    day1_voice_seconds: 600,
    day1_vision_scans: 15,
    day1_requests: 60,
    day2_voice_seconds: 600,
    day2_vision_scans: 15,
    day2_requests: 60,
    day3_voice_seconds: 600,
    day3_vision_scans: 15,
    day3_requests: 60,
    daily_voice_seconds: 600,
    daily_vision_scans: 15,
    daily_requests: 60,
    enabled: true,
    sort_order: 2,
  },
  {
    code: "growth",
    name: "Growth Monthly",
    description: "Busy pharmacies: 30 min/day live voice + 50 invoice scans/day.",
    monthly_price_pkr: 3500,
    is_free_trial: false,
    day1_voice_seconds: 1800,
    day1_vision_scans: 50,
    day1_requests: 180,
    day2_voice_seconds: 1800,
    day2_vision_scans: 50,
    day2_requests: 180,
    day3_voice_seconds: 1800,
    day3_vision_scans: 50,
    day3_requests: 180,
    daily_voice_seconds: 1800,
    daily_vision_scans: 50,
    daily_requests: 180,
    enabled: true,
    sort_order: 3,
  },
  {
    code: "pro",
    name: "Pro Monthly",
    description: "High-volume multi-counter chains: 90 min/day live voice + 150 invoice scans/day.",
    monthly_price_pkr: 7500,
    is_free_trial: false,
    day1_voice_seconds: 5400,
    day1_vision_scans: 150,
    day1_requests: 500,
    day2_voice_seconds: 5400,
    day2_vision_scans: 150,
    day2_requests: 500,
    day3_voice_seconds: 5400,
    day3_vision_scans: 150,
    day3_requests: 500,
    daily_voice_seconds: 5400,
    daily_vision_scans: 150,
    daily_requests: 500,
    enabled: true,
    sort_order: 4,
  },
] as const;

let plansSeeded = false;

export async function ensureDefaultDrSaraPlans(): Promise<void> {
  await connectToDatabase();
  if (plansSeeded) return;
  const count = await DrSaraPlan.countDocuments();
  if (count === 0) {
    for (const p of DEFAULT_DR_SARA_PLANS) {
      await DrSaraPlan.updateOne({ code: p.code }, { $setOnInsert: p }, { upsert: true });
    }
  }
  plansSeeded = true;
}

export async function getAllDrSaraPlans() {
  await ensureDefaultDrSaraPlans();
  return DrSaraPlan.find({}).sort({ sort_order: 1, monthly_price_pkr: 1 }).lean();
}

export interface DrSaraQuotaStatus {
  enabled: boolean;
  showButton: boolean;
  planCode: string;
  planName: string;
  isFreeTrial: boolean;
  tierDay: number;
  dayKey: string;
  billingCycleEnd: string | null;
  planExpired: boolean;
  dailyLimits: { voiceSeconds: number; visionScans: number; requests: number };
  bonus: { voiceSeconds: number; visionScans: number; requests: number };
  usedToday: { voiceSeconds: number; visionScans: number; requests: number; estimatedCostUsd: number; estimatedCostPkr: number };
  remaining: { voiceSeconds: number; visionScans: number; requests: number };
  quotaExhausted: boolean;
  exhaustedReason: null | "access_disabled" | "voice_exhausted" | "vision_exhausted" | "requests_exhausted";
  exhaustedMessage: string | null;
}

function getTierLimitsFromPlan(plan: any, tierDay: number) {
  if (plan?.is_free_trial) {
    if (tierDay <= 1) {
      return {
        voiceSeconds: Number(plan.day1_voice_seconds ?? 900),
        visionScans: Number(plan.day1_vision_scans ?? 25),
        requests: Number(plan.day1_requests ?? 80),
      };
    }
    if (tierDay === 2) {
      return {
        voiceSeconds: Number(plan.day2_voice_seconds ?? 420),
        visionScans: Number(plan.day2_vision_scans ?? 12),
        requests: Number(plan.day2_requests ?? 40),
      };
    }
    if (tierDay === 3) {
      return {
        voiceSeconds: Number(plan.day3_voice_seconds ?? 240),
        visionScans: Number(plan.day3_vision_scans ?? 6),
        requests: Number(plan.day3_requests ?? 20),
      };
    }
  }
  return {
    voiceSeconds: Number(plan?.daily_voice_seconds ?? 120),
    visionScans: Number(plan?.daily_vision_scans ?? 3),
    requests: Number(plan?.daily_requests ?? 10),
  };
}

export async function getDrSaraQuotaStatus(
  licenseId: string,
  clientId: string,
  kind: "status" | "voice" | "vision" | "request" = "status",
  now: Date = new Date()
): Promise<DrSaraQuotaStatus> {
  await ensureDefaultDrSaraPlans();
  const { day: dayKey } = periodKeys("Asia/Karachi", now);

  const sub: any = await DrSaraSubscription.findOne({ license_id: licenseId }).lean();
  if (!sub || !sub.enabled) {
    return {
      enabled: false,
      showButton: false,
      planCode: "none",
      planName: "Disabled",
      isFreeTrial: false,
      tierDay: 1,
      dayKey,
      billingCycleEnd: null,
      planExpired: false,
      dailyLimits: { voiceSeconds: 0, visionScans: 0, requests: 0 },
      bonus: { voiceSeconds: 0, visionScans: 0, requests: 0 },
      usedToday: { voiceSeconds: 0, visionScans: 0, requests: 0, estimatedCostUsd: 0, estimatedCostPkr: 0 },
      remaining: { voiceSeconds: 0, visionScans: 0, requests: 0 },
      quotaExhausted: true,
      exhaustedReason: "access_disabled",
      exhaustedMessage: "Dr. Sara assistant is not enabled for this pharmacy license.",
    };
  }

  // Determine active plan (if a paid monthly cycle expired, cleanly drop to Free Quota!)
  let assignedPlan: any = await DrSaraPlan.findOne({ code: sub.plan_code }).lean();
  let planExpired = false;
  if (!assignedPlan) {
    assignedPlan = await DrSaraPlan.findOne({ code: "free_trial" }).lean();
  }
  if (
    assignedPlan &&
    !assignedPlan.is_free_trial &&
    sub.billing_cycle_end &&
    new Date(sub.billing_cycle_end).getTime() < now.getTime()
  ) {
    planExpired = true;
    const freePlan = await DrSaraPlan.findOne({ code: "free_trial" }).lean();
    if (freePlan) assignedPlan = freePlan;
  }

  const firstAt = sub.first_activated_at ? new Date(sub.first_activated_at) : now;
  const elapsedDays = Math.max(0, Math.floor((now.getTime() - firstAt.getTime()) / 86_400_000));
  const tierDay = elapsedDays + 1;

  const base = getTierLimitsFromPlan(assignedPlan, tierDay);
  const dailyLimits = {
    voiceSeconds: sub.custom_daily_voice_seconds ?? base.voiceSeconds,
    visionScans: sub.custom_daily_vision_scans ?? base.visionScans,
    requests: sub.custom_daily_requests ?? base.requests,
  };
  const bonus = {
    voiceSeconds: Math.max(0, Number(sub.bonus_voice_seconds || 0)),
    visionScans: Math.max(0, Number(sub.bonus_vision_scans || 0)),
    requests: Math.max(0, Number(sub.bonus_requests || 0)),
  };

  const usage: any = await DrSaraUsageLog.findOne({ license_id: licenseId, day_key: dayKey }).lean();
  const usedToday = {
    voiceSeconds: Math.max(0, Number(usage?.voice_seconds_used || 0)),
    visionScans: Math.max(0, Number(usage?.vision_scans_used || 0)),
    requests: Math.max(0, Number(usage?.requests_used || 0)),
    estimatedCostUsd: Number((usage?.estimated_cost_usd || 0).toFixed(4)),
    estimatedCostPkr: Math.round((usage?.estimated_cost_usd || 0) * USD_TO_PKR),
  };

  const remaining = {
    voiceSeconds: Math.max(0, dailyLimits.voiceSeconds + bonus.voiceSeconds - usedToday.voiceSeconds),
    visionScans: Math.max(0, dailyLimits.visionScans + bonus.visionScans - usedToday.visionScans),
    requests: Math.max(0, dailyLimits.requests + bonus.requests - usedToday.requests),
  };

  const isFreeTrial = Boolean(assignedPlan?.is_free_trial);
  const exhaustedMsg = isFreeTrial ? FREE_QUOTA_EXHAUSTED_LINE_UR : PAID_QUOTA_EXHAUSTED_LINE_UR;

  let exhaustedReason: DrSaraQuotaStatus["exhaustedReason"] = null;
  if (kind === "voice" && remaining.voiceSeconds <= 0) exhaustedReason = "voice_exhausted";
  else if (kind === "vision" && remaining.visionScans <= 0) exhaustedReason = "vision_exhausted";
  else if (kind === "request" && remaining.requests <= 0) exhaustedReason = "requests_exhausted";
  else if (kind === "status" && remaining.voiceSeconds <= 0 && remaining.visionScans <= 0) exhaustedReason = "voice_exhausted";

  return {
    enabled: true,
    showButton: true,
    planCode: String(assignedPlan?.code || "free_trial"),
    planName: String(assignedPlan?.name || "Free Quota"),
    isFreeTrial,
    tierDay,
    dayKey,
    billingCycleEnd: sub.billing_cycle_end ? new Date(sub.billing_cycle_end).toISOString() : null,
    planExpired,
    dailyLimits,
    bonus,
    usedToday,
    remaining,
    quotaExhausted: exhaustedReason !== null,
    exhaustedReason,
    exhaustedMessage: exhaustedReason ? exhaustedMsg : null,
  };
}

/** Records atomic daily usage + estimated API cost ($). Safe against spoofed values. */
export async function recordDrSaraUsage(params: {
  licenseId: string;
  clientId: string;
  voiceSecondsDelta?: number;
  visionScansDelta?: number;
  requestsDelta?: number;
  sessionStarted?: boolean;
}) {
  await connectToDatabase();
  const now = new Date();
  const { day: dayKey } = periodKeys("Asia/Karachi", now);

  const sec = Math.max(0, Math.min(3600, Math.round(Number(params.voiceSecondsDelta) || 0)));
  const scans = Math.max(0, Math.min(10, Math.round(Number(params.visionScansDelta) || 0)));
  const reqs = Math.max(0, Math.min(20, Math.round(Number(params.requestsDelta) || 0)));
  const sess = params.sessionStarted ? 1 : 0;

  if (sec === 0 && scans === 0 && reqs === 0 && sess === 0) return;

  // Stamp first_activated_at on the very first real Dr. Sara interaction so Day-1 decay starts fairly!
  await DrSaraSubscription.updateOne(
    { license_id: params.licenseId, first_activated_at: null },
    { $set: { first_activated_at: now } }
  );

  const costDelta = (sec / 60) * COST_PER_VOICE_MINUTE_USD + scans * COST_PER_VISION_SCAN_USD;
  await DrSaraUsageLog.updateOne(
    { license_id: params.licenseId, day_key: dayKey },
    {
      $setOnInsert: { client_id: params.clientId },
      $inc: {
        voice_seconds_used: sec,
        voice_sessions_count: sess,
        vision_scans_used: scans,
        requests_used: reqs,
        estimated_cost_usd: costDelta,
      },
      $set: { last_event_at: now },
    },
    { upsert: true }
  );
}
