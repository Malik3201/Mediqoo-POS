import PDFDocument from "pdfkit";
import "pdfkit/standard-fonts/Helvetica";
import "pdfkit/standard-fonts/HelveticaBold";
import "pdfkit/standard-fonts/HelveticaOblique";
import "pdfkit/standard-fonts/HelveticaBoldOblique";
import "pdfkit/standard-fonts/Courier";
import "pdfkit/standard-fonts/CourierBold";
import fs from "fs";
import path from "path";
import { VOUCHER_LOGO_BASE64, VOUCHER_WATERMARK_ORANGE_BASE64 } from "./voucher-logo-data";
import {
  formatRecurringPlanSummary,
  formatVoucherProviderName,
  getVoucherHeaderMeta,
  hasAcceptanceTerms,
  VOUCHER_CONFIDENTIALITY_TERM,
  VOUCHER_SATISFACTION_TERM,
  VOUCHER_TERMS_TITLE,
} from "./voucher-presentation";

export const ABDULREHMAN_SIGNATURE_PATHS = {
  mainStroke:
    "M 16 44 C 21 20, 31 6, 38 8 C 44 10, 39 34, 34 44 C 33 46, 42 26, 49 23 C 54 21, 52 36, 57 36 C 62 36, 67 11, 63 9 C 59 7, 56 35, 64 36 C 70 37, 75 23, 72 21 C 68 19, 67 35, 74 36 C 79 36, 82 26, 85 35 C 88 36, 94 11, 90 9 C 86 7, 84 35, 92 36 C 96 25, 102 24, 105 34 C 108 35, 114 24, 110 22 C 106 20, 105 35, 113 35 C 118 35, 124 10, 120 8 C 116 6, 115 35, 121 35 C 125 25, 129 25, 132 35 C 135 25, 140 25, 143 34 C 146 25, 151 25, 154 34 C 158 35, 164 24, 160 22 C 156 20, 155 35, 163 35 C 168 25, 173 25, 177 34 C 181 25, 187 26, 192 35 C 197 37, 206 31, 214 22",
  crossAndFlourish:
    "M 12 27 C 46 22, 92 19, 134 17 M 22 49 C 72 41, 146 38, 208 41 C 216 42, 188 49, 154 52",
  dots: "M 172 54 L 175 54 M 183 53 L 186 53",
};

export function drawAbdulrehmanSignaturePdf(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  scale = 0.78
) {
  doc.save();
  doc.translate(x, y);
  doc.scale(scale);
  doc.lineCap("round").lineJoin("round");
  doc
    .path(ABDULREHMAN_SIGNATURE_PATHS.mainStroke)
    .lineWidth(2.1)
    .strokeColor("#0F172A")
    .stroke();
  doc
    .path(ABDULREHMAN_SIGNATURE_PATHS.crossAndFlourish)
    .lineWidth(1.6)
    .strokeColor("#EA580C")
    .stroke();
  doc
    .path(ABDULREHMAN_SIGNATURE_PATHS.dots)
    .lineWidth(2.4)
    .strokeColor("#EA580C")
    .stroke();
  doc.restore();
}

export function getAivraSolLogoBuffer(): Buffer {
  const logoPath = path.join(process.cwd(), "public", "aivrasol-wordmark-orange.png");
  try {
    if (fs.existsSync(logoPath)) {
      return fs.readFileSync(logoPath);
    }
  } catch {
    // Fallback to embedded base64
  }
  return Buffer.from(VOUCHER_LOGO_BASE64, "base64");
}

export function getAivraSolOrangeWatermarkBuffer(): Buffer {
  const wmPath = path.join(process.cwd(), "public", "aivrasol-watermark-orange.png");
  try {
    if (fs.existsSync(wmPath)) {
      return fs.readFileSync(wmPath);
    }
  } catch {
    // Fallback to embedded base64
  }
  return Buffer.from(VOUCHER_WATERMARK_ORANGE_BASE64, "base64");
}

/**
 * Draws the official modern AivraSol | POS logo lockup (orange diamond i + bold orange POS)
 * onto any PDFKit document.
 */
