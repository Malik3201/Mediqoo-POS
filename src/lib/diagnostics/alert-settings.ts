import connectToDatabase from "@/lib/db";
import SystemSetting from "@/models/SystemSetting";

export interface DiagnosticsAlertSettings {
  email_enabled: boolean;
  recipient_email: string;
  cooldown_minutes: number;
  ai_analysis_enabled: boolean;
}

const SETTINGS_KEY = "diagnostics_alert_settings";
let cached: { at: number; value: DiagnosticsAlertSettings } | null = null;
const CACHE_TTL_MS = 15_000;

export function getDefaultAlertRecipient(): string {
  return (
    process.env.DIAGNOSTICS_ALERT_EMAIL ||
    process.env.ADMIN_EMAIL ||
    "admin@aivrasol.com"
  ).trim();
}

export function normalizeDiagnosticsAlertSettings(
  input: Partial<DiagnosticsAlertSettings> | null | undefined
): DiagnosticsAlertSettings {
  const s = input || {};
  const rawEmail = String(s.recipient_email ?? "").trim();
  const validEmail = rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
    ? rawEmail
    : getDefaultAlertRecipient();
  const rawCooldown = Number(s.cooldown_minutes);
  const cooldown = Number.isFinite(rawCooldown)
    ? Math.max(5, Math.min(1440, Math.round(rawCooldown)))
    : 60;

  return {
    email_enabled: typeof s.email_enabled === "boolean" ? s.email_enabled : true,
    recipient_email: validEmail,
    cooldown_minutes: cooldown,
    ai_analysis_enabled:
      typeof s.ai_analysis_enabled === "boolean" ? s.ai_analysis_enabled : true,
  };
}

export async function getDiagnosticsAlertSettings(): Promise<DiagnosticsAlertSettings> {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;
  await connectToDatabase();
  const doc: any = await SystemSetting.findOne({ key: SETTINGS_KEY }).lean();
  let parsed: Partial<DiagnosticsAlertSettings> | null = null;
  if (doc?.value) {
    try {
      parsed = JSON.parse(doc.value);
    } catch {
      parsed = null;
    }
  }
  const value = normalizeDiagnosticsAlertSettings(parsed);
  cached = { at: Date.now(), value };
  return value;
}

export async function saveDiagnosticsAlertSettings(
  patch: Partial<DiagnosticsAlertSettings>
): Promise<DiagnosticsAlertSettings> {
  await connectToDatabase();
  const current = await getDiagnosticsAlertSettings();
  const next = normalizeDiagnosticsAlertSettings({ ...current, ...patch });
  await SystemSetting.findOneAndUpdate(
    { key: SETTINGS_KEY },
    { $set: { value: JSON.stringify(next) } },
    { upsert: true, new: true }
  );
  cached = { at: Date.now(), value: next };
  return next;
}
