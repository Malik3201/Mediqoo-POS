import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AiCredential from "@/models/AiCredential";
import { decryptApiKey, encryptApiKey, fingerprintApiKey, maskApiKey, scrubSecretsFromText } from "@/lib/ai/crypto";
import { jsonError, requireSuperAdmin } from "@/lib/ai/admin-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const GEMINI_LABEL = "gemini_live";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";
const DEFAULT_MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025";

async function findGeminiDoc() {
  await connectToDatabase();
  return AiCredential.findOne({ provider_label: GEMINI_LABEL })
    .select("+encrypted_key")
    .sort({ updated_at: -1 });
}

function getEnvKeyInfo(): { present: boolean; masked: string | null } {
  const k = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
  return k ? { present: true, masked: maskApiKey(k) } : { present: false, masked: null };
}

async function testGeminiLiveKey(apiKey: string, model: string): Promise<{ ok: boolean; latencyMs: number; version?: string; error?: string }> {
  const started = Date.now();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const newSessionExpireAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  let lastErr = "Google rejected this Gemini API key.";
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
            bidiGenerateContentSetup: { model },
          }),
          signal: AbortSignal.timeout(10_000),
        }
      );
      const latencyMs = Date.now() - started;
      if (res.ok) {
        const data: any = await res.json().catch(() => null);
        if (data?.name || data?.token) {
          return { ok: true, latencyMs, version };
        }
      }
      const txt = await res.text().catch(() => "");
      if (res.status === 404 && version === "v1beta") continue;
      lastErr = scrubSecretsFromText(txt.slice(0, 220)) || `HTTP ${res.status}`;
      return { ok: false, latencyMs, error: lastErr };
    } catch (e: any) {
      lastErr = e?.name === "TimeoutError" ? "Timed out contacting Google Gemini API." : "Network error reaching Google Gemini API.";
    }
  }
  return { ok: false, latencyMs: Date.now() - started, error: lastErr };
}

function serializeStatus(doc: any | null) {
  const env = getEnvKeyInfo();
  if (doc) {
    return {
      configured: Boolean(doc.enabled),
      source: "database" as const,
      id: String(doc.id),
      masked_key: String(doc.masked_key || "••••••••"),
      model: String(doc.default_model || process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL),
      enabled: Boolean(doc.enabled),
      status: String(doc.status || "Healthy"),
      last_success_at: doc.last_success_at || null,
      last_failure_at: doc.last_failure_at || null,
      last_failure_reason: doc.last_failure_reason || null,
      updated_at: doc.updated_at || null,
      updated_by: doc.updated_by || null,
      env_fallback_present: env.present,
      env_masked_key: env.masked,
    };
  }
  return {
    configured: env.present,
    source: env.present ? ("env" as const) : ("none" as const),
    id: null,
    masked_key: env.masked,
    model: (process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL).trim(),
    enabled: env.present,
    status: env.present ? "Healthy" : "Not Configured",
    last_success_at: null,
    last_failure_at: null,
    last_failure_reason: null,
    updated_at: null,
    updated_by: null,
    env_fallback_present: env.present,
    env_masked_key: env.masked,
  };
}

export async function GET(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    const doc = await findGeminiDoc();
    return NextResponse.json({ ok: true, data: serializeStatus(doc) });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to load Gemini Live configuration.", 500);
  }
}

