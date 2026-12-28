import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import LicenseSeat from "@/models/LicenseSeat";
import Client from "@/models/Client";
import AuditLog from "@/models/AuditLog";
import CountryChangeRequest from "@/models/CountryChangeRequest";
import { getAdminCountryProfile, normalizeCountryCode } from "@/lib/country";
import { sendAdminAlert } from "@/lib/email";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/**
 * POST /api/public/license-status/request-country-change
 *
 * Allows an authenticated Main POS seat to request an isolated country edition switch
 * (e.g. PK -> GH). NEVER accepts or transmits raw pharmacy business transactions, and
 * NEVER activates Ghana locally — only creates an audited pending request for Super Admin.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const licenseKey = String(body?.license_key || "").trim();
    const machineId = String(body?.machine_id || "").trim();
    const requestedCountry = String(body?.requested_country || "").trim().toUpperCase();
    const reason = body?.reason ? String(body.reason).trim().slice(0, 500) : null;
    const appVersion = body?.app_version ? String(body.app_version).trim().slice(0, 40) : null;
    const requestedBy = body?.requested_by ? String(body.requested_by).trim().slice(0, 120) : "POS Operator";
    const hasPostedTransactions = Boolean(body?.compatibility?.has_posted_transactions);

    if (!licenseKey || !machineId || (requestedCountry !== "PK" && requestedCountry !== "GH")) {
      return NextResponse.json(
        { error: "missing_or_invalid_fields", message: "license_key, machine_id, and valid requested_country (PK|GH) are required." },
        { status: 400, headers: CORS }
      );
    }

    await connectToDatabase();

    const license: any = await License.findOne({ license_key: licenseKey });
    if (!license) {
      return NextResponse.json({ error: "invalid_license" }, { status: 401, headers: CORS });
    }
    if (license.status !== "active") {
      return NextResponse.json({ error: "license_not_active" }, { status: 403, headers: CORS });
    }

    const seat: any = await LicenseSeat.findOne({ license_id: license.id, machine_id: machineId }).lean();
    if (!seat) {
      return NextResponse.json({ error: "machine_not_registered" }, { status: 403, headers: CORS });
    }
    if (seat.role === "client") {
      return NextResponse.json(
        { error: "main_seat_required", message: "Country change requests must be initiated from the Main POS PC." },
        { status: 403, headers: CORS }
      );
    }

    const currentCountry = normalizeCountryCode(license.country_code);
    if (currentCountry === requestedCountry) {
      return NextResponse.json(
        { ok: true, status: "already_active", country_code: currentCountry, message: `License is already active in ${requestedCountry}.` },
        { headers: CORS }
      );
    }

    // Idempotent duplicate guard: reuse any existing pending request for this license
    const existingPending: any = await CountryChangeRequest.findOne({
      license_id: license.id,
      status: "pending",
    }).lean();
    if (existingPending) {
      return NextResponse.json(
        {
          ok: true,
          duplicate: true,
          status: "pending",
          request_id: existingPending.id,
          requested_country: existingPending.requested_country,
          requested_at: existingPending.requested_at,
          message: "A country change request is already pending approval from AivraSol Support.",
        },
        { status: 200, headers: CORS }
      );
    }

    const client: any = await Client.findOne({ id: license.client_id }).select("name").lean();
    const pharmacyName = String(body?.pharmacy_name || client?.name || "Pharmacy").slice(0, 120);
    const targetProfile = getAdminCountryProfile(requestedCountry);

    const requestDoc: any = await CountryChangeRequest.create({
      client_id: license.client_id,
      license_id: license.id,
      license_key: license.license_key,
      pharmacy_name: pharmacyName,
      current_country: currentCountry,
      requested_country: requestedCountry,
      current_profile_version: Number(license.country_profile_version || 1),
      requested_profile_version: targetProfile.profileVersion,
      status: "pending",
      reason,
      device_id: machineId,
      seat_id: seat.id,
      app_version: appVersion,
      requested_by: requestedBy,
      requested_at: new Date(),
      compatibility_checks: {
        has_posted_transactions: hasPostedTransactions,
        isolated_workspace_required: true, // Always isolate country switches!
        tax_engine_ready: targetProfile.taxComplianceStatus === "integrated",
        catalog_status: targetProfile.catalogStatus,
        app_version: appVersion,
      },
    });

    await License.findOneAndUpdate(
      { id: license.id },
      {
        $set: {
          country_switch: {
            status: "pending",
            requested_country: requestedCountry,
            current_country: currentCountry,
            request_id: requestDoc.id,
            requested_at: requestDoc.requested_at,
            requested_by: requestedBy,
            decided_at: null,
            decided_by: null,
            rejection_reason: null,
            workspace_id: license.workspace_id || null,
            profile_version: targetProfile.profileVersion,
          },
        },
      }
    );

    await AuditLog.create({
      action: "country_change_requested",
      entity_type: "license",
      entity_id: license.id,
      summary: `${pharmacyName} requested switch from ${currentCountry} to ${requestedCountry}`,
      metadata: {
        request_id: requestDoc.id,
        current_country: currentCountry,
        requested_country: requestedCountry,
        has_posted_transactions: hasPostedTransactions,
        app_version: appVersion,
      },
    }).catch(() => {});

    // Non-blocking optional admin alert email (never leaks credentials or raw business data)
    void sendAdminAlert(
      pharmacyName,
      requestedBy || "POS Operator",
      "issue",
      [
        `Country Change Request: ${currentCountry} → ${requestedCountry}`,
        `Has Posted Transactions: ${hasPostedTransactions ? "Yes (Isolated workspace required)" : "No"}`,
        `POS Version: ${appVersion || "unknown"}`,
        reason ? `Reason: ${reason}` : null,
        `Review in Admin Panel → Country Requests.`,
      ]
        .filter(Boolean)
        .join("\n")
    ).catch(() => {});

    return NextResponse.json(
      {
        ok: true,
        status: "pending",
        request_id: requestDoc.id,
        current_country: currentCountry,
        requested_country: requestedCountry,
        requested_at: requestDoc.requested_at,
        message: "Your country change request has been submitted for AivraSol Support approval.",
      },
      { status: 201, headers: CORS }
    );
  } catch (err: any) {
    if (err?.code === 11000) {
      return NextResponse.json(
        { ok: true, duplicate: true, status: "pending", message: "A country change request is already pending approval." },
        { status: 200, headers: CORS }
      );
    }
    console.error("[request-country-change] Error:", err);
    return NextResponse.json({ error: "internal_error" }, { status: 500, headers: CORS });
  }
}
