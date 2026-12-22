import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import Client from "@/models/Client";
import DrSaraSubscription from "@/models/DrSaraSubscription";
import DrSaraUsageLog from "@/models/DrSaraUsageLog";
import { ensureDefaultDrSaraPlans, USD_TO_PKR } from "@/lib/ai/dr-sara-quota";
import { periodKeys } from "@/lib/ai/quota";
import { jsonError, requireSuperAdmin } from "@/lib/ai/admin-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectToDatabase();
    await ensureDefaultDrSaraPlans();
    const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const { day: dayKey } = periodKeys("Asia/Karachi", new Date());

    const [licenses, clients, subs, usages] = await Promise.all([
      License.find({ status: { $in: ["active", "grace"] } })
        .select("id client_id license_key status seats expires_at")
        .sort({ created_at: -1 })
        .lean(),
      Client.find({}).select("id name phone").lean(),
      DrSaraSubscription.find({}).lean(),
      DrSaraUsageLog.find({ day_key: dayKey }).lean(),
    ]);

    const clientMap = new Map<string, any>();
    for (const c of clients as any[]) clientMap.set(String(c.id), c);
    const subMap = new Map<string, any>();
    for (const s of subs as any[]) subMap.set(String(s.license_id), s);
    const usageMap = new Map<string, any>();
    for (const u of usages as any[]) usageMap.set(String(u.license_id), u);

    const rows = (licenses as any[])
      .map((lic) => {
        const cli = clientMap.get(String(lic.client_id));
        const sub = subMap.get(String(lic.id));
        const use = usageMap.get(String(lic.id));
        const costUsd = Number(use?.estimated_cost_usd || 0);
        return {
          license_id: String(lic.id),
          client_id: String(lic.client_id),
          client_name: String(cli?.name || "Unnamed Pharmacy"),
          client_phone: String(cli?.phone || ""),
          license_key: String(lic.license_key),
          license_status: String(lic.status),
          seats: Number(lic.seats || 1),
          enabled: Boolean(sub?.enabled),
          plan_code: String(sub?.plan_code || "free_trial"),
          first_activated_at: sub?.first_activated_at || null,
          billing_cycle_start: sub?.billing_cycle_start || null,
          billing_cycle_end: sub?.billing_cycle_end || null,
          bonus_voice_seconds: Number(sub?.bonus_voice_seconds || 0),
          bonus_vision_scans: Number(sub?.bonus_vision_scans || 0),
          bonus_requests: Number(sub?.bonus_requests || 0),
          custom_daily_voice_seconds: sub?.custom_daily_voice_seconds ?? null,
          custom_daily_vision_scans: sub?.custom_daily_vision_scans ?? null,
          notes: String(sub?.notes || ""),
          used_today: {
            voice_seconds: Number(use?.voice_seconds_used || 0),
            vision_scans: Number(use?.vision_scans_used || 0),
            requests: Number(use?.requests_used || 0),
            sessions: Number(use?.voice_sessions_count || 0),
            estimated_cost_usd: Number(costUsd.toFixed(4)),
            estimated_cost_pkr: Math.round(costUsd * USD_TO_PKR),
          },
        };
      })
      .filter((r) =>
        !q
          ? true
          : r.client_name.toLowerCase().includes(q) ||
            r.license_key.toLowerCase().includes(q) ||
            r.client_phone.toLowerCase().includes(q)
      );

    return NextResponse.json({ ok: true, day_key: dayKey, data: rows });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to load Dr. Sara license access list.", 500);
  }
}

export async function PATCH(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }
  const licenseId = String(body?.license_id || "").trim();
  if (!licenseId) return jsonError("license_id is required.", 400);

  try {
    await connectToDatabase();
    const lic: any = await License.findOne({ id: licenseId }).lean();
    if (!lic) return jsonError("License not found.", 404);

    const setFields: Record<string, any> = {
      client_id: String(lic.client_id),
      updated_by: gate.actor.email,
    };
    if (typeof body?.enabled === "boolean") setFields.enabled = body.enabled;
    if (typeof body?.plan_code === "string" && body.plan_code.trim()) {
      setFields.plan_code = body.plan_code.trim().toLowerCase();
      // Auto-set 30-day billing cycle when assigning a paid plan (unless explicit date provided)
      if (setFields.plan_code !== "free_trial" && !body?.billing_cycle_end) {
        const start = new Date();
        const end = new Date(start.getTime() + 30 * 86_400_000);
        setFields.billing_cycle_start = start;
        setFields.billing_cycle_end = end;
      }
    }
    if (body?.billing_cycle_end !== undefined) {
      setFields.billing_cycle_end = body.billing_cycle_end ? new Date(body.billing_cycle_end) : null;
    }
    if (body?.reset_free_day1 === true) {
      setFields.first_activated_at = new Date();
    }
    if (body?.bonus_voice_seconds !== undefined) setFields.bonus_voice_seconds = Math.max(0, Number(body.bonus_voice_seconds) || 0);
    if (body?.bonus_vision_scans !== undefined) setFields.bonus_vision_scans = Math.max(0, Number(body.bonus_vision_scans) || 0);
    if (body?.bonus_requests !== undefined) setFields.bonus_requests = Math.max(0, Number(body.bonus_requests) || 0);
    if (body?.custom_daily_voice_seconds !== undefined) {
      setFields.custom_daily_voice_seconds = body.custom_daily_voice_seconds === null || body.custom_daily_voice_seconds === ""
        ? null
        : Math.max(0, Number(body.custom_daily_voice_seconds) || 0);
    }
    if (body?.custom_daily_vision_scans !== undefined) {
      setFields.custom_daily_vision_scans = body.custom_daily_vision_scans === null || body.custom_daily_vision_scans === ""
        ? null
        : Math.max(0, Number(body.custom_daily_vision_scans) || 0);
    }
    if (typeof body?.notes === "string") setFields.notes = body.notes.slice(0, 400);

    const updated = await DrSaraSubscription.findOneAndUpdate(
      { license_id: licenseId },
      { $set: setFields },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({ ok: true, data: updated });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to update Dr. Sara access.", 500);
  }
}
