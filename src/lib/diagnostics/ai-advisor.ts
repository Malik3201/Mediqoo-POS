import connectToDatabase from "@/lib/db";
import AiModelRegistry from "@/models/AiModelRegistry";
import { executeChat } from "@/lib/ai/router";
import { seedModelsIfEmpty } from "@/lib/ai/models";
import { scrubSecretsFromText } from "@/lib/ai/crypto";
import type { IncidentAiDiagnosis } from "@/models/TelemetryIncident";

export interface DiagnosticAnalysisInput {
  category: string;
  risk_code?: string | null;
  severity: string;
  error_name: string;
  error_message: string;
  route?: string | null;
  app_version?: string | null;
  role?: string | null;
  pharmacy_name?: string | null;
  stack_trace?: string | null;
  component_stack?: string | null;
  breadcrumbs?: Array<{ ts: string; type: string; message: string }>;
  exact_log_tail?: string[];
  metadata?: Record<string, any>;
}

/**
 * Deterministic expert rules fallback — instant, 0ms, always works even if AI keys are exhausted.
 */
export function buildRuleBasedDiagnosis(input: DiagnosticAnalysisInput): IncidentAiDiagnosis {
  const combined = `${input.category} ${input.risk_code || ""} ${input.error_name} ${input.error_message}`.toLowerCase();
  const now = new Date();

  if (combined.includes("data_overwrite_drop") || combined.includes("dropped sharply") || combined.includes("record drop")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Sharp drop in pharmacy records detected (overwrite/restore risk)",
      root_cause:
        "Products ya live invoices ki ginti achanak bohat kam ho gayi hai. Yeh galat restore, adhoori sync snapshot, ya storage file overwrite ki nishani ho sakti hai.",
      fix_mode: "system_action",
      fix_label: "Pull Logs & Verify Last Clean Backup",
      steps: [
        "Foran Full Logs pull karein aur pharmacy se poochhein ke kisi ne restore/import/fresh-start to nahi chalaya.",
        "Admin Console → Cloud Backups mein aakhri healthy verified snapshot check karein (usay delete na hone dein).",
        "Agar data bina waja kam hua hai to POS par naya bill save rok kar clean backup restore verify karein.",
      ],
      suspected_area: "storage-engine / backup-restore / sync-snapshot",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("duplicate_invoice_collision") || combined.includes("duplicate live invoice")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Duplicate live invoice number collision across records",
      root_cause:
        "Ek hi invoice number do alag invoices par save hua hai — aksar Main aur Client PC ke offline/reconnect race condition ya sequence sync lag ki wajah se hota hai.",
      fix_mode: "development_fix",
      fix_label: "Inspect Logs & Fix Invoice Sequence Sync",
      steps: [
        "Full Logs Main aur Client dono seats se pull karein aur sample invoice numbers compare karein.",
        "Dono duplicate invoices ko manually delete na karein (audit trail Rule 5 protect karein).",
        "Development team `sync-command-engine.ts` / `reference-numbers.ts` sequence allocation patch kare.",
      ],
      suspected_area: "reference-numbers.ts / sync-command-engine.ts",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("batch_stock_drift") || combined.includes("batches.qty") || combined.includes("batch drift")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Batch quantities do not match product currentStock",
      root_cause:
        "Kuch products ke `sum(batches.qty)` aur `currentStock` match nahi kar rahe — yeh interrupted save, failed sync merge, ya direct stock edit ki wajah se hua hai.",
      fix_mode: "development_fix",
      fix_label: "Audit Logs & Reconcile Affected Batches",
      steps: [
        "Full Logs pull kar ke sample items (`metadata.samples`) ki recent sales/purchases/returns history dekhein.",
        "Direct stock overwrite na karein — pehle confirm karein konsa PC (Main/Client) se drift start hua.",
        "Dev team affected save/sync path check kare aur safe reconciliation chalaye.",
      ],
      suspected_area: "stock-incident-heal.ts / sync-command-engine.ts",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("backup_quarantined") || combined.includes("quarantin")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Cloud/Local backup quarantined by safety check",
      root_cause:
        "Backup uploader ne record-count drop ya corruption detect kar ke automatic overwrite rok diya hai (pharmacy ka purana cloud backup safe hai).",
      fix_mode: "system_action",
      fix_label: "Pull Logs & Inspect Backup Difference",
      steps: [
        "Admin Console → Cloud Monitor mein check karein ke backup kyun quarantine hua (e.g. products drop).",
        "POS PC se Full Logs pull karein aur pharmacy mein items count confirm karein.",
        "Jab data verified ho jaye to clean backup confirm karein.",
      ],
      suspected_area: "backup-coordinator.ts / cloud-backup-policy.ts",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("sync_error") || combined.includes("sync conflict") || combined.includes("sync_corruption")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Multi-PC LAN sync conflict or quarantined transaction",
      root_cause:
        "Main aur Client PC ke darmyan koi transaction reject/quarantine hui hai ya review queue mein atki hui hai.",
      fix_mode: "system_action",
      fix_label: "Pull Logs From Both Main & Client Seats",
      steps: [
        "Main aur Client dono seats se Full Logs pull karein.",
        "Confirm karein ke dono PCs same app version aur stable LAN par connected hain.",
        "POS Sync panel mein conflicted transaction inspect kar ke verify karein.",
      ],
      suspected_area: "sync-command-engine.ts / sync-bridge.ts",
      safe_action: "pull_logs",
    };
  }

  if (
    combined.includes("storage_lock") ||
    combined.includes("safe mode") ||
    combined.includes("decrypt") ||
    combined.includes("corrupt") ||
    combined.includes("enospc") ||
    combined.includes("disk full")
  ) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Encrypted storage failure, corruption, or disk full",
      root_cause:
        combined.includes("enospc") || combined.includes("disk full")
          ? "POS PC ki hard drive full ho chuki hai, jis ki wajah se naye records aur backups write nahi ho pa rahe."
          : "Encrypted `.enc` data file read/decrypt fail hui hai ya Data Protection Safe Mode active hua hai.",
      fix_mode: "system_action",
      fix_label:
        combined.includes("enospc") || combined.includes("disk full")
          ? "Free Disk Space on POS Drive"
          : "Pull Logs & Check Local Backup Recovery",
      steps:
        combined.includes("enospc") || combined.includes("disk full")
          ? [
              "Pharmacy se POS drive (C:) mein kam az kam 2–5 GB space free karwayein.",
              "POS ko safely restart kar ke confirm karein ke local backup green ho gaya.",
            ]
          : [
              "POS par koi force delete ya reinstall na karein — data safe mode mein protected hai.",
              "Full Logs pull karein aur last verified `.aivrabak` backup point check karein.",
              "Agar Windows user/DPAPI key change hui ho to developer support se recovery key verify karwayein.",
            ],
      suspected_area: "electron/storage-engine.cjs / data-integrity.ts",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("clock") || combined.includes("skew")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Severe system clock mismatch threatens financial dates",
      root_cause:
        "Is PC ki Windows date/time server se bohat zyada alag hai. Is se invoices, daily closing aur sync order ghalat date par save ho sakte hain.",
      fix_mode: "system_action",
      fix_label: "Fix Windows Date & Automatic Time Sync",
      steps: [
        "Pharmacy PC par Windows Settings → Time & Language → Set time automatically ON karein.",
        "Confirm karein ke CMOS battery weak nahi aur jaan boojh kar backdating nahi hui.",
        "Time sahi hone ke baad next heartbeat par alert khud clear ho jayega.",
      ],
      suspected_area: "Windows OS Clock / CMOS Battery",
      safe_action: "none",
    };
  }

  if (
    combined.includes("react_crash") ||
    combined.includes("electron_fatal") ||
    combined.includes("renderprocessgone") ||
    combined.includes("uncaughtexception") ||
    combined.includes("typeerror")
  ) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Application runtime crash requires code inspection",
      root_cause: `POS runtime crash detect hua hai (${input.error_name}): ${input.error_message.slice(0, 180)}.`,
      fix_mode: "development_fix",
      fix_label: "Fix Crash in Code & Push Hot Update",
      steps: [
        "Exact stack trace aur `breadcrumbs` se crash hone wali screen aur step identify karein.",
        "POS code mein null/undefined guard ya missing handler fix kar ke hot update release karein.",
        "Pharmacy ko update lagte hi yeh incident auto-resolve ho jayega.",
      ],
      suspected_area: input.route || "renderer / electron-main",
      safe_action: "pull_logs",
    };
  }

  return {
    analyzed_at: now,
    source: "rules",
    model: null,
    summary: "Critical system issue detected — inspect logs",
    root_cause: `${input.error_name}: ${input.error_message.slice(0, 220)}`,
    fix_mode: "manual_check",
    fix_label: "Pull Full Logs & Review",
    steps: [
      "Full Logs pull kar ke error ke aas paas ki lines dekhein.",
      "Agar bug repeatable hai to development fix schedule karein, warna resolved mark karein.",
    ],
    suspected_area: input.route || input.category,
    safe_action: "pull_logs",
  };
}

