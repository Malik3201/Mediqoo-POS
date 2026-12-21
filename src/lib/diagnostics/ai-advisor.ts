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

  if (
    input.role === "client" &&
    combined.includes("corruptproductnumbers") &&
    Array.isArray(input.metadata?.samples) &&
    input.metadata.samples.length > 0 &&
    input.metadata.samples.every((s: unknown) => typeof s === "string" && /^[^:]+:\s*$/.test(s.trim()))
  ) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Legacy blank-name stub rows on Client PC (auto-cleared on LAN sync)",
      root_cause:
        "Yeh encrypted store corruption nahi hai — Client PC par purani blank-name stub rows (`id:` bina naam ke) reh gayi hain kyunke pehle Main ka bada snapshot limit se block ho jata tha. Main ke saath LAN connect hotay hi yeh saaf ho jayengi.",
      fix_mode: "system_action",
      fix_label: "Reconnect Client to Main on LAN",
      steps: [
        "Confirm karein ke Main aur Client dono same Wi-Fi/LAN aur latest v1.9.0+ par hain.",
        "Client ko 1–2 minute connect rehne dein — Main ka authoritative snapshot blank-name stub rows remove kar dega.",
      ],
      suspected_area: "LAN sync snapshot / client stub rows",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("batch_stock_drift") || combined.includes("batches.qty") || combined.includes("batch drift")) {
    const isGrowing = Boolean(input.metadata?.isGrowingDrift);
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: isGrowing
        ? "Batch stock drift grew — inspect new sync/write path"
        : "Pre-existing batch vs currentStock difference (read-only audit)",
      root_cause: isGrowing
        ? "Batch aur `currentStock` mismatch ki ginti pehle baseline se barh gayi hai — yeh kisi nayi interrupted save ya sync race ka signal ho sakta hai."
        : "Yeh zyada tar purane legacy/imported items ka farq hai jahan `sum(batches.qty)` aur `currentStock` alag thay. POS ke active sale/purchase flows is farq ko barhne nahi dete aur `currentStock` ko safe rakhte hain.",
      fix_mode: isGrowing ? "development_fix" : "manual_check",
      fix_label: isGrowing ? "Pull Logs & Inspect Growing Drift" : "Verify Samples via Ctrl+S Stock History",
      steps: [
        "Admin Console se Full Logs pull kar ke `metadata.samples` check karein (automatic bulk overwrite bilkul na karein).",
        "POS → Inventory mein sample medicine select kar ke `Ctrl+S` (Stock History) se check karein ke asli physical stock kya hai.",
        "Agar count barh nahi raha to yeh static legacy drift hai; physical count verify kar ke hi product edit se batch qty align karein.",
      ],
      suspected_area: "Inventory legacy batch totals (Ctrl+S Stock History)",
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

  if (combined.includes("printer is not configured") || combined.includes("printernotconfigured")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Thermal receipt printer is not selected on this PC",
      root_cause:
        "Is PC ki POS settings mein receipt printer select nahi hai, is liye print request skip/fail hui. Yeh software crash ya data corruption nahi hai.",
      fix_mode: "system_action",
      fix_label: "Select Receipt Printer in Settings",
      steps: [
        "POS → Settings → Printing open karein aur installed thermal printer select karein.",
        "Save kar ke ek Test Print chala kar confirm karein.",
      ],
      suspected_area: "POS Settings → Printing",
      safe_action: "resolve",
    };
  }

  if (combined.includes("slowprintspooler")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Slow thermal printer driver / Windows spooler delay",
      root_cause:
        "Invoice save theek ho gayi hai, lekin Windows Print Spooler ya USB/driver ne print dene mein zyada waqt liya.",
      fix_mode: "system_action",
      fix_label: "Check Printer Driver & Clear Spooler",
      steps: [
        "Windows Services mein Print Spooler restart karein aur stuck print jobs clear karein.",
        "USB cable/port aur printer driver check karein (duplicate/stuck queue hata dein).",
      ],
      suspected_area: "Windows Print Spooler / Printer Driver",
      safe_action: "resolve",
    };
  }

  if (combined.includes("slowcheckout")) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Slow billing checkout latency detected",
      root_cause:
        "Checkout save karne mein aam se zyada waqt laga (aksar slow hard disk, antivirus scan, ya LAN reconnect wait ki wajah se hota hai).",
      fix_mode: "system_action",
      fix_label: "Pull Logs & Check PC Disk / LAN Speed",
      steps: [
        "Full Logs pull kar ke dekhein ke delay save mein tha ya LAN sync reconnect mein.",
        "POS PC par antivirus exclusion / free disk space aur LAN cable stability verify karein.",
      ],
      suspected_area: "billing checkout / disk IO / LAN sync",
      safe_action: "pull_logs",
    };
  }

  if (combined.includes("did-fail-load") && (combined.includes("-3") || combined.includes("about:srcdoc"))) {
    return {
      analyzed_at: now,
      source: "rules",
      model: null,
      summary: "Harmless cancelled print preview frame (ERR_ABORTED -3)",
      root_cause:
        "Browser ne ek background print-preview frame cancel kiya tha — yeh koi crash ya data issue nahi hai. Latest hot update mein isay pehle hi ignore kar diya gaya hai.",
      fix_mode: "system_action",
      fix_label: "Safe to Resolve (Update App if Older)",
      steps: [
        "Is incident ko safely Resolve mark karein.",
        "Confirm karein ke pharmacy latest v1.8.9+ hot update par hai.",
      ],
      suspected_area: "print preview iframe",
      safe_action: "resolve",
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

    const allModels: any[] = await AiModelRegistry.find({ enabled: true }).lean();
    const primaryModel =
      allModels.find((m) => m.is_default) ||
      allModels.find((m) => m.availability === "available") ||
      allModels[0];
    if (!primaryModel?.provider_model_id) {
      console.warn("[diagnostics:ai-advisor] fallback to rules: no enabled AI model in AiModelRegistry");
      return fallback;
    }
    const secondaryModel = allModels.find(
      (m) => m.provider_model_id && m.provider_model_id !== primaryModel.provider_model_id
    );
    const candidateModels = [primaryModel, secondaryModel].filter(Boolean);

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
Analyze the incident strictly from the provided evidence and respond with ONLY valid JSON (no markdown fences):
{
  "summary": "short crisp English headline <= 90 chars",
  "root_cause": "clear plain Roman Urdu explanation (1-2 sentences) grounded strictly in the logs/metadata — NO guessing",
  "fix_mode": "system_action" | "development_fix" | "manual_check",
  "fix_label": "short action title <= 45 chars",
  "steps": ["2 to 4 concrete numbered-free actionable steps in Roman Urdu/English"],
  "suspected_area": "file or subsystem name or null",
  "safe_action": "pull_logs" | "resolve" | "none"
}
Strict evidence rules (NEVER speculate beyond the logs):
- NEVER blame a hot update / app version upgrade unless a crash stack trace or error explicitly occurred during boot/upgrade.
- If exact_log_tail contains "post-upgrade boot verified healthy", "storageVerified":true, or "lockedCriticalCount":0, state clearly that the encrypted store is HEALTHY (NOT corrupt).
- Background integrity scans run immediately after startup: findings like BatchStockInvariantDrift firing seconds after launch (especially on single-PC or disconnected seats) usually reflect PRE-EXISTING historical mismatches being detected for the first time, NOT a new bug caused by the update. Current POS flows preserve signed drift and keep currentStock safe.
- For SlowCheckout, read exact_log_tail carefully BEFORE guessing! If exact_log_tail shows "installing authoritative snapshot", "Peer digest still mismatched", "mismatchedCollections", "stock-movements", "BackupCoordinator", or Print Spooler activity right before the checkout, cite THAT exact cause. NEVER blame "NaN" or "corrupted product data" unless "NaN" or "CorruptProductNumbers" explicitly appears in the incident or log tail.
- Blank-name samples formatted like "xVdMBSu4J940:" (random ID followed by empty name) on a Client seat are legacy incomplete stub rows, NOT encrypted store corruption.
- REAL UI RULE (NEVER INVENT BUTTONS OR MENUS):
  - Real AivraSol POS screens/tools: Dashboard, Billing, Purchases, Inventory (product edit drawer + Ctrl+S Stock History modal), Returns, Damage & Expiry, Customers, Suppliers, Cashbook, Daily Closing, Reports, Settings (Printing, Backup, FBR, Billing), and the top-bar Sync status pill.
  - Real Admin Console screens/actions: Fleet Diagnostics ("Pull Full Logs", "Resolve"), Cloud Backups / Cloud Monitor, Licenses.
  - STRICTLY FORBIDDEN to tell users to click buttons that DO NOT EXIST such as "Run Stock Heal", "Force Sync", "Stock Reconciliation", "Reconcile Stock", or "Settings > Data Integrity".
- Use "system_action" ONLY when support/admin can resolve it without code changes using REAL controls above (LAN reconnect, Windows clock sync, disk space cleanup, printer setup, Pull Full Logs, verify backup).
- Use "development_fix" ONLY when a real code bug, crash stack trace, growing drift (isGrowingDrift: true), or reproducible defect requires a patch.
- Use "manual_check" for static pre-existing historical mismatches that need owner review via Ctrl+S Stock History before any batch adjustment.
- Never suggest deleting pharmacy invoices, overwriting stock blindly, exporting/editing DB CSVs blindly, or modifying historical financial transactions.`;

    const userPrompt = [
      `Pharmacy: ${input.pharmacy_name || "Unknown"} | Seat: ${input.role || "main"} | Version: ${input.app_version || "unknown"}`,
      `Category: ${input.category} | Risk Code: ${input.risk_code || "none"} | Severity: ${input.severity} | Screen: ${input.route || "unknown"}`,
      `Error: ${input.error_name}: ${scrubSecretsFromText(input.error_message).slice(0, 700)}`,
      `Metadata: ${scrubSecretsFromText(JSON.stringify(input.metadata || {})).slice(0, 500)}`,
      `Stack Trace:\n${cleanStack}`,
      `Recent Breadcrumbs:\n${cleanBreadcrumbs || "None"}`,
      `Exact Log Tail:\n${cleanLogTail || "None"}`,
    ].join("\n\n");

    const timeoutMs = options?.timeoutMs ?? 15000;
    let lastFallbackReason = "unknown";

    for (const modelDoc of candidateModels) {
      const aiPromise = executeChat({
        model: modelDoc.provider_model_id,
        modelProvider: modelDoc.provider === "custom" ? "custom" : "groq",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        // Reasoning models (e.g. gpt-oss-20b) spend output tokens on internal reasoning before JSON;
        // 1400 prevents empty/truncated JSON responses while staying fast and cheap.
        maxTokens: 1400,
        estTokens: 2000,
      });

      const res = await Promise.race([
        aiPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]);

      if (!res) {
        lastFallbackReason = `${modelDoc.provider_model_id}: timeout after ${timeoutMs}ms`;
        continue;
      }
      if (!res.ok) {
        lastFallbackReason = `${modelDoc.provider_model_id}: ${res.error}`;
        continue;
      }
      const rawContent = String(res.result?.message?.content || "").trim();
      if (!rawContent) {
        lastFallbackReason = `${modelDoc.provider_model_id}: empty message.content`;
        continue;
      }

      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        lastFallbackReason = `${modelDoc.provider_model_id}: non-JSON response`;
        continue;
      }
      let parsed: any;
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        lastFallbackReason = `${modelDoc.provider_model_id}: invalid JSON`;
        continue;
      }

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
    }

    console.warn("[diagnostics:ai-advisor] fallback to rules:", lastFallbackReason);
    return fallback;
  } catch (err: any) {
    console.warn("[diagnostics:ai-advisor] fallback to rules exception:", err?.message || String(err));
    return fallback;
  }
}
