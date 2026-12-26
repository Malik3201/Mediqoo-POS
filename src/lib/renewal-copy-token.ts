import crypto from "crypto";

const PKT_TIMEZONE = "Asia/Karachi";
const TOKEN_TTL_SECONDS = 45 * 24 * 60 * 60; // 45 days validity
const PRODUCTION_FALLBACK_URL = "https://mediqoo.vercel.app";

export interface RenewalCopyTokenPayload {
  v: 1;
  lid: string;
  /** PKT expiry date string YYYY-MM-DD at the time the alert email was generated */
  exp: string;
  /** Issued-at Unix seconds */
  iat: number;
}

/**
 * Resolves the public admin panel base URL for links inside automated emails.
 */
export function getAdminBaseUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXTAUTH_URL,
    PRODUCTION_FALLBACK_URL,
  ];
  for (const raw of candidates) {
    const cleaned = String(raw || "").trim().replace(/\/+$/, "");
    if (!cleaned) continue;
    if (
      process.env.NODE_ENV === "production" &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)
    ) {
      continue;
    }
    return cleaned;
  }
  return PRODUCTION_FALLBACK_URL;
}

/**
 * Returns the calendar date string "YYYY-MM-DD" in Asia/Karachi (PKT).
 */
export function getPktDayKey(input: Date | string = new Date()): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PKT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Formats a date as DD/MM/YYYY in Asia/Karachi (PKT).
 */
export function formatPktDate(input: Date | string | null | undefined): string {
  if (!input) return "Lifetime / Never";
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: PKT_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

/**
 * Converts a PKT calendar day key (YYYY-MM-DD) into a deterministic UTC midnight Date
 * suitable for idempotency keys (e.g. RenewalNotification.expiry_date).
 */
export function pktDayKeyToUtcMidnight(dayKey: string): Date {
  return new Date(`${dayKey}T00:00:00.000Z`);
}

/**
 * Computes exact calendar-day difference (target - now) in Asia/Karachi timezone.
 * Example: 2026-12-29 07:00 PKT vs 2026-12-31 23:59 PKT => 2.
 */
export function getPktDaysDifference(
  targetDate: Date | string,
  now: Date = new Date()
): number | null {
  const targetKey = getPktDayKey(targetDate);
  const nowKey = getPktDayKey(now);
  if (!targetKey || !nowKey) return null;
  const targetMs = pktDayKeyToUtcMidnight(targetKey).getTime();
  const nowMs = pktDayKeyToUtcMidnight(nowKey).getTime();
  return Math.round((targetMs - nowMs) / (24 * 60 * 60 * 1000));
}

/**
 * Normalizes Pakistani & international phone numbers for WhatsApp wa.me links.
 * Examples:
 * - "0320-1051856" -> "923201051856"
 * - "+92 320 1051856" -> "923201051856"
 * - "00923201051856" -> "923201051856"
 * - "3201051856" -> "923201051856"
 */
export function normalizePakistanWhatsAppPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = String(phone).replace(/\D+/g, "");
  if (!digits) return null;
  if (digits.startsWith("00") && digits.length >= 12) {
    return digits.slice(2);
  }
  if (digits.startsWith("92") && digits.length === 12) {
    return digits;
  }
  if (digits.startsWith("0") && digits.length === 11 && digits[1] === "3") {
    return `92${digits.slice(1)}`;
  }
  if (digits.startsWith("3") && digits.length === 10) {
    return `92${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

function getSigningSecret(): string {
  const secret =
    process.env.NEXTAUTH_SECRET ||
    process.env.LICENSE_STATUS_SIGNING_SEED ||
    process.env.CRON_SECRET ||
    "";
  if (!secret) {
    throw new Error("Missing server signing secret (NEXTAUTH_SECRET / CRON_SECRET) for renewal copy token.");
  }
  return crypto.createHash("sha256").update(`aivrasol-renewal-copy:${secret}`).digest("hex");
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}

export function signRenewalCopyToken(
  licenseId: string,
  expiresAt: Date | string,
  nowUnixSec: number = Math.floor(Date.now() / 1000)
): string {
  const payload: RenewalCopyTokenPayload = {
    v: 1,
    lid: String(licenseId),
    exp: getPktDayKey(expiresAt) || "none",
    iat: nowUnixSec,
  };
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest();
  return `${payloadB64}.${toBase64Url(sig)}`;
}

export function verifyRenewalCopyToken(
  token: string | null | undefined,
  nowUnixSec: number = Math.floor(Date.now() / 1000)
): RenewalCopyTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payloadB64)
      .digest();
    const providedSig = fromBase64Url(sigB64);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(fromBase64Url(payloadB64).toString("utf8")) as RenewalCopyTokenPayload;
    if (!decoded || decoded.v !== 1 || !decoded.lid || typeof decoded.iat !== "number") {
      return null;
    }
    if (nowUnixSec - decoded.iat > TOKEN_TTL_SECONDS || decoded.iat > nowUnixSec + 300) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function buildRenewalCopyUrl(licenseId: string, expiresAt: Date | string): string {
  const token = signRenewalCopyToken(licenseId, expiresAt);
  return `${getAdminBaseUrl()}/renewal-copy?token=${encodeURIComponent(token)}`;
}
