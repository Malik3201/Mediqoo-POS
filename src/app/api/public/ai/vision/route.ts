import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import AiCredential from "@/models/AiCredential";
import { decryptApiKey, scrubSecretsFromText } from "@/lib/ai/crypto";
import { getDrSaraQuotaStatus, recordDrSaraUsage } from "@/lib/ai/dr-sara-quota";
import { clientIp, rateLimit } from "@/lib/ai/rate-limit";
import { verifyVoiceAccess } from "@/lib/ai/voice";

export const maxDuration = 45;
export const dynamic = "force-dynamic";

// Preferred Gemini Vision Flash models (ordered newest/recommended first; legacy `gemini-2.5-flash-lite` removed!)
const PREFERRED_VISION_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash-preview",
  "gemini-2.0-flash",
] as const;

let cachedDiscoveredModels: { models: string[]; fetchedAt: number } | null = null;
const MODEL_CACHE_TTL_MS = 30 * 60 * 1000;

async function discoverVisionModels(apiKey: string): Promise<string[]> {
  if (cachedDiscoveredModels && Date.now() - cachedDiscoveredModels.fetchedAt < MODEL_CACHE_TTL_MS) {
    return cachedDiscoveredModels.models;
  }

  const discovered: string[] = [];
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(6_000) }
    );
    if (res.ok) {
      const data: any = await res.json().catch(() => null);
      const rows: any[] = Array.isArray(data?.models) ? data.models : [];
      const usable = rows
        .filter((m) => {
          const methods: string[] = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (!methods.includes("generateContent")) return false;
          const id = String(m?.name || "").replace(/^models\//, "");
          if (!/flash/i.test(id)) return false;
          // Exclude non-vision/deprecated/audio-only/image-gen models
          if (/(tts|audio|live|embedding|image-generation|image-preview|computer-use|robotics|deep-research|veo|imagen|gemini-2\.5-flash-lite)/i.test(id)) {
            return false;
          }
          return true;
        })
        .map((m) => String(m.name).replace(/^models\//, ""));

      // Keep preferred models first if advertised as available, then append remaining newer flash variants
      for (const pref of PREFERRED_VISION_MODELS) {
        if (usable.includes(pref) && !discovered.includes(pref)) {
          discovered.push(pref);
        }
      }
      // Sort remaining candidates descending (e.g., gemini-3.6-flash > gemini-3.5-flash > gemini-2.5-flash)
      const rest = usable
        .filter((id) => !discovered.includes(id))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      discovered.push(...rest);
    }
  } catch {
    // non-fatal — fall back to preferred static list
  }

  // Always guarantee preferred fallbacks are included even if list call failed/blocked
  const merged = [...discovered];
  for (const pref of PREFERRED_VISION_MODELS) {
    if (!merged.includes(pref)) merged.push(pref);
  }
  const finalList = merged.slice(0, 6);
  if (discovered.length > 0) {
    cachedDiscoveredModels = { models: finalList, fetchedAt: Date.now() };
  }
  return finalList;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const MAX_BASE64_CHARS = 8_500_000; // ~6 MB decoded

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

async function resolveGeminiApiKey(): Promise<string | null> {
  // 1. Reuse the exact same Admin-managed DB key (`gemini_live`)
  try {
    await connectToDatabase();
    const dedicated: any = await AiCredential.findOne({ provider_label: "gemini_live" })
      .select("+encrypted_key")
      .sort({ updated_at: -1 })
      .lean();
    if (dedicated) {
      if (!dedicated.enabled) return null;
      const key = decryptApiKey(dedicated.encrypted_key);
      if (key) return key;
    }
  } catch {
    // non-fatal
  }

  // 2. Fallback: Vercel env var
  const envKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
  if (envKey) return envKey;

  // 3. Fallback: general enabled Gemini credential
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
        if (key && key.length > 24) return key;
      } catch {
        // skip
      }
    }
  } catch {
    // non-fatal
  }

  return null;
}

