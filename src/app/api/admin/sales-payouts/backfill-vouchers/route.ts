import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireSuperAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import { ensurePayoutVoucher } from "@/lib/agent-voucher-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const actor = await requireSuperAdminRequest(req);
    await connectToDatabase();

    const missing: any[] = await AgentCommissionPayout.find({
      $or: [
        { voucher_number: { $exists: false } },
        { voucher_number: null },
        { voucher_number: "" },
      ],
    })
      .sort({ paid_at: 1, created_at: 1 })
      .select("id")
      .lean();

    let generated = 0;
    const vouchers: string[] = [];
    for (const row of missing) {
      const res = await ensurePayoutVoucher(row.id, actor.name);
      if (res?.payload?.voucher_number) {
        generated += 1;
        vouchers.push(res.payload.voucher_number);
      }
    }

    await recordAdminActivity({
      actor,
      action: "sales_payout.backfill_vouchers",
      entity_type: "sales_payout",
      entity_id: "bulk",
      summary: `Generated ${generated} historical commission payout voucher(s)`,
      metadata: { generated, sample: vouchers.slice(0, 10) },
    });

    return NextResponse.json({
      ok: true,
      generated,
      vouchers,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to backfill vouchers" }, { status });
  }
}
