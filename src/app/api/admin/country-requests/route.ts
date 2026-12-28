import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import connectToDatabase from "@/lib/db";
import CountryChangeRequest from "@/models/CountryChangeRequest";

export async function GET(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  if (!token || token.role === "sales_agent") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: token ? 403 : 401 });
  }

  await connectToDatabase();
  const statusFilter = String(req.nextUrl.searchParams.get("status") || "").trim();
  const query: Record<string, any> = {};
  if (["pending", "approved", "rejected"].includes(statusFilter)) {
    query.status = statusFilter;
  }

  const [requests, pendingCount] = await Promise.all([
    CountryChangeRequest.find(query).sort({ requested_at: -1 }).limit(200).lean(),
    CountryChangeRequest.countDocuments({ status: "pending" }),
  ]);

  return NextResponse.json({
    ok: true,
    pending_count: pendingCount,
    requests: requests.map((r: any) => ({
      id: r.id,
      client_id: r.client_id,
      license_id: r.license_id,
      license_key: r.license_key,
      pharmacy_name: r.pharmacy_name,
      current_country: r.current_country,
      requested_country: r.requested_country,
      current_profile_version: r.current_profile_version,
      requested_profile_version: r.requested_profile_version,
      status: r.status,
      reason: r.reason,
      device_id: r.device_id,
      seat_id: r.seat_id,
      app_version: r.app_version,
      requested_by: r.requested_by,
      requested_at: r.requested_at,
      compatibility_checks: r.compatibility_checks,
      approved_workspace_id: r.approved_workspace_id,
      decided_at: r.decided_at,
      decided_by: r.decided_by,
      rejection_reason: r.rejection_reason,
      admin_notes: r.admin_notes,
    })),
  });
}