/**
 * Runs instant rule-based diagnosis and (if AI is enabled and configured in AiCredential pool)
 * upgrades it with live AI root-cause reasoning & exact fix steps. Strictly bounded & fail-safe.
 */
export async function analyzeDiagnosticIncident(
  input: DiagnosticAnalysisInput,
  options?: { useAi?: boolean; timeoutMs?: number }
): Promise<IncidentAiDiagnosis> {
  const fallback = buildRuleBasedDiagnosis(input);
  if (options?.useAi === false) return fallback;

  try {
    await connectToDatabase();
    await seedModelsIfEmpty();

    const modelDoc: any =
      (await AiModelRegistry.findOne({ enabled: true, is_default: true }).lean()) ||
      (await AiModelRegistry.findOne({ enabled: true, availability: "available" }).lean()) ||
      (await AiModelRegistry.findOne({ enabled: true }).lean());

    if (!modelDoc?.provider_model_id) {
      return fallback;
    }

    const cleanLogTail = (input.exact_log_tail || [])
      .slice(-25)
      .map((l) => scrubSecretsFromText(String(l)).slice(0, 260))
      .join("\n");
    const cleanBreadcrumbs = (input.breadcrumbs || [])
      .slice(-12)
      .map((b) => `${b.ts?.slice(11, 19) || ""} [${b.type}] ${scrubSecretsFromText(b.message)}`)
      .join("\n");
    const cleanStack = input.stack_trace
      ? scrubSecretsFromText(input.stack_trace).slice(0, 1200)
      : "None";

    const systemPrompt = `You are a senior reliability engineer for AivraSol Pharmacy POS (Windows Electron desktop + React + LAN Main/Client sync + encrypted .enc local store + R2 cloud backups).
Analyze the critical incident and respond with ONLY valid JSON (no markdown fences) matching this exact schema:
{
  "summary": "short crisp English headline <= 90 chars",
  "root_cause": "clear plain Roman Urdu explanation (1-2 sentences) of what actually went wrong and the risk",
  "fix_mode": "system_action" | "development_fix" | "manual_check",
  "fix_label": "short action title <= 45 chars",
  "steps": ["2 to 4 concrete numbered-free actionable steps in Roman Urdu/English"],
  "suspected_area": "file or subsystem name or null",
  "safe_action": "pull_logs" | "resolve" | "none"
}
Rules:
- Use "system_action" ONLY when support/admin can fix it via system actions (clock sync, disk space, pull logs, reconnect LAN, printer setup, verify backup) without code changes.
- Use "development_fix" when a code bug, crash, race condition, or schema/sync defect requires a developer patch & hot update.
- Never suggest deleting pharmacy invoices, overwriting stock blindly, or modifying historical financial transactions.`;

    const userPrompt = [
      `Pharmacy: ${input.pharmacy_name || "Unknown"} | Seat: ${input.role || "main"} | Version: ${input.app_version || "unknown"}`,
      `Category: ${input.category} | Risk Code: ${input.risk_code || "none"} | Severity: ${input.severity} | Screen: ${input.route || "unknown"}`,
      `Error: ${input.error_name}: ${scrubSecretsFromText(input.error_message).slice(0, 700)}`,
      `Metadata: ${scrubSecretsFromText(JSON.stringify(input.metadata || {})).slice(0, 500)}`,
      `Stack Trace:\n${cleanStack}`,
      `Recent Breadcrumbs:\n${cleanBreadcrumbs || "None"}`,
      `Exact Log Tail:\n${cleanLogTail || "None"}`,
    ].join("\n\n");

    const aiPromise = executeChat({
      model: modelDoc.provider_model_id,
      modelProvider: modelDoc.provider === "custom" ? "custom" : "groq",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      maxTokens: 550,
      estTokens: 1200,
    });

    const timeoutMs = options?.timeoutMs ?? 9000;
    const res = await Promise.race([
      aiPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);

    if (!res || !res.ok) return fallback;
    const rawContent = String(res.result?.message?.content || "").trim();
    if (!rawContent) return fallback;

    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;
    const parsed = JSON.parse(jsonMatch[0]);

    const fixMode =
      parsed.fix_mode === "system_action" ||
      parsed.fix_mode === "development_fix" ||
      parsed.fix_mode === "manual_check"
        ? parsed.fix_mode
        : fallback.fix_mode;
    const safeAction =
      parsed.safe_action === "pull_logs" ||
      parsed.safe_action === "resolve" ||
      parsed.safe_action === "none"
        ? parsed.safe_action
        : "pull_logs";

    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .map((s: any) => String(s || "").trim())
          .filter(Boolean)
          .slice(0, 5)
      : fallback.steps;

    return {
      analyzed_at: new Date(),
      source: "ai",
      model: modelDoc.provider_model_id,
      summary: String(parsed.summary || fallback.summary).slice(0, 140),
      root_cause: String(parsed.root_cause || fallback.root_cause).slice(0, 700),
      fix_mode: fixMode,
      fix_label: String(parsed.fix_label || fallback.fix_label).slice(0, 80),
      steps: steps.length > 0 ? steps : fallback.steps,
      suspected_area: parsed.suspected_area ? String(parsed.suspected_area).slice(0, 140) : fallback.suspected_area,
      safe_action: safeAction,
    };
  } catch {
    return fallback;
  }
}
