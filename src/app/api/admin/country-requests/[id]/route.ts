import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import connectToDatabase from "@/lib/db";
import CountryChangeRequest from "@/models/CountryChangeRequest";
import License from "@/models/License";
import AuditLog from "@/models/AuditLog";
import { getAdminCountryProfile } from "@/lib/country";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  if (!token || token.role === "sales_agent") {
    return NextResponse.json({ ok: false, error: "Forbidden" }, { status: token ? 403 : 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const action = String(body?.action || "").trim().toLowerCase();
  const note = body?.notes ? String(body.notes).trim().slice(0, 500) : null;
  const rejectionReason = body?.rejection_reason ? String(body.rejection_reason).trim().slice(0, 500) : null;

  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ ok: false, error: "action must be 'approve' or 'reject'" }, { status: 400 });
  }

  await connectToDatabase();

  const requestDoc: any = await CountryChangeRequest.findOne({ id });
  if (!requestDoc) {
    return NextResponse.json({ ok: false, error: "Request not found" }, { status: 404 });
  }
  if (requestDoc.status !== "pending") {
    return NextResponse.json(
      { ok: false, error: `Request already ${requestDoc.status}.` },
      { status: 409 }
    );
  }

  const actorLabel = String(token.email || token.name || token.sub || "Super Admin");
  const now = new Date();

  if (action === "approve") {
    const targetProfile = getAdminCountryProfile(requestDoc.requested_country);
    // Always mint a dedicated isolated workspace ID when switching countries so existing PK data is never relabeled!
    const workspaceId = `${requestDoc.requested_country.toLowerCase()}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

    const updatedReq = await CountryChangeRequest.findOneAndUpdate(
      { id, status: "pending" },
      {
        $set: {
          status: "approved",
          approved_workspace_id: workspaceId,
          decided_at: now,
          decided_by: actorLabel,
          admin_notes: note,
        },
      },
      { new: true }
    ).lean();
    if (!updatedReq) {
      return NextResponse.json({ ok: false, error: "Request already decided." }, { status: 409 });
    }

    await License.findOneAndUpdate(
      { id: requestDoc.license_id },
      {
        $set: {
          country_code: requestDoc.requested_country,
          country_profile_version: targetProfile.profileVersion,
          workspace_id: workspaceId,
          country_switch: {
            status: "approved",
            requested_country: requestDoc.requested_country,
            current_country: requestDoc.requested_country,
            request_id: requestDoc.id,
            requested_at: requestDoc.requested_at,
            requested_by: requestDoc.requested_by,
            decided_at: now,
            decided_by: actorLabel,
            rejection_reason: null,
            workspace_id: workspaceId,
            profile_version: targetProfile.profileVersion,
          },
        },
      }
    );

    await AuditLog.create({
      action: "country_change_approved",
      actor_id: String(token.sub || ""),
      actor_email: String(token.email || ""),
      actor_role: String(token.role || "admin"),
      entity_type: "license",
      entity_id: requestDoc.license_id,
      summary: `Approved ${requestDoc.pharmacy_name} country switch ${requestDoc.current_country} → ${requestDoc.requested_country} (isolated workspace ${workspaceId})`,
      metadata: {
        request_id: requestDoc.id,
        previous_country: requestDoc.current_country,
        new_country: requestDoc.requested_country,
        workspace_id: workspaceId,
        notes: note,
      },
    }).catch(() => {});

    return NextResponse.json({ ok: true, status: "approved", workspace_id: workspaceId, request: updatedReq });
  }

  // Reject path: keep license.country_code & workspace_id COMPLETELY untouched!
  const updatedReq = await CountryChangeRequest.findOneAndUpdate(
    { id, status: "pending" },
    {
      $set: {
        status: "rejected",
        decided_at: now,
        decided_by: actorLabel,
        rejection_reason: rejectionReason || "Request rejected by AivraSol Support.",
        admin_notes: note,
      },
    },
    { new: true }
  ).lean();
  if (!updatedReq) {
    return NextResponse.json({ ok: false, error: "Request already decided." }, { status: 409 });
  }

  await License.findOneAndUpdate(
    { id: requestDoc.license_id },
    {
      $set: {
        country_switch: {
          status: "rejected",
          requested_country: requestDoc.requested_country,
          current_country: requestDoc.current_country,
          request_id: requestDoc.id,
          requested_at: requestDoc.requested_at,
          requested_by: requestDoc.requested_by,
          decided_at: now,
          decided_by: actorLabel,
          rejection_reason: rejectionReason || "Request rejected by AivraSol Support.",
          workspace_id: null,
          profile_version: requestDoc.requested_profile_version || 1,
        },
      },
    }
  );

  await AuditLog.create({
    action: "country_change_rejected",
    actor_id: String(token.sub || ""),
    actor_email: String(token.email || ""),
    actor_role: String(token.role || "admin"),
    entity_type: "license",
    entity_id: requestDoc.license_id,
    summary: `Rejected ${requestDoc.pharmacy_name} country switch ${requestDoc.current_country} → ${requestDoc.requested_country}`,
    metadata: {
      request_id: requestDoc.id,
      rejection_reason: rejectionReason,
      notes: note,
    },
  }).catch(() => {});

  return NextResponse.json({ ok: true, status: "rejected", request: updatedReq });
}
