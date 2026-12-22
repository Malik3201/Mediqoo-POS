import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AiCredential from "@/models/AiCredential";
import { decryptApiKey, scrubSecretsFromText } from "@/lib/ai/crypto";
import { getDrSaraQuotaStatus, recordDrSaraUsage } from "@/lib/ai/dr-sara-quota";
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

const ALLOWED_VOICES = new Set([
  "Aoede",
  "Kore",
  "Leda",
  "Zephyr",
  "Puck",
  "Charon",
  "Fenrir",
  "Orus",
]);

function sanitizeTools(raw: unknown): Array<{ name: string; description: string; parameters: Record<string, unknown> }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ name: string; description: string; parameters: Record<string, unknown> }> = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const name = typeof t.name === "string" ? t.name.trim() : "";
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(name)) continue;
    const description = typeof t.description === "string" ? t.description.slice(0, 800) : "";
    const params = t.parameters && typeof t.parameters === "object"
      ? (t.parameters as Record<string, unknown>)
      : { type: "OBJECT", properties: {} };
    out.push({ name, description, parameters: params });
  }
  return out;
}

/**
 * Issues a short-lived ephemeral session token for Google Gemini Live API (native Urdu speech-to-speech).
 * - Never exposes the master GEMINI_API_KEY to any POS desktop terminal.
 * - Embeds the terminal's live POS systemInstruction, tools, speechConfig & outputAudioTranscription directly
 *   into `bidiGenerateContentSetup` on Google's token because `BidiGenerateContentConstrained` ignores client
 *   setup fields whenever `bidiGenerateContentSetup` is set without a fieldMask!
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

  // Dr. Sara Access & Daily Quota Gate (NEVER opens paid Gemini session when blocked/exhausted!)
  const quota = await getDrSaraQuotaStatus(auth.licenseId, auth.clientId, "voice");
  if (!quota.enabled) {
    return NextResponse.json(
      {
        ok: true,
        configured: false,
        blocked: true,
        mode: "access_disabled",
        message: quota.exhaustedMessage,
      },
      { status: 200, headers: CORS }
    );
  }
  if (quota.quotaExhausted) {
    return NextResponse.json(
      {
        ok: true,
        configured: false,
        blocked: true,
        quota_exhausted: true,
        mode: "quota_exhausted",
        exhausted_message: quota.exhaustedMessage,
        is_free_trial: quota.isFreeTrial,
        remaining_voice_seconds: 0,
        message: quota.exhaustedMessage,
      },
      { status: 200, headers: CORS }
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

  const clientSystemInstruction =
    typeof body?.system_instruction === "string" ? body.system_instruction.trim().slice(0, 18_000) : "";
  const clientTools = sanitizeTools(body?.tools);
  const voiceName =
    typeof body?.voice_name === "string" && ALLOWED_VOICES.has(body.voice_name)
      ? body.voice_name
      : "Aoede";

  const hasClientSetup = clientSystemInstruction.length > 0 || clientTools.length > 0;
  const baseSetup: Record<string, unknown> = {
    model: requestedModel,
  };
  if (clientSystemInstruction) {
    baseSetup.systemInstruction = { parts: [{ text: clientSystemInstruction }] };
  }
  if (clientTools.length > 0) {
    baseSetup.tools = [{ functionDeclarations: clientTools }];
  }

  const speechConfig = {
    voiceConfig: { prebuiltVoiceConfig: { voiceName } },
  };

  // Snappier turn-taking VAD so Dr. Sara starts replying in ~420ms instead of 2–3s!
  const fastVadConfig = {
    automaticActivityDetection: {
      disabled: false,
      startOfSpeechSensitivity: "START_SENSITIVITY_HIGH",
      endOfSpeechSensitivity: "END_SENSITIVITY_HIGH",
      prefixPaddingMs: 120,
      silenceDurationMs: 420,
    },
  };

  // Build resilient payload candidates so Google accepts the fullest supported setup cleanly.
  const tokenPayloads: Array<{ label: string; extra: Record<string, unknown> }> = hasClientSetup
    ? [
        {
          label: "full_fast_vad_no_thinking_with_transcripts",
          extra: {
            bidiGenerateContentSetup: {
              ...baseSetup,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig,
                thinkingConfig: { thinkingBudget: 0 },
              },
              realtimeInputConfig: fastVadConfig,
              outputAudioTranscription: {},
              inputAudioTranscription: {},
            },
          },
        },
        {
          label: "full_no_thinking_with_transcripts",
          extra: {
            bidiGenerateContentSetup: {
              ...baseSetup,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig,
                thinkingConfig: { thinkingBudget: 0 },
              },
              outputAudioTranscription: {},
              inputAudioTranscription: {},
            },
          },
        },
        {
          label: "full_with_transcripts",
          extra: {
            bidiGenerateContentSetup: {
              ...baseSetup,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig,
              },
              outputAudioTranscription: {},
              inputAudioTranscription: {},
            },
          },
        },
        {
          label: "full_core",
          extra: {
            bidiGenerateContentSetup: {
              ...baseSetup,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig,
              },
            },
          },
        },
        {
          label: "unconstrained_client_setup",
          extra: {},
        },
      ]
    : [
        // Legacy POS clients that don't pass setup in the token request: DO NOT lock empty setup!
        {
          label: "legacy_unconstrained",
          extra: {},
        },
        {
          label: "legacy_model_only",
          extra: {
            bidiGenerateContentSetup: { model: requestedModel },
            fieldMask: "model",
          },
        },
        {
          label: "legacy_minimal",
          extra: {
            bidiGenerateContentSetup: { model: requestedModel },
          },
        },
      ];

  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const newSessionExpireAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  let lastErrText = "";

  // Try official Gemini ephemeral token endpoint (v1beta, then v1alpha fallback for preview keys)
  for (const version of ["v1beta", "v1alpha"] as const) {
    let skipVersion = false;
    for (const candidate of tokenPayloads) {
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
              ...candidate.extra,
            }),
            signal: AbortSignal.timeout(10_000),
          }
        );

        if (!res.ok) {
          const rawErr = await res.text().catch(() => "");
          lastErrText = scrubSecretsFromText(rawErr.slice(0, 220));
          if (res.status === 404 && version === "v1beta") {
            skipVersion = true;
            break;
          }
          // Retry next lighter candidate only on 400 (schema/field unsupported on this API version/model)
          if (res.status === 400) {
            continue;
          }
          return NextResponse.json(
            {
              ok: true,
              configured: false,
              mode: "gateway_fallback",
              message: lastErrText || "Gemini Live token endpoint returned an error.",
            },
            { status: 200, headers: CORS }
          );
        }

        const data: any = await res.json().catch(() => null);
        const token = String(data?.name || data?.token || "").trim();
        if (!token) continue;

        // Count session initiation atomically so Admin sees real session counts
        await recordDrSaraUsage({
          licenseId: auth.licenseId,
          clientId: auth.clientId,
          sessionStarted: true,
          requestsDelta: 1,
        }).catch(() => {});

        return NextResponse.json(
          {
            ok: true,
            configured: true,
            mode: "gemini_live",
            token,
            api_version: version,
            model: requestedModel,
            setup_mode: candidate.label,
            setup_locked: Boolean(candidate.extra.bidiGenerateContentSetup),
            ws_url: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.${version}.GenerativeService.BidiGenerateContentConstrained`,
            expires_at: expiresAt,
            remaining_voice_seconds: quota.remaining.voiceSeconds,
            plan_name: quota.planName,
            is_free_trial: quota.isFreeTrial,
            exhausted_message: quota.isFreeTrial
              ? "Dear Owner, mera Free quota khatam ho gaya hai, main mazeed kaam ya aap se baat nahi kar sakti. Mera mazeed quota lene ke liye customer support se contact karein."
              : "Dear Owner, aaj ka aap ka daily Dr. Sara quota khatam ho gaya hai. Kal phir refresh ho jayega, ya plan upgrade ke liye customer support se contact karein.",
          },
          { status: 200, headers: CORS }
        );
      } catch {
        break;
      }
    }
    if (skipVersion) continue;
  }

  return NextResponse.json(
    {
      ok: true,
      configured: false,
      mode: "gateway_fallback",
      message: lastErrText || "Could not obtain Gemini Live session token; falling back to Neural Voice Call mode.",
    },
    { status: 200, headers: CORS }
  );
}
