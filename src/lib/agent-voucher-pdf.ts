import PDFDocument from "pdfkit";
import "pdfkit/standard-fonts/Helvetica";
import "pdfkit/standard-fonts/HelveticaBold";
import "pdfkit/standard-fonts/HelveticaOblique";
import "pdfkit/standard-fonts/HelveticaBoldOblique";
import "pdfkit/standard-fonts/Courier";
import "pdfkit/standard-fonts/CourierBold";
import {
  drawAbdulrehmanSignaturePdf,
  getAivraSolLogoBuffer,
} from "./renewal-voucher-pdf";

function fmtDate(d: any): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function fmtDateTime(d: any): string {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function fmtPkr(n: any): string {
  const val = Number(n || 0);
  return `PKR ${val.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export interface AgentPayoutVoucherPdfPayload {
  voucher_number: string;
  payout_code: string;
  issued_at: string | Date;
  paid_at: string | Date;
  amount: number;
  method: string;
  reference?: string;
  notes?: string;
  period_label?: string;
  recorded_by_name?: string;
  verification_hash: string;
  agent: {
    agent_code: string;
    name: string;
    email?: string;
    notification_email?: string;
    phone?: string;
    city?: string;
    cnic?: string;
    designation?: string;
    payout_account?: string;
  };
  summary: {
    earned_snapshot: number;
    paid_before_snapshot: number;
    this_payout: number;
    balance_before: number;
    balance_after: number;
  };
  linked_leads?: Array<{
    lead_code: string;
    pharmacy_name: string;
    deal_amount: number;
    commission_pct: number;
    commission_amount: number;
    completed_at?: string | Date | null;
  }>;
}

/**
 * Generates an official A4 PDF Buffer for an AivraSol Sales Agent Commission Payout Voucher.
 * Mirrors the visual style, watermark, signature, and disclaimer of `renewal-voucher-pdf.ts`.
 */
export async function generateAgentPayoutVoucherPdfBuffer(
  payload: AgentPayoutVoucherPdfPayload
): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const chunks: Buffer[] = [];

  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const pageWidth = 595.28;
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  const logoBuffer = getAivraSolLogoBuffer();

  // Watermark
  try {
    const wmWidth = 540;
    doc.save();
    doc.opacity(0.11);
    doc.image(logoBuffer, (pageWidth - wmWidth) / 2, 135, { width: wmWidth });
    doc.opacity(1);
    doc.restore();
  } catch {
    // Non-fatal
  }

  // Top Emerald & Orange Split Brand Bar
  doc.rect(0, 0, pageWidth * 0.65, 8).fill("#009A4D");
  doc.rect(pageWidth * 0.65, 0, pageWidth * 0.35, 8).fill("#D85A30");

  // Left logo
  try {
    doc.image(logoBuffer, margin - 12, 12, { width: 102 });
  } catch {
    // Non-fatal
  }

  // Right header
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(13)
    .text("Sales Agent Commission Payout Voucher", margin, 24, {
      align: "right",
      width: contentWidth,
    });
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8.5)
    .text("Official Partner Commission Settlement Receipt", margin, 42, {
      align: "right",
      width: contentWidth,
    });
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text(`Voucher #: ${payload.voucher_number}`, margin, 58, {
      align: "right",
      width: contentWidth,
    });
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8.3)
    .text(
      `Payout Ref: ${payload.payout_code}  •  Issued: ${fmtDateTime(payload.issued_at)}`,
      margin,
      72,
      { align: "right", width: contentWidth }
    );

  // PAID badge
  const badgeW = 148;
  const badgeX = pageWidth - margin - badgeW;
  doc.roundedRect(badgeX, 88, badgeW, 18, 4).fill("#DCFCE7");
  doc
    .fillColor("#15803D")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("COMMISSION PAID", badgeX, 93, { width: badgeW, align: "center" });

  let y = 114;
  doc
    .moveTo(margin, y)
    .lineTo(pageWidth - margin, y)
    .strokeColor("#E2E8F0")
    .lineWidth(1)
    .stroke();
  y += 12;

  // Two-column box: Issued By vs Paid To (Agent)
  const colW = (contentWidth - 16) / 2;
  const boxH = 92;
  doc.save();
  doc.fillOpacity(0.18);
  doc.roundedRect(margin, y, colW, boxH, 6).fill("#F8FAFC");
  doc.roundedRect(margin + colW + 16, y, colW, boxH, 6).fill("#F8FAFC");
  doc.restore();
  doc.roundedRect(margin, y, colW, boxH, 6).strokeColor("#E2E8F0").lineWidth(0.75).stroke();
  doc
    .roundedRect(margin + colW + 16, y, colW, boxH, 6)
    .strokeColor("#E2E8F0")
    .lineWidth(0.75)
    .stroke();

  // Left: Issuer
  doc
    .fillColor("#009A4D")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("ISSUED BY (PAYER)", margin + 12, y + 10);
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .text("AivraSol Technologies", margin + 12, y + 24);
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(8.3)
    .text("AivraSol Pharmacy POS Partner Program", margin + 12, y + 40)
    .text("Email: support@aivrasol.com", margin + 12, y + 53)
    .text("Web: www.aivrasol.com", margin + 12, y + 66)
    .text(`Processed By: ${payload.recorded_by_name || "Super Admin"}`, margin + 12, y + 79);

  // Right: Paid To Agent
  const rx = margin + colW + 28;
  doc
    .fillColor("#D85A30")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text(`PAID TO (${payload.agent.agent_code})`, rx, y + 10);
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .text(payload.agent.name || "Sales Agent", rx, y + 24, { width: colW - 24 });
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(8.1)
    .text(
      `${payload.agent.designation || "Sales Executive"}${payload.agent.city ? ` • ${payload.agent.city}` : ""}`,
      rx,
      y + 40,
      { width: colW - 24 }
    )
    .text(
      `Phone: ${payload.agent.phone || "—"}${payload.agent.cnic ? `  |  CNIC: ${payload.agent.cnic}` : ""}`,
      rx,
      y + 53,
      { width: colW - 24 }
    )
    .text(
      `Email: ${payload.agent.notification_email || payload.agent.email || "—"}`,
      rx,
      y + 66,
      { width: colW - 24 }
    )
    .text(
      `Account: ${payload.agent.payout_account || "—"}`,
      rx,
      y + 79,
      { width: colW - 24 }
    );

  y += boxH + 16;

  // Big Highlight Amount Banner
  doc.roundedRect(margin, y, contentWidth, 56, 8).fill("#0F172A");
  doc
    .fillColor("#94A3B8")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("COMMISSION AMOUNT PAID", margin + 18, y + 13);
  doc
    .fillColor("#34D399")
    .font("Helvetica-Bold")
    .fontSize(22)
    .text(fmtPkr(payload.amount), margin + 18, y + 24);
  doc
    .fillColor("#CBD5E1")
    .font("Helvetica")
    .fontSize(8.5)
    .text(`Method: ${payload.method || "Bank Transfer"}`, margin, y + 15, {
      width: contentWidth - 18,
      align: "right",
    });
  doc
    .fillColor("#FFFFFF")
    .font("Helvetica-Bold")
    .fontSize(9)
    .text(`Date Paid: ${fmtDate(payload.paid_at)}`, margin, y + 30, {
      width: contentWidth - 18,
      align: "right",
    });
  y += 70;

  // Financial Settlement Table
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("COMMISSION LEDGER & SETTLEMENT SUMMARY", margin, y);
  y += 14;

  const drawFinRow = (
    label: string,
    value: string,
    bold = false,
    bg?: string,
    valColor = "#0F172A"
  ) => {
    if (bg) {
      doc.save();
      doc.fillOpacity(bg === "#ECFDF5" ? 0.9 : 0.7);
      doc.rect(margin, y, contentWidth, 22).fill(bg);
      doc.restore();
    }
    doc
      .rect(margin, y, contentWidth, 22)
      .strokeColor("#E2E8F0")
      .lineWidth(0.5)
      .stroke();
    doc
      .fillColor(bold ? "#0F172A" : "#334155")
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.8)
      .text(label, margin + 12, y + 6.5, { width: contentWidth - 170 });
    doc
      .fillColor(valColor)
      .font(bold ? "Helvetica-Bold" : "Courier-Bold")
      .fontSize(9)
      .text(value, margin, y + 6.5, { width: contentWidth - 12, align: "right" });
    y += 22;
  };

  drawFinRow("Total Commission Earned (As of Settlement)", fmtPkr(payload.summary.earned_snapshot));
  drawFinRow("Previous Payouts Already Settled", fmtPkr(payload.summary.paid_before_snapshot));
  drawFinRow("Remaining Balance Before This Payout", fmtPkr(payload.summary.balance_before), true, "#F8FAFC");
  drawFinRow(
    "This Payout Amount (Disbursed Now)",
    `- ${fmtPkr(payload.summary.this_payout)}`,
    true,
    "#ECFDF5",
    "#009A4D"
  );
  drawFinRow(
    "Remaining Commission Payable After Payout",
    fmtPkr(payload.summary.balance_after),
    true,
    payload.summary.balance_after > 0 ? "#FFF7ED" : "#F8FAFC",
    payload.summary.balance_after > 0 ? "#C2410C" : "#0F172A"
  );

  y += 14;

  // Payment Record Details
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("TRANSACTION & DISBURSEMENT DETAILS", margin, y);
  y += 13;

  doc.save();
  doc.fillOpacity(0.18);
  doc.roundedRect(margin, y, contentWidth, 62, 6).fill("#F8FAFC");
  doc.restore();
  doc.roundedRect(margin, y, contentWidth, 62, 6).strokeColor("#E2E8F0").lineWidth(0.75).stroke();

  const drawPair = (l1: string, v1: string, l2: string, v2: string, py: number) => {
    doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(7.8).text(l1, margin + 12, py);
    doc
      .fillColor("#0F172A")
      .font("Helvetica")
      .fontSize(8.3)
      .text(v1, margin + 98, py, { width: 155, ellipsis: true });
    doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(7.8).text(l2, margin + 272, py);
    doc
      .fillColor("#0F172A")
      .font("Helvetica")
      .fontSize(8.3)
      .text(v2, margin + 356, py, { width: contentWidth - 368, ellipsis: true });
  };

  drawPair("Payment Method:", payload.method || "—", "Date Paid:", fmtDateTime(payload.paid_at), y + 10);
  drawPair("Reference / TID:", payload.reference || "—", "Period / Label:", payload.period_label || "Commission Settlement", y + 27);
  drawPair("Notes / Remarks:", (payload.notes || "—").slice(0, 48), "Verification Hash:", payload.verification_hash, y + 44);
  y += 74;

  // Optional Linked Completed Leads table
  const leads = (payload.linked_leads || []).slice(0, 6);
  if (leads.length > 0) {
    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(`LINKED COMPLETED LEADS (${payload.linked_leads!.length})`, margin, y);
    y += 13;

    // Header row
    doc.rect(margin, y, contentWidth, 18).fill("#F1F5F9");
    doc.fillColor("#475569").font("Helvetica-Bold").fontSize(7.4);
    doc.text("LEAD", margin + 8, y + 5.5, { width: 65 });
    doc.text("PHARMACY", margin + 72, y + 5.5, { width: 195 });
    doc.text("DEAL", margin + 270, y + 5.5, { width: 78, align: "right" });
    doc.text("RATE", margin + 355, y + 5.5, { width: 45, align: "right" });
    doc.text("COMMISSION", margin + 408, y + 5.5, { width: contentWidth - 416, align: "right" });
    y += 18;

    for (const l of leads) {
      doc.rect(margin, y, contentWidth, 18).strokeColor("#E2E8F0").lineWidth(0.5).stroke();
      doc.fillColor("#0F172A").font("Courier-Bold").fontSize(7.4).text(l.lead_code, margin + 8, y + 5.5, { width: 65 });
      doc.font("Helvetica").text(String(l.pharmacy_name || "—").slice(0, 36), margin + 72, y + 5.5, { width: 195, ellipsis: true });
      doc.text(fmtPkr(l.deal_amount), margin + 270, y + 5.5, { width: 78, align: "right" });
      doc.text(`${Number(l.commission_pct || 0)}%`, margin + 355, y + 5.5, { width: 45, align: "right" });
      doc.fillColor("#009A4D").font("Helvetica-Bold").text(fmtPkr(l.commission_amount), margin + 408, y + 5.5, { width: contentWidth - 416, align: "right" });
      y += 18;
    }
    if ((payload.linked_leads || []).length > 6) {
      doc.fillColor("#64748B").font("Helvetica-Oblique").fontSize(7.5).text(`+ ${payload.linked_leads!.length - 6} more completed lead(s) settled on agent ledger.`, margin + 6, y + 4);
      y += 16;
    }
    y += 8;
  }

  // Digital Verification + Signature block
  const sigBlockY = Math.max(y + 8, 690);
  doc
    .fillColor("#009A4D")
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("DIGITAL VERIFICATION RECORD", margin, sigBlockY + 14);
  doc
    .fillColor("#334155")
    .font("Courier-Bold")
    .fontSize(8.5)
    .text(`Hash: ${payload.verification_hash}`, margin, sigBlockY + 26);
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8)
    .text("support@aivrasol.com • www.aivrasol.com", margin, sigBlockY + 38);

  const sigW = 185;
  const sigX = pageWidth - margin - sigW;
  drawAbdulrehmanSignaturePdf(doc, sigX + 4, sigBlockY - 6, 0.78);
  doc
    .moveTo(sigX, sigBlockY + 38)
    .lineTo(sigX + sigW, sigBlockY + 38)
    .strokeColor("#334155")
    .lineWidth(1)
    .stroke();
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("Authorized & Verified Signature", sigX, sigBlockY + 42, { width: sigW, align: "center" });
  doc
    .fillColor("#009A4D")
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .text("AivraSol Partner Accounts Authority", sigX, sigBlockY + 53, { width: sigW, align: "center" });

  // Footer Disclaimer
  const footerY = 766;
  doc.roundedRect(margin, footerY, contentWidth, 28, 4).fillAndStroke("#F8FAFC", "#CBD5E1");
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(7.4)
    .text(
      "Disclaimer: This commission payout voucher is a digital receipt issued by AivraSol for partner settlement verification only and is not valid for banking, tax, or official financial institution purposes.",
      margin + 10,
      footerY + 7,
      { align: "center", width: contentWidth - 20 }
    );

  doc.end();
  return pdfPromise;
}
