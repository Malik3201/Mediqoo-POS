import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import License from "@/models/License";
import Client from "@/models/Client";
import RenewalNotification from "@/models/RenewalNotification";
import LicenseBillingPeriod from "@/models/LicenseBillingPeriod";
import { sendAdminExpiry2DayAlert, sendClientRenewalReminder } from "@/lib/email";
import { subMonths, subYears } from "date-fns";
import { isRecurringBillingEnabled, resolveBillingModel } from "@/lib/billing";
import { ensureActivePerInvoicePeriod, reconcilePerInvoiceUsageFromAnalytics } from "@/lib/per-invoice-reconcile";
import { buildRenewalAlertSnapshot } from "@/lib/renewal-alert-data";
import {
  getPktDayKey,
  getPktDaysDifference,
  pktDayKeyToUtcMidnight,
} from "@/lib/renewal-copy-token";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ADMIN_EXPIRY_ALERT_DAYS_BEFORE = 2;

export async function GET(req: Request) {
  // Protect with cron secret if configured (Vercel Cron attaches Authorization: Bearer <CRON_SECRET>)
  const authHeader = req.headers.get("authorization");
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectToDatabase();
  const now = new Date();
  const adminRecipient = String(
    process.env.RENEWAL_ADMIN_EMAIL || process.env.ADMIN_EMAIL || "admin@aivrasol.com"
  ).trim();

  // Check all active billing-enabled licenses with an expiry date
  const licenses = await License.find({
    status: "active",
    "billing.enabled": true,
  }).lean<any[]>();

  let adminSentCount = 0;
  let clientSentCount = 0;
  let errors: Array<{ license_id: string; error: string }> = [];

  for (const license of licenses) {
    try {
      const isRecurring = isRecurringBillingEnabled(license.billing);

      if (license.expires_at) {
        const expiryDayKey = getPktDayKey(license.expires_at);
        const expiryKeyDate = pktDayKeyToUtcMidnight(expiryDayKey);
        const daysUntilExpiry = getPktDaysDifference(license.expires_at, now);

        // 1A. Admin Expiry Alert Email — STRICTLY 2 DAYS BEFORE EXPIRY (PKT calendar day)
        if (daysUntilExpiry === ADMIN_EXPIRY_ALERT_DAYS_BEFORE) {
          const adminNotif = await RenewalNotification.findOneAndUpdate(
            {
              license_id: license.id,
              expiry_date: expiryKeyDate,
              reminder_day: ADMIN_EXPIRY_ALERT_DAYS_BEFORE,
              recipient_type: "admin",
              status: { $nin: ["sending", "sent"] },
            },
            {
              $set: {
                status: "sending",
                recipient: adminRecipient,
                last_attempt_at: new Date(),
              },
              $setOnInsert: {
                attempt_count: 0,
              },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );

          if (adminNotif?.status === "sending") {
            try {
              const snapshot = await buildRenewalAlertSnapshot(license.id, now);
              if (!snapshot) {
                throw new Error("Could not build renewal alert snapshot");
              }
              const emailRes = await sendAdminExpiry2DayAlert({
                snapshot,
                to: adminRecipient,
              });
              if (!emailRes.sent) {
                throw new Error(emailRes.error || "SMTP send returned false");
              }
              await RenewalNotification.updateOne(
                { _id: adminNotif._id },
                { $set: { status: "sent", sent_at: new Date(), last_error: undefined } }
              );
              adminSentCount++;
            } catch (e: any) {
              await RenewalNotification.updateOne(
                { _id: adminNotif._id },
                {
                  $set: {
                    status: "failed",
                    last_error: String(e?.message || e || "Failed").slice(0, 240),
                    last_attempt_at: new Date(),
                  },
                  $inc: { attempt_count: 1 },
                }
              );
              errors.push({ license_id: license.id, error: `admin_email: ${e?.message || e}` });
            }
          }
        }

        // 1B. Optional Client Reminder Emails (recurring licenses only, using configured reminder_days)
        const reminderDays: number[] = Array.isArray(license.billing?.reminder_days)
          ? license.billing.reminder_days
          : [1];

        if (isRecurring && daysUntilExpiry !== null && reminderDays.includes(daysUntilExpiry)) {
          const client: any = await Client.findOne({ id: license.client_id }).lean();
          if (client?.contact_email) {
            const clientNotif = await RenewalNotification.findOneAndUpdate(
              {
                license_id: license.id,
                expiry_date: expiryKeyDate,
                reminder_day: daysUntilExpiry,
                recipient_type: "client",
                status: { $nin: ["sending", "sent"] },
              },
              {
                $set: {
                  status: "sending",
                  recipient: client.contact_email,
                  last_attempt_at: new Date(),
                },
                $setOnInsert: {
                  attempt_count: 0,
                },
              },
              { upsert: true, new: true, setDefaultsOnInsert: true }
            );

            if (clientNotif?.status === "sending") {
              try {
                await sendClientRenewalReminder(
                  client.contact_name || "",
                  client.contact_email,
                  client.name,
                  Number(license.billing?.amount || 0),
                  String(license.billing?.currency || "PKR"),
                  new Date(license.expires_at)
                );
                await RenewalNotification.updateOne(
                  { _id: clientNotif._id },
                  { $set: { status: "sent", sent_at: new Date(), last_error: undefined } }
                );
                clientSentCount++;
              } catch (e: any) {
                await RenewalNotification.updateOne(
                  { _id: clientNotif._id },
                  {
                    $set: {
                      status: "failed",
                      last_error: String(e?.message || e || "Failed").slice(0, 240),
                      last_attempt_at: new Date(),
                    },
                    $inc: { attempt_count: 1 },
                  }
                );
              }
            }
          }
        }
      }

      // 2. Proactively ensure valid Billing Period coverage (recurring licenses only!)
      if (!isRecurring || !license.expires_at) continue;

      const licModel = resolveBillingModel(license.billing);
      if (licModel === "per_invoice") {
        await ensureActivePerInvoicePeriod(license);
        await reconcilePerInvoiceUsageFromAnalytics(license).catch(() => {});
      } else {
        const existingPeriod = await LicenseBillingPeriod.findOne({
          license_id: license.id,
          period_end: { $gte: license.expires_at },
        });

        if (!existingPeriod) {
          const expDate = new Date(license.expires_at);
          const pStart =
            license.billing?.cycle === "yearly" ? subYears(expDate, 1) : subMonths(expDate, 1);

          try {
            await LicenseBillingPeriod.create({
              client_id: license.client_id,
              license_id: license.id,
              period_start: pStart,
              period_end: expDate,
              due_at: expDate,
              amount_due: Number(license.billing?.amount || 0),
              currency: String(license.billing?.currency || "PKR"),
              billing_model: "fixed",
              rate_snapshot: Number(license.billing?.amount || 0),
              status: "unpaid",
            });
          } catch (err: any) {
            if (err?.code !== 11000) throw err; // Ignore duplicate generation
          }
        }
      }
    } catch (e: any) {
      if (e?.code !== 11000) {
        errors.push({ license_id: license.id, error: String(e?.message || e) });
      }
    }
  }

  return NextResponse.json({
    success: true,
    timezone: "Asia/Karachi",
    admin_alert_days_before: ADMIN_EXPIRY_ALERT_DAYS_BEFORE,
    admin_alerts_sent: adminSentCount,
    client_reminders_sent: clientSentCount,
    sent_reminders: adminSentCount + clientSentCount,
    errors: errors.length > 0 ? errors : undefined,
  });
}