export async function POST(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const rawKey = typeof body?.api_key === "string" ? body.api_key.trim() : "";
  const requestedModel =
    typeof body?.model === "string" && body.model.trim().startsWith("models/gemini-")
      ? body.model.trim()
      : DEFAULT_MODEL;
  const enabled = typeof body?.enabled === "boolean" ? body.enabled : true;

  try {
    const existing = await findGeminiDoc();
    if (!rawKey && !existing) {
      return jsonError("Please enter a valid Gemini API key.", 400);
    }

    let doc: any = existing;
    if (!doc) {
      doc = new AiCredential({
        name: "Gemini Live Voice (Dr. Sara)",
        provider: "custom",
        provider_label: GEMINI_LABEL,
        base_url: GEMINI_BASE_URL,
        organization_id: "google-gemini-live",
        organization_name: "Google AI Studio / Gemini Live",
        default_model: requestedModel,
        allowed_models: [requestedModel],
        masked_key: maskApiKey(rawKey),
        key_fingerprint: fingerprintApiKey(rawKey),
        encrypted_key: encryptApiKey(rawKey),
        enabled,
        weight: 100,
        status: "Healthy",
        created_by: gate.actor.email,
        updated_by: gate.actor.email,
      });
    } else {
      if (rawKey) {
        doc.encrypted_key = encryptApiKey(rawKey);
        doc.masked_key = maskApiKey(rawKey);
        doc.key_fingerprint = fingerprintApiKey(rawKey);
        doc.rotated_at = new Date();
      }
      doc.default_model = requestedModel;
      doc.allowed_models = [requestedModel];
      doc.enabled = enabled;
      doc.updated_by = gate.actor.email;
    }

    await doc.save();

    // Optionally run immediate live health test when a new/replaced key is supplied
    let testResult: { ok: boolean; latencyMs: number; version?: string; error?: string } | null = null;
    if (body?.verify_now !== false) {
      const keyToTest = rawKey || decryptApiKey(doc.encrypted_key);
      testResult = await testGeminiLiveKey(keyToTest, requestedModel);
      if (testResult.ok) {
        doc.status = "Healthy";
        doc.last_success_at = new Date();
        doc.last_failure_reason = null;
        doc.consecutive_failures = 0;
      } else {
        doc.status = "Invalid Credentials";
        doc.last_failure_at = new Date();
        doc.last_failure_reason = testResult.error || "Key test failed";
        doc.consecutive_failures = (doc.consecutive_failures || 0) + 1;
      }
      await doc.save();
    }

    return NextResponse.json({ ok: true, data: serializeStatus(doc), test: testResult });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to save Gemini Live configuration.", 500);
  }
}

export async function PATCH(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  try {
    const doc = await findGeminiDoc();
    if (body?.action === "test") {
      const key = doc
        ? decryptApiKey(doc.encrypted_key)
        : (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
      if (!key) return jsonError("No Gemini API key is configured yet.", 400);
      const model = doc?.default_model || process.env.GEMINI_LIVE_MODEL || DEFAULT_MODEL;
      const test = await testGeminiLiveKey(key, model);
      if (doc) {
        if (test.ok) {
          doc.status = "Healthy";
          doc.last_success_at = new Date();
          doc.last_failure_reason = null;
          doc.consecutive_failures = 0;
        } else {
          doc.status = "Invalid Credentials";
          doc.last_failure_at = new Date();
          doc.last_failure_reason = test.error || "Key test failed";
        }
        await doc.save();
      }
      return NextResponse.json({ ok: true, data: serializeStatus(doc), test });
    }

    if (!doc) {
      return jsonError("No DB-stored Gemini Live key found to update.", 404);
    }
    if (typeof body?.enabled === "boolean") doc.enabled = body.enabled;
    if (typeof body?.model === "string" && body.model.trim().startsWith("models/gemini-")) {
      doc.default_model = body.model.trim();
      doc.allowed_models = [doc.default_model];
    }
    doc.updated_by = gate.actor.email;
    await doc.save();
    return NextResponse.json({ ok: true, data: serializeStatus(doc) });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to update Gemini Live configuration.", 500);
  }
}

export async function DELETE(req: NextRequest) {
  const gate = await requireSuperAdmin(req);
  if ("error" in gate) return gate.error;
  try {
    await connectToDatabase();
    await AiCredential.deleteMany({ provider_label: GEMINI_LABEL });
    return NextResponse.json({ ok: true, data: serializeStatus(null) });
  } catch (err: any) {
    return jsonError(err?.message || "Failed to delete Gemini Live key.", 500);
  }
}
