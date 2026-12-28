import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import connectToDatabase from "@/lib/db";
import AuditLog from "@/models/AuditLog";
import BusinessTemplate from "@/models/BusinessTemplate";
import ClientTemplate from "@/models/ClientTemplate";
import Client from "@/models/Client";
import LicenseCounter from "@/models/LicenseCounter";
import LicenseSeat from "@/models/LicenseSeat";
import License from "@/models/License";
import Package from "@/models/Package";
import Profile from "@/models/Profile";
import Project from "@/models/Project";
import ReleaseInstall from "@/models/ReleaseInstall";
import Release from "@/models/Release";
import UserRole from "@/models/UserRole";
import AnalyticsBootstrap from "@/models/AnalyticsBootstrap";
import HistoricalDailyAnalytics from "@/models/HistoricalDailyAnalytics";
import HistoricalTopProduct from "@/models/HistoricalTopProduct";
import HistoricalRecentSale from "@/models/HistoricalRecentSale";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import LicensePayment from "@/models/LicensePayment";
import LicenseRenewalInvoice from "@/models/LicenseRenewalInvoice";
import RenewalNotification from "@/models/RenewalNotification";
import BillingUsage from "@/models/BillingUsage";
import BillingAdjustment from "@/models/BillingAdjustment";
import WhatsAppIntegration from "@/models/WhatsAppIntegration";
import { maskPhoneNumber } from "@/lib/whatsapp/crypto";
import { resolveCloudServicesState } from "@/lib/cloud-services";
import { requireAdminRequest, AdminAuthError } from "@/lib/admin-auth";
import { describeModelMutation, recordAdminActivity } from "@/lib/audit-logger";

const modelsMap: Record<string, any> = {
  "audit_logs": AuditLog,
  "business_templates": BusinessTemplate,
  "client_templates": ClientTemplate,
  "clients": Client,
  "license_counters": LicenseCounter,
  "license_seats": LicenseSeat,
  "licenses": License,
  "packages": Package,
  "profiles": Profile,
  "projects": Project,
  "release_installs": ReleaseInstall,
  "releases": Release,
  "user_roles": UserRole,
  "analytics_bootstraps": AnalyticsBootstrap,
  "historical_daily_analytics": HistoricalDailyAnalytics,
  "historical_top_products": HistoricalTopProduct,
  "historical_recent_sales": HistoricalRecentSale,
  "license_billing_periods": LicenseBillingPeriod,
  "license_payments": LicensePayment,
  "license_renewal_invoices": LicenseRenewalInvoice,
  "renewal_notifications": RenewalNotification,
  "billing_usage": BillingUsage,
  "billing_adjustments": BillingAdjustment,
};