function buildVisionPrompt(mode: "invoice" | "screenshot" | "auto", userPrompt: string, language: string): string {
  const langRule =
    language === "en"
      ? "Write summary/explanation/steps in clear, calm English."
      : language === "ur"
      ? "Write summary/explanation/steps in polite, simple Pakistani Urdu (Urdu script; mix common English pharmacy words like bill, stock, TP, MRP, button). Never use Hindi words."
      : "Write summary/explanation/steps in simple, calm Pakistani Roman Urdu (never Hindi words like kripya/dhanyawad/grahak).";

  const extra = userPrompt ? `\nUser note/question: "${userPrompt.slice(0, 400)}"` : "";

  return (
    `You are Dr. Sara, the expert pharmacy POS & invoice assistant inside AivraSol Pharmacy POS.\n` +
    `${langRule}\n` +
    `Requested mode: "${mode}".${extra}\n\n` +
    `FIRST decide what the image is:\n` +
    `- If mode is "invoice" OR the image is a supplier/distributor pharmacy purchase invoice/bill/challan/GRN (any format, printed or handwritten), return STRICT JSON:\n` +
    `{\n` +
    `  "kind": "invoice",\n` +
    `  "supplier_name": "string or null",\n` +
    `  "invoice_number": "string or null",\n` +
    `  "invoice_date": "YYYY-MM-DD or raw string or null",\n` +
    `  "invoice_total": number_or_null,\n` +
    `  "tax_percent": number_or_null,\n` +
    `  "confidence": "high"|"medium"|"low",\n` +
    `  "summary": "short 1-2 line calm summary",\n` +
    `  "notes": "any unclear/blurry digits or missing fields to double-check",\n` +
    `  "items": [\n` +
    `    {\n` +
    `      "name": "exact medicine name with strength/form",\n` +
    `      "qty": number,\n` +
    `      "unit": "box"|"pack"|"strip"|"bottle"|"tube"|"sachet"|"vial"|"amp"|"tab"|"unit",\n` +
    `      "mixed_extra_qty": number_or_null,\n` +
    `      "mixed_extra_unit": "string or null",\n` +
    `      "free_qty": number_default_0,\n` +
    `      "batch_no": "string or null",\n` +
    `      "expiry": "MM/YY or YYYY-MM-DD or null",\n` +
    `      "tp": number_or_null,\n` +
    `      "mrp": number_or_null,\n` +
    `      "retail_discount_pct": number_or_null,\n` +
    `      "extra_discount_pct": number_or_null,\n` +
    `      "line_total": number_or_null\n` +
    `    }\n` +
    `  ]\n` +
    `}\n` +
    `INVOICE EXTRACTION RULES:\n` +
    `- Read EVERY medicine row carefully. OMIT null/empty optional fields to keep JSON compact and never truncate!\n` +
    `- Do NOT invent prices/batches that aren't printed.\n` +
    `- Keep TP (Trade Price / Rate / Gross Price) separate from extra discount % and FOC bonus (free_qty).\n` +
    `- If bonus is shown as "10+1" or "B:1", set qty=10, free_qty=1.\n` +
    `- If extra discount (e.g. 2%, 5%, Dis%, Sp.Disc) appears separately from retail TP discount, put it in extra_discount_pct.\n\n` +
    `- Otherwise (if mode is "screenshot" OR the image is a POS screen, error message, receipt, or general photo), return STRICT JSON:\n` +
    `{\n` +
    `  "kind": "screenshot",\n` +
    `  "headline": "calm 1-line diagnosis (NEVER panic or exaggerate!)",\n` +
    `  "explanation": "clear 2-3 sentence explanation of what is visible and why",\n` +
    `  "steps": ["exact actionable step 1", "step 2", "step 3"],\n` +
    `  "suggested_route": "dashboard|billing|products|purchases|returns|customers|suppliers|damage|cashbook|daily-closing|reports|printing|settings|null"\n` +
    `}\n` +
    `Return ONLY valid JSON.`
  );
}

function repairTruncatedInvoiceJson(raw: string): any | null {
  const start = raw.indexOf("{");
  if (start < 0) return null;
  let txt = raw.slice(start).trim();
  // Try clean parse first
  try { return JSON.parse(txt); } catch { /* continue */ }
  const end = txt.lastIndexOf("}");
  if (end > 0) {
    try { return JSON.parse(txt.slice(0, end + 1)); } catch { /* continue */ }
  }
  // If truncated inside "items": [ { ... }, { ...
  const itemsIdx = txt.indexOf('"items"');
  if (itemsIdx > 0) {
    const arrStart = txt.indexOf("[", itemsIdx);
    if (arrStart > 0) {
      const lastObjEnd = txt.lastIndexOf("}");
      if (lastObjEnd > arrStart) {
        const repaired = `${txt.slice(0, lastObjEnd + 1)}]}`;
        try { return JSON.parse(repaired); } catch { /* ignore */ }
      }
    }
  }
  return null;
}

/**
 * Reuses the pharmacy's existing free/configured Gemini API key for universal invoice OCR
 * & screenshot troubleshooting — zero new paid APIs required, master key stays strictly server-side!
 */
