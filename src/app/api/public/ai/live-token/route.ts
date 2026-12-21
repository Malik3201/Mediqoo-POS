import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AiCredential from "@/models/AiCredential";
import { decryptApiKey, scrubSecretsFromText } from "@/lib/ai/crypto";
import { clientIp, rateLimit } from "@/lib/ai/rate-limit";
import { verifyVoiceAccess } from "@/lib/ai/voice";

export const maxDuration = 20;
export const dynamic = "force-dynamic";

const DEFAULT_GEMINI_LIVE_MODEL = (
  process.env.GEMINI_LIVE_MODEL || "models/gemini-2.5-flash-native-audio-preview-12-2025"
).trim();

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

async function resolveGeminiConfig(): Promise<{ apiKey: string; model: string } | null> {
  // 1. Prioritize Admin-managed DB key (`provider_label: "gemini_live"`) so edits/deletes take effect instantly!
  try {
    await connectToDatabase();
    const dedicated: any = await AiCredential.findOne({ provider_label: "gemini_live" })
      .select("+encrypted_key")
      .sort({ updated_at: -1 })
      .lean();
    if (dedicated) {
      if (!dedicated.enabled) {
        // Explicitly disabled by Super Admin — do NOT bypass via env fallback
        return null;
      }
      const key = decryptApiKey(dedicated.encrypted_key);
      if (key) {
        return {
          apiKey: key,
          model: String(dedicated.default_model || DEFAULT_GEMINI_LIVE_MODEL).trim(),
        };
      }
    }
  } catch {
    // non-fatal DB check
  }

  // 2. Fallback: Vercel env variable
  const envKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
  if (envKey) {
    return { apiKey: envKey, model: DEFAULT_GEMINI_LIVE_MODEL };
  }

  // 3. Secondary fallback: any general enabled Gemini credential in AiCredential pool
  try {
    await connectToDatabase();
    const creds: any[] = await AiCredential.find({
      enabled: true,
      status: { $in: ["Healthy", "Rate Limited", "Temporarily Unavailable"] },
      $or: [
        { base_url: /generativelanguage\.googleapis\.com/i },
        { provider_label: /gemini|google/i },
        { name: /gemini/i },
      ],
    })
      .select("+encrypted_key")
      .sort({ weight: -1, last_success_at: -1 })
      .lean();

    for (const c of creds) {
      try {
        const key = decryptApiKey(c.encrypted_key);
        if (key && key.length > 24) {
          return { apiKey: key, model: String(c.default_model || DEFAULT_GEMINI_LIVE_MODEL).trim() };
        }
      } catch {
        // skip undecryptable credential
      }
    }
  } catch {
    // non-fatal DB check
  }

  return null;
}

/**
 * Issues a short-lived ephemeral session token for Google Gemini Live API (native Urdu speech-to-speech).
 * - Never exposes the master GEMINI_API_KEY to any POS desktop terminal.
 * - When no Gemini key is configured yet, cleanly returns `{ ok: true, configured: false, mode: "gateway_fallback" }`
 *   so Aiva seamlessly uses the built-in Mediqoo Neural Voice Call mode without errors.
 */
export async function POST(req: NextRequest) {
  const rl = rateLimit(`ai-live-token:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "too_many_requests", message: "Please pause a moment before starting another call." },
      { status: 429, headers: { ...CORS, "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_request", message: "Invalid JSON body." },
      { status: 400, headers: CORS }
    );
  }

  const auth = await verifyVoiceAccess(body?.license_key, body?.machine_id);
  if (!auth.ok) {
    return NextResponse.json(
      { ok: false, error: auth.error, message: auth.message },
      { status: auth.status, headers: CORS }
    );
  }

  const cfg = await resolveGeminiConfig();
  if (!cfg) {
    return NextResponse.json(
      {
        ok: true,
        configured: false,
        mode: "gateway_fallback",
        message: "Gemini Live API key is not configured or disabled — running built-in Neural Voice Call mode.",
      },
      { status: 200, headers: CORS }
    );
  }

  const apiKey = cfg.apiKey;
  const requestedModel =
    typeof body?.model === "string" && body.model.startsWith("models/gemini-")
      ? body.model.trim()
      : cfg.model;

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const newSessionExpireAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  // Try official Gemini ephemeral token endpoint (v1beta, then v1alpha fallback for preview keys)
  for (const version of ["v1beta", "v1alpha"] as const) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/${version}/auth_tokens?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uses: 1,
            expireTime: expiresAt,
            newSessionExpireTime: newSessionExpireAt,
            bidiGenerateContentSetup: {
              model: requestedModel,
            },
          }),
          signal: AbortSignal.timeout(10_000),
        }
      );

      if (!res.ok) {
        const rawErr = await res.text().catch(() => "");
        if (version === "v1beta" && res.status === 404) continue;
        return NextResponse.json(
          {
            ok: true,
            configured: false,
            mode: "gateway_fallback",
            message: scrubSecretsFromText(rawErr.slice(0, 180)) || "Gemini Live token endpoint returned an error.",
          },
          { status: 200, headers: CORS }
        );
      }

      const data: any = await res.json().catch(() => null);
      const token = String(data?.name || data?.token || "").trim();
      if (!token) continue;

      return NextResponse.json(
        {
          ok: true,
          configured: true,
          mode: "gemini_live",
          token,
          api_version: version,
          model: requestedModel,
          ws_url: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.${version}.GenerativeService.BidiGenerateContentConstrained`,
          expires_at: expiresAt,
        },
        { status: 200, headers: CORS }
      );
    } catch {
      if (version === "v1alpha") {
        break;
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      configured: false,
      mode: "gateway_fallback",
      message: "Could not obtain Gemini Live session token; falling back to Neural Voice Call mode.",
    },
    { status: 200, headers: CORS }
  );
}