export function drawAivraSolPosLockupPdf(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  wordmarkWidth = 112
) {
  const wordmarkHeight = (wordmarkWidth * 57) / 300;
  try {
    doc.image(getAivraSolLogoBuffer(), x, y, { width: wordmarkWidth });
  } catch {
    // Non-fatal
  }
  const divX = x + wordmarkWidth + 8;
  doc
    .save()
    .moveTo(divX, y + 1)
    .lineTo(divX, y + wordmarkHeight - 1)
    .strokeColor("#D6D3D1")
    .lineWidth(1.2)
    .stroke()
    .fillColor("#EA580C")
    .font("Helvetica-Bold")
    .fontSize(Math.round(wordmarkHeight * 0.96))
    .text("POS", divX + 8, y + wordmarkHeight * 0.08, { lineBreak: false })
    .restore();
}

/**
 * Draws the soft full-page orange AivraSol | POS watermark centered behind PDF content.
 */
export function drawAivraSolWatermarkPdf(
  doc: PDFKit.PDFDocument,
  pageWidth = 595.28,
  centerY = 410
) {
  try {
    const wmWidth = 310;
    const wmHeight = (wmWidth * 57) / 300;
    const totalW = wmWidth + 115;
    const startX = (pageWidth - totalW) / 2;
    const startY = centerY - wmHeight / 2;
    doc.save();
    doc.opacity(0.085);
    doc.translate(pageWidth / 2, centerY);
    doc.rotate(-18);
    doc.translate(-pageWidth / 2, -centerY);
    doc.image(getAivraSolOrangeWatermarkBuffer(), startX, startY, { width: wmWidth });
    const divX = startX + wmWidth + 14;
    doc
      .moveTo(divX, startY + 2)
      .lineTo(divX, startY + wmHeight - 2)
      .strokeColor("#EA580C")
      .lineWidth(3)
      .stroke();
    doc
      .fillColor("#EA580C")
      .font("Helvetica-Bold")
      .fontSize(52)
      .text("POS", divX + 14, startY + 5, { lineBreak: false });
    doc.opacity(1);
    doc.restore();
  } catch {
    // Non-fatal
  }
}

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

