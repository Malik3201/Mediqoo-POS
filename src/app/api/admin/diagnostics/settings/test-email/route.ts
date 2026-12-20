import { NextRequest, NextResponse } from "next/server";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { getDiagnosticsAlertSettings } from "@/lib/diagnostics/alert-settings";
import { analyzeDiagnosticIncident } from "@/lib/diagnostics/ai-advisor";
import { sendCriticalDiagnosticsAlertEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    await requireAdminRequest(req);
    const body = await req.json().catch(() => ({}));
    const settings = await getDiagnosticsAlertSettings();
    const targetEmail = String(body.recipient_email || settings.recipient_email || "").trim();

    if (!targetEmail || !targetEmail.includes("@")) {
      return NextResponse.json({ error: "Valid recipient email required" }, { status: 400 });
    }

    const sampleInput = {
      category: "data_integrity",
      risk_code: "BATCH_STOCK_DRIFT",
      severity: "critical",
      error_name: "BatchStockInvariantDrift",
      error_message:
        "Sample test alert: Detected 3 product(s) where sum(batches.qty) != currentStock. (No real pharmacy data affected.)",
      route: "billing",
      app_version: "1.8.9",
      role: "main",
      pharmacy_name: "TEST — AivraSol Health Monitor",
      stack_trace: "TestTrace: verifySmtpAndAiPipeline (diagnostics/test-email)",
      exact_log_tail: [
        `[${new Date().toISOString()}] [INFO] Critical alert pipeline self-test started`,
        `[${new Date().toISOString()}] [ERROR] [TEST] Sample BatchStockInvariantDrift detected for SMTP/AI verification`,
      ],
      metadata: { isTest: true, samples: ["DEMO-001(stock=10,batch=8)"] },
    };

    const diagnosis = await analyzeDiagnosticIncident(sampleInput, {
      useAi: settings.ai_analysis_enabled,
      timeoutMs: 9000,
    });

    const emailRes = await sendCriticalDiagnosticsAlertEmail({
      to: targetEmail,
      pharmacyName: sampleInput.pharmacy_name,
      clientName: "AivraSol Reliability Test",
      clientPhone: "—",
      licenseKey: "TEST-DIAG-VERIFY-0000",
      seatLabel: "Main #1",
      hostname: "ADMIN-SELF-TEST",
      appVersion: "1.8.9",
      route: "billing",
      category: sampleInput.category,
      riskCode: sampleInput.risk_code,
      severity: "critical",
      errorName: sampleInput.error_name,
      errorMessage: sampleInput.error_message,
      occurrenceCount: 1,
      timestamp: new Date(),
      stackTrace: sampleInput.stack_trace,
      exactLogTail: sampleInput.exact_log_tail,
      aiDiagnosis: diagnosis,
      logPullQueued: false,
      isTest: true,
    });

    if (!emailRes.sent) {
      return NextResponse.json(
        { ok: false, error: emailRes.error || "SMTP failed to send email", diagnosis },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      sent_to: targetEmail,
      ai_source: diagnosis.source,
      diagnosis,
    });
  } catch (err: any) {
    if (err instanceof AdminAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err?.message || "Test email failed" },
      { status: 500 }
    );
  }
}