// Fields that must not be modified via the generic PATCH API.
// Structural changes to identity fields must go through dedicated endpoints.
const PATCH_PROTECTED_FIELDS: Record<string, string[]> = {
  license_seats:    ["id", "license_id", "terminal_number", "machine_id", "first_seen_at"],
  license_counters: ["id", "license_id"],  // counter value managed by register-seat only
  licenses:         ["id", "license_key", "client_id", "project_id"],
  clients:          ["id"],
  projects:         ["id", "slug"],
  // Billing records are immutable — no PATCH allowed
  billing_usage:       ["id", "license_id", "client_id", "invoice_uuid", "billing_period_id", "rate_snapshot", "amount", "occurred_at", "received_at", "unit_count", "billing_cycle_start", "billing_cycle_end", "terminal_id", "terminal_number", "invoice_number_snapshot", "created_at"],
  billing_adjustments: ["id", "license_id", "client_id", "billing_period_id", "type", "amount", "currency", "reason", "recorded_by", "reverses_adjustment_id", "created_at"],
  releases:            ["id", "manifest_json", "manifest_signature", "manifest_key_id", "signature_status", "object_key", "sha256", "installer_size", "app_type", "platform", "release_seq"],
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ model: string }> }) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if ((token as any).role === "sales_agent") {
    return NextResponse.json({ error: "Forbidden: Sales Agents cannot access admin data models." }, { status: 403 });
  }

  const { model } = await params;
  const Model = modelsMap[model];
  if (!Model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  await connectToDatabase();
  
  const searchParams = req.nextUrl.searchParams;
  let query: any = {};
  
  // Basic query mapping (e.g. ?client_id=123)
  searchParams.forEach((value, key) => {
    if (key !== "limit" && key !== "sort" && key !== "select" && key !== "populate") {
      query[key] = value;
    }
  });

  const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit") as string, 10) : 0;
  const populateParams = searchParams.get("populate");
  
  try {
    let mQuery = Model.find(query).limit(limit);
    if (populateParams) {
      const paths = populateParams.split(",");
      paths.forEach(p => { mQuery = mQuery.populate(p.trim()); });
    }
    const data = await mQuery.lean();

    if (model === "license_billing_periods") {
      // Auto-heal broken cron periods and backfill missing AnalyticsEvent sales for ALL active per_invoice licenses
      // (even licenses that currently have 0 billing period rows!)
      const activePerInvoiceLicenses = await License.find({
        "billing.enabled": true,
        "billing.model": "per_invoice",
      }).lean<any[]>();

      const eligiblePerInvoice = activePerInvoiceLicenses.filter(
        (l: any) => l.billing?.recurring_enabled !== false
      );

      if (eligiblePerInvoice.length > 0) {
        const { reconcileLicenseIfNeeded } = await import("@/lib/per-invoice-reconcile");
        await Promise.all(
          eligiblePerInvoice.map((lic) => reconcileLicenseIfNeeded(lic).catch(() => null))
        );
      }

      // Reload periods after auto-reconciliation so newly created/repaired periods are included
      const refreshedData: any[] =
        eligiblePerInvoice.length > 0
          ? await Model.find(query).limit(limit).lean()
          : data;

      if (refreshedData.length === 0) {
        return NextResponse.json([]);
      }

      const licenseIds = [...new Set(refreshedData.map((d: any) => d.license_id).filter(Boolean))];
      const licenseDocs = await License.find({ id: { $in: licenseIds } })
        .select("id billing.model billing.rate_per_invoice")
        .lean<any[]>();
      const licenseModelMap = new Map<string, string>();
      licenseDocs.forEach((l: any) => licenseModelMap.set(l.id, l.billing?.model));

      const periodIds = refreshedData.map((d: any) => d.id);

      const usageSummary = await BillingUsage.aggregate([
        { $match: { billing_period_id: { $in: periodIds } } },
        { $group: { _id: "$billing_period_id", count: { $sum: { $ifNull: ["$unit_count", 1] } }, total_amount: { $sum: "$amount" } } }
      ]);
      const usageMap = new Map<string, { count: number; total_amount: number }>();
      usageSummary.forEach((u: any) => usageMap.set(u._id, u));

      const rawPayments = await LicensePayment.find({ license_id: { $in: licenseIds } }).lean<any[]>();
      const adjustments = await BillingAdjustment.find({ license_id: { $in: licenseIds } }).lean<any[]>();

      const { deriveOutstanding, deriveEffectiveStatus, isSetupPayment } = await import("@/lib/billing");
      const recurringPayments = rawPayments.filter((p: any) => !isSetupPayment(p));

      // Attach account-level adjustments (billing_period_id: null) to the latest accrued period per license
      const latestPeriodByLicense = new Map<string, string>();
      const nowMs = Date.now();
      for (const d of refreshedData) {
        const startMs = new Date(d.period_start).getTime();
        if (startMs <= nowMs) {
          const prevId = latestPeriodByLicense.get(d.license_id);
          const prevDoc = prevId ? refreshedData.find((x: any) => x.id === prevId) : null;
          if (!prevDoc || startMs >= new Date(prevDoc.period_start).getTime()) {
            latestPeriodByLicense.set(d.license_id, d.id);
          }
        }
      }

      refreshedData.forEach((d: any) => {
        const effectiveModel = d.billing_model || licenseModelMap.get(d.license_id) || "fixed";

        if (effectiveModel === "per_invoice") {
          const usage = usageMap.get(d.id) || { count: 0, total_amount: 0 };
          const directPayments = recurringPayments.filter(
            (p: any) =>
              p.billing_period_id === d.id &&
              (!Array.isArray(p.billing_period_ids) || p.billing_period_ids.length <= 1)
          );
          const directPaid = directPayments.reduce((sum: number, p: any) => sum + (p.amount_paid || 0), 0);
          // For multi-period payments, LicenseBillingPeriod.amount_paid holds the exact per-period FIFO allocation
          const hasMultiPeriodPayment = recurringPayments.some(
            (p: any) => Array.isArray(p.billing_period_ids) && p.billing_period_ids.length > 1 && p.billing_period_ids.includes(d.id)
          );
          const totalPaid = hasMultiPeriodPayment
            ? Math.max(Number(d.amount_paid || 0), directPaid)
            : Math.max(directPaid, Number(d.amount_paid || 0));

          const periodAdjustments = adjustments.filter(
            (a: any) =>
              a.license_id === d.license_id &&
              (a.billing_period_id === d.id ||
                (!a.billing_period_id && latestPeriodByLicense.get(d.license_id) === d.id))
          );

          const adjNet = periodAdjustments.reduce(
            (sum: number, adj: any) => sum + (adj.type === "debit" ? adj.amount : -adj.amount),
            0
          );
          const adjustedCharges = Math.max(0, usage.total_amount + adjNet);

          d.billing_model = "per_invoice";
          d.invoice_count = usage.count;
          d.usage_charges = usage.total_amount;
          d.amount_due = adjustedCharges;
          d.amount_paid = totalPaid;
          d.outstanding = Math.max(0, deriveOutstanding(usage.total_amount, periodAdjustments, totalPaid));
          d.effective_status = deriveEffectiveStatus(adjustedCharges, totalPaid);
        }
      });

      return NextResponse.json(refreshedData);
    }

    if (model === "licenses" && data.length > 0) {
      const licIds = data.map((d: any) => d.id).filter(Boolean);
      const waDocs = await WhatsAppIntegration.find({ license_id: { $in: licIds } })
        .select("license_id enabled connection_status sender_number recipients last_successful_message_at last_error provider plan_tier token_mask api_url instance_id")
        .lean()
        .catch(() => []);
      const waMap = new Map<string, any>();
      for (const w of waDocs as any[]) {
        const configured = Boolean(w.api_url && w.instance_id && w.token_mask);
        waMap.set(w.license_id, {
          status: configured ? w.connection_status || "waiting_for_qr" : "not_configured",
          configured,
          enabled: Boolean(w.enabled),
          masked_sender: w.sender_number ? maskPhoneNumber(w.sender_number) : null,
          recipient_count: Array.isArray(w.recipients) ? w.recipients.length : 0,
          last_successful_message_at: w.last_successful_message_at || null,
          last_error: w.last_error || null,
        });
      }
      data.forEach((d: any) => {
        const hasRecoverySecret = Boolean(d.backup_recovery_secret?.encrypted_value);
        const recoveryUpdatedAt = d.backup_recovery_secret?.updated_at || null;
        // Never expose encrypted recovery secret payload in licenses list API
        delete d.backup_recovery_secret;

        d.whatsapp_alerts = waMap.get(d.id) || {
          status: "not_configured",
          configured: false,
          enabled: false,
          masked_sender: null,
          recipient_count: 0,
          last_successful_message_at: null,
          last_error: null,
        };
        d.cloud_services = resolveCloudServicesState({
          features: d.features,
          hasRecoverySecret,
          recoveryUpdatedAt,
          whatsappAlerts: d.whatsapp_alerts,
        });
      });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ model: string }> }) {
  let actor;
  try {
    actor = await requireAdminRequest(req);
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 401;
    return NextResponse.json({ error: err?.message || "Unauthorized" }, { status });
  }

  const { model } = await params;
  const Model = modelsMap[model];
  if (!Model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  await connectToDatabase();
  
  try {
    const body = await req.json();
    if (model === "releases" && (body?.app_type === "android-pos" || body?.platform === "android")) {
      return NextResponse.json(
        { error: "Android POS releases must be created through /api/admin/releases so R2 integrity and Ed25519 signing are enforced." },
        { status: 400 }
      );
    }

    // If caller logs an explicit audit_log row, enrich it server-side with the real authenticated admin's name & role
    if (model === "audit_logs") {
      const enriched = {
        ...body,
        actor_id: actor.userId,
        actor_name: actor.name,
        actor_email: actor.email,
        actor_role: actor.roleName,
      };
      const newAudit = await Model.create(enriched);
      return NextResponse.json(newAudit);
    }

    // Stamp creator / issuer identity cleanly when not already provided
    if (model === "clients" || model === "projects" || model === "packages") {
      if (!body.created_by) body.created_by = actor.name || actor.userId;
    } else if (model === "licenses") {
      if (!body.issued_by) body.issued_by = actor.name || actor.userId;
    }

    const newData = await Model.create(body);

    const desc = describeModelMutation(model, "created", newData);
    await recordAdminActivity({
      actor,
      action: `${desc.entityType}.create`,
      entity_type: desc.entityType,
      entity_id: desc.entityId,
      summary: desc.summary,
      metadata: {
        model,
        label: (newData as any)?.license_key || (newData as any)?.name || null,
      },
    });

    return NextResponse.json(newData);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ model: string }> }) {
  let actor;
  try {
    actor = await requireAdminRequest(req);
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 401;
    return NextResponse.json({ error: err?.message || "Unauthorized" }, { status });
  }

  const { model } = await params;
  const Model = modelsMap[model];
  if (!Model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  await connectToDatabase();
  
  try {
    const body = await req.json();
    const id = req.nextUrl.searchParams.get("id");
    
    if (!id) return NextResponse.json({ error: "ID required for PATCH" }, { status: 400 });

    // Strip identity-critical fields using module-level PATCH_PROTECTED_FIELDS map.
    if (PATCH_PROTECTED_FIELDS[model]) {
      for (const field of PATCH_PROTECTED_FIELDS[model]) {
        delete body[field];
      }
    }

    // Validate seat capacity updates so seats never drop below already-registered terminals
    if (model === "licenses" && "seats" in body) {
      const parsedSeats = Math.floor(Number(body.seats));
      if (!Number.isFinite(parsedSeats) || parsedSeats < 1 || parsedSeats > 100) {
        return NextResponse.json({ error: "Seats must be a whole number between 1 and 100." }, { status: 400 });
      }
      const activeSeats = await LicenseSeat.countDocuments({ license_id: id });
      if (parsedSeats < activeSeats) {
        return NextResponse.json(
          { error: `Cannot reduce seats to ${parsedSeats} while ${activeSeats} terminal(s) are registered.` },
          { status: 400 }
        );
      }
      body.seats = parsedSeats;
    }

    // Prevent generic PATCH from silently altering an existing license's country/workspace
    // (must go through audited Super Admin Country Change Request approval).
    if (model === "licenses") {
      delete body.country_code;
      delete body.country_profile_version;
      delete body.workspace_id;
      delete body.country_switch;
    }

    // When a license's expiry, status, grace_until, seats, or features change via generic PATCH,
    // automatically bump `license_version` so POS accepts the new signed server state immediately.
    let updateDoc: any = body;
    if (
      model === "licenses" &&
      body.license_version === undefined &&
      ("expires_at" in body || "status" in body || "grace_until" in body || "features" in body || "seats" in body)
    ) {
      updateDoc = { $set: body, $inc: { license_version: 1 } };
    }

    const updatedData = await Model.findOneAndUpdate({ id }, updateDoc, { new: true }).lean();

    if (model !== "audit_logs") {
      const desc = describeModelMutation(model, "updated", updatedData, id);
      const changedKeys = Object.keys(body || {}).slice(0, 12);
      await recordAdminActivity({
        actor,
        action: `${desc.entityType}.update`,
        entity_type: desc.entityType,
        entity_id: desc.entityId,
        summary: desc.summary,
        metadata: { model, changed_fields: changedKeys },
      });
    }

    return NextResponse.json(updatedData);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ model: string }> }) {
  let actor;
  try {
    actor = await requireAdminRequest(req);
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 401;
    return NextResponse.json({ error: err?.message || "Unauthorized" }, { status });
  }

  const { model } = await params;
  const Model = modelsMap[model];
  if (!Model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  await connectToDatabase();
  
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID required for DELETE" }, { status: 400 });
    
    const deletedDoc = await Model.findOneAndDelete({ id }).lean();

    if (model !== "audit_logs") {
      const desc = describeModelMutation(model, "deleted", deletedDoc, id);
      await recordAdminActivity({
        actor,
        action: `${desc.entityType}.delete`,
        entity_type: desc.entityType,
        entity_id: desc.entityId,
        summary: desc.summary,
        metadata: { model },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