function fmtMoney(currency: string, n: any): string {
  const val = Number(n || 0);
  return `${currency || "PKR"} ${val.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function statusDisplay(status: string): {
  label: string;
  bg: string;
  fg: string;
} {
  switch (status) {
    case "paid":
      return { label: "PAID", bg: "#DCFCE7", fg: "#15803D" };
    case "partially_paid":
      return { label: "PARTIALLY PAID", bg: "#FEF3C7", fg: "#B45309" };
    case "payment_pending":
      return { label: "PAYMENT PENDING", bg: "#FEE2E2", fg: "#B91C1C" };
    case "unpaid":
      return { label: "UNPAID (EXTENSION ONLY)", bg: "#F1F5F9", fg: "#475569" };
    default:
      return { label: (status || "UNPAID").toUpperCase(), bg: "#F1F5F9", fg: "#475569" };
  }
}

/**
 * Generates an on-demand A4 PDF Buffer for an AivraSol Subscription & License Renewal Voucher.
 * Does NOT write to R2 or MongoDB.
 */
export async function generateRenewalVoucherPdfBuffer(
  voucher: any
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
  const currency =
    voucher.financial_snapshot?.currency || voucher.currency || "PKR";
  const headerMeta = getVoucherHeaderMeta(voucher);
  const includeTerms = hasAcceptanceTerms(voucher);
  const setup = voucher.setup_snapshot || null;

  // 0. Full-Page Centered Orange AivraSol | POS Watermark Behind Voucher Content
  drawAivraSolWatermarkPdf(doc, pageWidth, 420);

  // Top Obsidian Black & AivraSol Orange Brand Bar
  doc.rect(0, 0, pageWidth * 0.72, 8).fill("#0C0E12");
  doc.rect(pageWidth * 0.72, 0, pageWidth * 0.28, 8).fill("#EA580C");

  // Left Header: Real Modern AivraSol | POS Logo Lockup
  drawAivraSolPosLockupPdf(doc, margin, 36, 120);
  doc
    .fillColor("#64748B")
    .font("Helvetica-Bold")
    .fontSize(7.2)
    .text("OFFICIAL DIGITAL VOUCHER", margin, 66);

  // Right Header: Voucher Title & Meta
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(12.5)
    .text(headerMeta.title, margin, 25, {
      align: "right",
      width: contentWidth,
    });
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8.5)
    .text(headerMeta.subtitle, margin, 42, {
      align: "right",
      width: contentWidth,
    });

  const voucherNo =
    voucher.voucher_number || voucher.invoice_number || voucher.id;
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text(`Voucher #: ${voucherNo}`, margin, 58, {
      align: "right",
      width: contentWidth,
    });
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8.5)
    .text(`Issued: ${fmtDateTime(voucher.issued_at)}`, margin, 72, {
      align: "right",
      width: contentWidth,
    });

  // Payment Status Badge
  const st = statusDisplay(voucher.status);
  const badgeWidth = 145;
  const badgeX = pageWidth - margin - badgeWidth;
  doc.roundedRect(badgeX, 88, badgeWidth, 18, 4).fill(st.bg);
  doc
    .fillColor(st.fg)
    .font("Helvetica-Bold")
    .fontSize(8)
    .text(st.label, badgeX, 93, { width: badgeWidth, align: "center" });

  // Divider
  let y = 114;
  doc
    .moveTo(margin, y)
    .lineTo(pageWidth - margin, y)
    .strokeColor("#E2E8F0")
    .lineWidth(1)
    .stroke();

  y += 10;

  // Two-column Issuer vs License Holder box (ultra-light fill so full-page watermark stays clear)
  const colWidth = (contentWidth - 16) / 2;
  doc.save();
  doc.fillOpacity(0.18);
  doc.roundedRect(margin, y, colWidth, 78, 6).fill("#F8FAFC");
  doc.roundedRect(margin + colWidth + 16, y, colWidth, 78, 6).fill("#F8FAFC");
  doc.restore();
  doc.roundedRect(margin, y, colWidth, 78, 6).strokeColor("#E2E8F0").lineWidth(0.75).stroke();
  doc
    .roundedRect(margin + colWidth + 16, y, colWidth, 78, 6)
    .strokeColor("#E2E8F0")
    .lineWidth(0.75)
    .stroke();

  // Issuer
  doc
    .fillColor("#EA580C")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("ISSUED BY (PROVIDER)", margin + 12, y + 9);
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text(formatVoucherProviderName(voucher.seller_snapshot?.name), margin + 12, y + 22);
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(8.2)
    .text(
      `Email: ${voucher.seller_snapshot?.email || "support@aivrasol.com"}`,
      margin + 12,
      y + 37
    )
    .text(
      `Website: ${voucher.seller_snapshot?.website || "www.aivrasol.com"}`,
      margin + 12,
      y + 49
    )
    .text(
      `Location: ${voucher.seller_snapshot?.address || "Pakistan"}`,
      margin + 12,
      y + 61
    );

  // Pharmacy / License Holder
  const rightX = margin + colWidth + 28;
  doc
    .fillColor("#EA580C")
    .font("Helvetica-Bold")
    .fontSize(8)
    .text("PHARMACY / LICENSE HOLDER", rightX, y + 9);
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text(voucher.client_snapshot?.name || "Pharmacy Client", rightX, y + 22);
  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(8.2)
    .text(
      `Owner / Contact: ${voucher.client_snapshot?.contact_name || "—"}`,
      rightX,
      y + 37
    )
    .text(
      `Phone / Email: ${
        [voucher.client_snapshot?.phone, voucher.client_snapshot?.email]
          .filter(Boolean)
          .join(" • ") || "—"
      }`,
      rightX,
      y + 49,
      { width: colWidth - 20 }
    )
    .text(
      `Tenant ID: ${voucher.client_snapshot?.id || voucher.client_id || "—"}`,
      rightX,
      y + 61
    );

  y += 88;

  // Section: Subscription & License Details
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("SUBSCRIPTION & LICENSE ENTITLEMENT DETAILS", margin, y);
  y += 13;

  doc.roundedRect(margin, y, contentWidth, 78, 6).strokeColor("#E2E8F0").lineWidth(0.75).stroke();

  const lic = voucher.license_snapshot || {};
  const per = voucher.period_snapshot || {};

  const drawGridPair = (
    label1: string,
    val1: string,
    label2: string,
    val2: string,
    rowY: number
  ) => {
    doc
      .fillColor("#64748B")
      .font("Helvetica")
      .fontSize(8.2)
      .text(label1, margin + 12, rowY);
    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(8.2)
      .text(val1, margin + 108, rowY, { width: colWidth - 102 });

    doc
      .fillColor("#64748B")
      .font("Helvetica")
      .fontSize(8.2)
      .text(label2, margin + colWidth + 16, rowY);
    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(8.2)
      .text(val2, margin + colWidth + 118, rowY, { width: colWidth - 110 });
  };

  const effectiveExpiry = per.new_expiry || voucher.new_expiry;
  const expiryDisplay = per.is_lifetime || (setup?.setup_type === "lifetime" && !effectiveExpiry)
    ? "Lifetime / Never"
    : effectiveExpiry
    ? fmtDate(effectiveExpiry)
    : "Open / No Expiry";

  const nextPaymentDisplay =
    setup?.setup_type === "lifetime" && !setup?.recurring_enabled
      ? "None (Lifetime Settled)"
      : setup?.recurring_enabled === false
      ? "None (One-Time Setup)"
      : setup?.next_payment_date
      ? fmtDate(setup.next_payment_date)
      : per.is_lifetime
      ? "Lifetime / Never"
      : effectiveExpiry
      ? fmtDate(effectiveExpiry)
      : "Per Billing Cycle";

  drawGridPair(
    "Product:",
    lic.product_name || "AivraSol Pharmacy POS",
    "License Expiry:",
    expiryDisplay,
    y + 9
  );
  drawGridPair(
    "License Key:",
    lic.license_key_masked || lic.license_key || "—",
    "Next Payment Date:",
    nextPaymentDisplay,
    y + 25
  );
  drawGridPair(
    "Billing Plan:",
    formatRecurringPlanSummary(voucher),
    headerMeta.isActivation ? "Activation Mode:" : "Extension Duration:",
    per.extension_duration_label || "Standard Cycle",
    y + 41
  );
  drawGridPair(
    "Allowed Terminals:",
    `${lic.allowed_seats || 1} POS Seat(s)`,
    "License Status:",
    lic.status_after_renewal || "Active",
    y + 57
  );

  y += 88;

  // Section: Financial Breakdown
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("FINANCIAL BREAKDOWN", margin, y);
  y += 13;

  const fin = voucher.financial_snapshot || {
    installation_charge: 0,
    lifetime_charge: 0,
    plan_charge: voucher.subtotal || 0,
    usage_invoice_count: 0,
    usage_rate: 0,
    invoice_overage_charge: 0,
    arrears_included: 0,
    subtotal: voucher.subtotal || 0,
    discount: voucher.discount || 0,
    tax: voucher.tax || 0,
    total_payable: voucher.total_due || 0,
    amount_paid: voucher.amount_paid || 0,
    remaining_balance: voucher.balance || 0,
  };

  // Table Header (light translucent bar with emerald accent line so full-page watermark flows through)
  doc.save();
  doc.fillOpacity(0.28);
  doc.rect(margin, y, contentWidth, 19).fill("#F1F5F9");
  doc.restore();
  doc
    .moveTo(margin, y)
    .lineTo(pageWidth - margin, y)
    .strokeColor("#CBD5E1")
    .lineWidth(0.75)
    .stroke();
  doc
    .moveTo(margin, y + 19)
    .lineTo(pageWidth - margin, y + 19)
    .strokeColor("#EA580C")
    .lineWidth(1.5)
    .stroke();
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(8.2)
    .text("DESCRIPTION", margin + 12, y + 5.5)
    .text("AMOUNT", margin, y + 5.5, {
      align: "right",
      width: contentWidth - 12,
    });
  y += 19;

  const rowH = includeTerms ? 17.5 : 20;
  const drawFinRow = (
    desc: string,
    amt: string,
    bold = false,
    highlightBg?: string,
    textColor = "#0F172A"
  ) => {
    if (highlightBg) {
      doc.save();
      doc.fillOpacity(0.24);
      doc.rect(margin, y, contentWidth, rowH).fill(highlightBg);
      doc.restore();
    }
    doc
      .fillColor(textColor)
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.5)
      .text(desc, margin + 12, y + (rowH - 9) / 2)
      .text(amt, margin, y + (rowH - 9) / 2, {
        align: "right",
        width: contentWidth - 12,
      });
    doc
      .moveTo(margin, y + rowH)
      .lineTo(pageWidth - margin, y + rowH)
      .strokeColor("#E2E8F0")
      .lineWidth(0.5)
      .stroke();
    y += rowH;
  };

  const installCharge = Number(fin.installation_charge || 0);
  const lifetimeCharge = Number(fin.lifetime_charge || 0);

  if (installCharge > 0) {
    drawFinRow(
      "POS Software Installation, Demonstration & Setup Charges",
      fmtMoney(currency, installCharge)
    );
  }
  if (lifetimeCharge > 0) {
    drawFinRow(
      "AivraSol POS Lifetime License Settlement",
      fmtMoney(currency, lifetimeCharge)
    );
  }

  if (setup?.recurring_enabled) {
    const recLabel =
      setup.recurring_model === "per_invoice"
        ? `Recurring Schedule: Pay Per Invoice (${fmtMoney(currency, setup.recurring_rate_per_invoice || 0)}/invoice)`
        : `Recurring Schedule: Fixed ${setup.recurring_cycle === "yearly" ? "Yearly" : "Monthly"} (${fmtMoney(currency, setup.recurring_amount || 0)}/${setup.recurring_cycle === "yearly" ? "yr" : "mo"} · Next due ${nextPaymentDisplay})`;
    if (headerMeta.isActivation && Number(fin.plan_charge || 0) === 0) {
      drawFinRow(
        recLabel,
        setup.recurring_model === "per_invoice"
          ? `${fmtMoney(currency, setup.recurring_rate_per_invoice || 0)} / inv`
          : `${fmtMoney(currency, setup.recurring_amount || 0)} / ${setup.recurring_cycle === "yearly" ? "yr" : "mo"}`
      );
    } else if (Number(fin.plan_charge || 0) > 0) {
      drawFinRow(
        `Subscription Plan Charge (${lic.plan_label || "Standard Cycle"})`,
        fmtMoney(currency, fin.plan_charge || 0)
      );
    }
  } else if (!setup && lic.billing_model === "per_invoice") {
    drawFinRow(
      `Metered POS Invoice Usage (${fin.usage_invoice_count || 0} invoices @ ${fmtMoney(
        currency,
        fin.usage_rate || 0
      )}/invoice)`,
      fmtMoney(currency, fin.invoice_overage_charge || fin.subtotal || 0)
    );
  } else if (!setup && (Number(fin.plan_charge || 0) > 0 || (installCharge === 0 && lifetimeCharge === 0))) {
    drawFinRow(
      `Subscription Plan Charge (${lic.plan_label || "Standard Cycle"})`,
      fmtMoney(currency, fin.plan_charge || 0)
    );
  }

  if (Number(fin.arrears_included || 0) > 0) {
    drawFinRow(
      "Previous Unpaid Arrears / Balance Included",
      fmtMoney(currency, fin.arrears_included)
    );
  }

  drawFinRow("Subtotal", fmtMoney(currency, fin.subtotal ?? voucher.subtotal ?? 0));

  if (Number(fin.discount || 0) > 0) {
    drawFinRow("Discount / Waiver", `- ${fmtMoney(currency, fin.discount)}`);
  }
  if (Number(fin.tax || 0) > 0) {
    drawFinRow("Tax", fmtMoney(currency, fin.tax));
  }

  drawFinRow(
    "Total Payable",
    fmtMoney(currency, fin.total_payable ?? voucher.total_due ?? 0),
    true,
    "#F8FAFC"
  );
  drawFinRow(
    "Amount Paid",
    fmtMoney(currency, fin.amount_paid ?? voucher.amount_paid ?? 0),
    true,
    "#FFF7ED",
    "#C2410C"
  );
  drawFinRow(
    "Remaining Balance",
    fmtMoney(currency, fin.remaining_balance ?? voucher.balance ?? 0),
    true,
    Number(fin.remaining_balance ?? voucher.balance ?? 0) > 0
      ? "#FEF2E2"
      : "#F8FAFC",
    Number(fin.remaining_balance ?? voucher.balance ?? 0) > 0
      ? "#DC2626"
      : "#0F172A"
  );

  y += 10;

  // Section: Payment & Processing Details
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .text("PAYMENT & SETTLEMENT RECORD", margin, y);
  y += 12;

  const pay = voucher.payment_snapshot || {};
  doc.save();
  doc.fillOpacity(0.18);
  doc.roundedRect(margin, y, contentWidth, 60, 6).fill("#F8FAFC");
  doc.restore();
  doc.roundedRect(margin, y, contentWidth, 60, 6).strokeColor("#E2E8F0").lineWidth(0.75).stroke();

  drawGridPair(
    "Payment Method:",
    pay.payment_method || voucher.payment_method || "—",
    "Payment Date:",
    pay.paid_at ? fmtDateTime(pay.paid_at) : "No Payment Recorded",
    y + 9
  );
  drawGridPair(
    "Reference / Tx ID:",
    pay.transaction_reference || voucher.payment_reference || "—",
    "Processed By:",
    pay.processed_by || "Super Admin",
    y + 25
  );
  drawGridPair(
    "Remarks / Notes:",
    (pay.notes || "—").slice(0, 50),
    "Verification Hash:",
    voucher.verification_hash || "—",
    y + 41
  );

  y += 68;

  // Optional Section: Respectful Satisfaction, Non-Refundable & Pricing Confidentiality Notice
  if (includeTerms) {
    doc.save();
    doc.fillOpacity(0.45);
    doc.roundedRect(margin, y, contentWidth, 74, 6).fill("#F8FAFC");
    doc.restore();
    doc
      .roundedRect(margin, y, contentWidth, 74, 6)
      .strokeColor("#CBD5E1")
      .lineWidth(0.85)
      .stroke();

    doc
      .fillColor("#0F172A")
      .font("Helvetica-Bold")
      .fontSize(7.8)
      .text(VOUCHER_TERMS_TITLE.toUpperCase(), margin + 10, y + 7);
    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(7.1)
      .text(VOUCHER_SATISFACTION_TERM, margin + 10, y + 19, {
        width: contentWidth - 20,
        lineGap: 1,
      });
    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(7.1)
      .text(VOUCHER_CONFIDENTIALITY_TERM, margin + 10, y + 45, {
        width: contentWidth - 20,
        lineGap: 1,
      });

    y += 82;
  }

  // Digital Verification & Handwritten Verified Signature Block
  const sigBlockY = Math.max(y + 4, 695);
  doc
    .fillColor("#EA580C")
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("DIGITAL VERIFICATION RECORD", margin, sigBlockY + 14);
  doc
    .fillColor("#334155")
    .font("Courier-Bold")
    .fontSize(8.5)
    .text(`Hash: ${voucher.verification_hash || voucherNo}`, margin, sigBlockY + 26);
  doc
    .fillColor("#64748B")
    .font("Helvetica")
    .fontSize(8)
    .text("support@aivrasol.com • www.aivrasol.com", margin, sigBlockY + 38);

  // Right-side Handwritten Verified Signature (Abdulrehman graphic stroke)
  const sigBoxWidth = 185;
  const sigBoxX = pageWidth - margin - sigBoxWidth;
  drawAbdulrehmanSignaturePdf(doc, sigBoxX + 4, sigBlockY - 6, 0.78);

  doc
    .moveTo(sigBoxX, sigBlockY + 38)
    .lineTo(sigBoxX + sigBoxWidth, sigBlockY + 38)
    .strokeColor("#334155")
    .lineWidth(1)
    .stroke();
  doc
    .fillColor("#0F172A")
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("Authorized & Verified Signature", sigBoxX, sigBlockY + 42, {
      width: sigBoxWidth,
      align: "center",
    });
  doc
    .fillColor("#EA580C")
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .text("AivraSolPOS Billing & Licensing Authority", sigBoxX, sigBlockY + 53, {
      width: sigBoxWidth,
      align: "center",
    });

  // Footer & Non-Banking Digital Receipt Disclaimer
  const footerY = 766;
  doc
    .roundedRect(margin, footerY, contentWidth, 28, 4)
    .fillAndStroke("#F8FAFC", "#CBD5E1");

  doc
    .fillColor("#475569")
    .font("Helvetica")
    .fontSize(7.5)
    .text(
      "Disclaimer: This payment voucher is a digital receipt issued by AivraSolPOS for subscription and license verification only and is not valid for banking, tax, or official financial institution purposes.",
      margin + 10,
      footerY + 7,
      { align: "center", width: contentWidth - 20 }
    );

  doc.end();
  return pdfPromise;
}