export async function POST(req: NextRequest) {
  const rl = rateLimit(`ai-vision:${clientIp(req)}`, 15, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "too_many_requests", message: "Please wait a moment before sending another image." },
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

  // Dr. Sara Access & Daily Quota Gate
  const quota = await getDrSaraQuotaStatus(auth.licenseId, auth.clientId, "vision");
  if (!quota.enabled) {
    return NextResponse.json(
      { ok: false, blocked: true, error: "access_disabled", message: quota.exhaustedMessage },
      { status: 403, headers: CORS }
    );
  }
  if (quota.quotaExhausted) {
    return NextResponse.json(
      {
        ok: false,
        blocked: true,
        quota_exhausted: true,
        error: "quota_exhausted",
        message: quota.exhaustedMessage,
      },
      { status: 200, headers: CORS }
    );
  }

  const rawB64 = typeof body?.image_base64 === "string" ? body.image_base64.trim() : "";
  if (!rawB64 || rawB64.length < 100) {
    return NextResponse.json(
      { ok: false, error: "missing_image", message: "No image data provided." },
      { status: 400, headers: CORS }
    );
  }
  if (rawB64.length > MAX_BASE64_CHARS) {
    return NextResponse.json(
      { ok: false, error: "image_too_large", message: "Image is too large (max 6 MB)." },
      { status: 413, headers: CORS }
    );
  }

  const mimeRaw = typeof body?.mime_type === "string" ? body.mime_type.toLowerCase() : "image/jpeg";
  const mimeType = /^image\/(jpeg|jpg|png|webp|gif)$/.test(mimeRaw)
    ? mimeRaw === "image/jpg" ? "image/jpeg" : mimeRaw
    : "image/jpeg";

  const mode = body?.mode === "invoice" || body?.mode === "screenshot" ? body.mode : "auto";
  const userPrompt = typeof body?.prompt === "string" ? body.prompt : "";
  const language = body?.language === "en" || body?.language === "ur" ? body.language : "roman_ur";

  const apiKey = await resolveGeminiApiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "not_configured",
        message: "Gemini API key is not configured. Save it once in Admin -> AI Management -> Gemini Live Voice.",
      },
      { status: 200, headers: CORS }
    );
  }

  const promptText = buildVisionPrompt(mode, userPrompt, language);
  const candidateModels = await discoverVisionModels(apiKey);
  let lastErr = "Vision model unavailable.";

  for (const model of candidateModels) {
    let omitJsonMime = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const generationConfig: Record<string, unknown> = {
          temperature: 0.1,
          maxOutputTokens: 8192,
        };
        if (!omitJsonMime) {
          generationConfig.responseMimeType = "application/json";
        }
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: promptText },
                    { inlineData: { mimeType, data: rawB64 } },
                  ],
                },
              ],
              generationConfig,
            }),
            signal: AbortSignal.timeout(30_000),
          }
        );

        if (!res.ok) {
          const errTxt = await res.text().catch(() => "");
          lastErr = scrubSecretsFromText(errTxt.slice(0, 260)) || `HTTP ${res.status}`;
          if (res.status === 400 && !omitJsonMime && /response_?mime|json/i.test(errTxt)) {
            omitJsonMime = true;
            continue;
          }
          if (res.status === 404 || res.status === 429 || res.status === 503 || res.status === 400) {
            // Invalidate cache if a cached model disappeared
            if (res.status === 404) cachedDiscoveredModels = null;
            break; // try next available Gemini Flash vision model
          }
          return NextResponse.json({ ok: false, error: "provider_error", message: lastErr }, { status: 200, headers: CORS });
        }

        const data: any = await res.json().catch(() => null);
        const textOut = data?.candidates?.[0]?.content?.parts
          ?.filter((p: any) => !p?.thought && typeof p?.text === "string")
          ?.map((p: any) => p.text)
          ?.join("")
          ?.trim();

        if (!textOut) {
          lastErr = "Empty response from vision model.";
          break;
        }

        let parsed: any = repairTruncatedInvoiceJson(textOut);

        if (!parsed || typeof parsed !== "object") {
          return NextResponse.json(
            {
              ok: true,
              model,
              result: {
                kind: "screenshot",
                headline: "Could not parse invoice cleanly — please take a closer/clearer photo.",
                explanation: "The photo was slightly blurry or had too many tiny rows. Try capturing one half at a time.",
                steps: ["Capture closer photo with good lighting", "Send again to build Purchase Draft automatically"],
                suggested_route: "purchases",
              },
            },
            { status: 200, headers: CORS }
          );
        }

        // Record successful Vision scan usage atomically (keeps cost tracking exact!)
        await recordDrSaraUsage({
          licenseId: auth.licenseId,
          clientId: auth.clientId,
          visionScansDelta: 1,
          requestsDelta: 1,
        }).catch(() => {});

        return NextResponse.json({ ok: true, model, result: parsed }, { status: 200, headers: CORS });
      } catch (e: any) {
        lastErr = e?.message || "Network timeout calling Gemini Vision.";
        break;
      }
    }
  }

  return NextResponse.json({ ok: false, error: "vision_failed", message: lastErr }, { status: 200, headers: CORS });
}
