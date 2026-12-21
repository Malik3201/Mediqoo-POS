import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import SalesLead from "@/models/SalesLead";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();
    const { id } = await context.params;

    const lead: any = await SalesLead.findOne({ id });
    if (!lead) {
      return NextResponse.json({ ok: false, error: "Lead not found." }, { status: 404 });
    }
    if (actor.isSalesAgent && lead.agent_user_id !== actor.userId) {
      return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
    }
    if (!lead.congrats_popup_seen_at) {
      lead.congrats_popup_seen_at = new Date();
      await lead.save();
    }
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to acknowledge celebration" }, { status });
  }
}
