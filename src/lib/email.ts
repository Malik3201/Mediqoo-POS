import nodemailer from "nodemailer";

const LOGO_URL = "https://plain-eeur-prod-public.komododecks.com/202608/27/GmrnozHZRElvE1sywOKi/image.png";

// Create a transporter using environment variables
const getTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp-relay.brevo.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: false, // true for 465, false for other ports
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

const FROM_EMAIL = process.env.SMTP_FROM || 'support@aivrasol.com';
const FROM_OBJECT = {
  name: "AivraSol Support",
  address: FROM_EMAIL,
};
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@aivrasol.com";

/**
 * Base HTML Template wrapper for consistent styling
 */
const baseTemplate = (content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f7f6; margin: 0; padding: 40px 20px; color: #1e293b; }
    .container { max-width: 580px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01); }
    .header { background-color: #ffffff; padding: 28px 32px 20px; text-align: center; border-bottom: 1px solid #f1f5f9; border-top: 5px solid #EA580C; }
    .header img { max-height: 36px; display: inline-block; vertical-align: middle; }
    .content { padding: 36px 32px; font-size: 16px; line-height: 1.6; color: #334155; }
    .footer { background-color: #f8fafc; padding: 28px; text-align: center; color: #64748b; font-size: 13px; border-top: 1px solid #e2e8f0; }
    .footer p { margin: 8px 0; }
    h1 { color: #0f172a; font-size: 24px; font-weight: 700; margin-top: 0; margin-bottom: 24px; letter-spacing: -0.02em; }
    h2 { color: #EA580C; font-size: 20px; font-weight: 600; margin-top: 0; margin-bottom: 16px; }
    p { margin-top: 0; margin-bottom: 16px; }
    .btn { display: inline-block; background-color: #EA580C; color: #ffffff; padding: 12px 28px; text-decoration: none; border-radius: 8px; font-weight: 600; margin-top: 24px; transition: background-color 0.2s; }
    .quote { background-color: #FFF7ED; border-left: 4px solid #EA580C; padding: 20px; margin: 24px 0; border-radius: 0 8px 8px 0; font-style: italic; color: #475569; font-size: 15px; }
    strong { color: #0f172a; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <table style="margin:0 auto;border-collapse:collapse;">
        <tr>
          <td style="vertical-align:middle;"><img src="https://mediqoo.vercel.app/aivrasol-wordmark-orange.png" alt="AivraSol" style="height:24px;display:block;" /></td>
          <td style="vertical-align:middle;padding:0 9px;"><span style="display:inline-block;width:1.5px;height:20px;background:#D6D3D1;"></span></td>
          <td style="vertical-align:middle;font-size:21px;font-weight:800;color:#EA580C;letter-spacing:-0.03em;line-height:1;">POS</td>
        </tr>
      </table>
    </div>
    <div class="content">
      ${content}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} AivraSol POS. All rights reserved.</p>
      <p>This email was sent automatically. Please do not reply directly to this message.</p>
    </div>
  </div>
</body>
</html>
`;

/**
 * Send auto-reply to user who submitted feedback
 */
export async function sendUserAutoReply(name: string, email: string, type: "issue" | "suggestion") {
  const subject = type === "issue" 
    ? "We've received your issue report - AivraSol" 
    : "Thank you for your suggestion! - AivraSol";

  const content = type === "issue" 
    ? `
      <h1>Hello ${name},</h1>
      <p>Thank you for reaching out to us. We have received your bug/issue report.</p>
      <p>Our technical team is reviewing the details and will get back to you shortly if we need more information or once the issue is resolved.</p>
      <p>We appreciate your patience while we work on providing you the best experience possible with AivraSol POS.</p>
      <p>Best regards,<br>The AivraSol Team</p>
    `
    : `
      <h1>Hello ${name},</h1>
      <p>Thank you for sharing your suggestion with us!</p>
      <p>We're constantly looking for ways to improve AivraSol POS, and feedback from users like you is incredibly valuable. Our product team will review your idea for future updates.</p>
      <p>If we have any questions, we'll be sure to reach out. Thanks again for helping us build a better product.</p>
      <p>Best regards,<br>The AivraSol Team</p>
    `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: email,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send user auto-reply", err);
  }
}

/**
 * Send alert to Admin for new feedback
 */
export async function sendAdminAlert(name: string, email: string, type: "issue" | "suggestion", description: string) {
  const subject = `New ${type === "issue" ? "Issue" : "Suggestion"} from ${name}`;
  
  const content = `
    <h2>New Feedback Submitted</h2>
    <p><strong>User:</strong> ${name} (${email})</p>
    <p><strong>Type:</strong> ${type.toUpperCase()}</p>
    <div class="quote">
      ${description}
    </div>
    <p>Please log in to the admin panel to review the full details and take action.</p>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: ADMIN_EMAIL,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send admin alert", err);
  }
}

/**
 * Quick Action: Send status update to user
 */
export async function sendStatusUpdate(name: string, email: string, action: "analyzing" | "fixing" | "fixed") {
  let subject = "";
  let content = "";

  if (action === "analyzing") {
    subject = "Update: We are analyzing your report - AivraSol";
    content = `
      <h1>Hello ${name},</h1>
      <p>We wanted to give you a quick update regarding your recent report.</p>
      <p>Our engineering team is currently <strong>analyzing</strong> the details you provided. We are working hard to identify the root cause or evaluate your request.</p>
      <p>We will let you know as soon as we make progress.</p>
      <p>Best regards,<br>The AivraSol Team</p>
    `;
  } else if (action === "fixing") {
    subject = "Update: We're working on a fix - AivraSol";
    content = `
      <h1>Hello ${name},</h1>
      <p>Great news! Our engineering team is currently <strong>working on a fix</strong> for the issue you reported.</p>
      <p>We are actively developing and testing the solution. You'll receive another notification once the fix is deployed in our next update.</p>
      <p>Thank you for your patience and for helping us improve.</p>
      <p>Best regards,<br>The AivraSol Team</p>
    `;
  } else if (action === "fixed") {
    subject = "Resolved: Your reported issue is fixed! - AivraSol";
    content = `
      <h1>Hello ${name},</h1>
      <p>We are happy to inform you that the issue you reported has been <strong>fixed</strong>!</p>
      <p>The solution is included in our latest release. Please ensure your POS application is updated to the latest version to apply the fix.</p>
      <p>If you still experience any problems, please don't hesitate to reach out again.</p>
      <p>Best regards,<br>The AivraSol Team</p>
    `;
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: email,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send status update", err);
    throw err;
  }
}

/**
 * Custom Message from Admin
 */
export async function sendCustomMessage(name: string, email: string, customMessage: string) {
  const subject = "Message regarding your feedback - AivraSol";
  
  // Convert newlines to <br> for HTML email
  const formattedMessage = customMessage.replace(/\n/g, "<br>");
  
  const content = `
    <h1>Hello ${name},</h1>
    <p>We are reaching out regarding the feedback you recently submitted to AivraSol.</p>
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 6px; margin: 20px 0; color: #334155;">
      ${formattedMessage}
    </div>
    <p>Best regards,<br>The AivraSol Team</p>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: email,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send custom message", err);
    throw err;
  }
}

/**
 * Send portal invite email to a pharmacy owner/manager.
 * The raw token is included in the link — only the hash is stored in DB.
 *
 * @param name - portal user's name
 * @param email - portal user's email
 * @param clientName - pharmacy/business name
 * @param inviteUrl - full URL including raw token, e.g. https://mediqoo.vercel.app/portal/accept-invite?token=abc123
 * @param expiresInDays - token validity in days (display only)
 */
export async function sendPortalInvite(
  name: string,
  email: string,
  clientName: string,
  inviteUrl: string,
  expiresInDays: number = 7
) {
  const subject = `You're invited to ${clientName} Owner Portal — AivraSol`;

  const content = `
    <h1>Welcome to AivraSol Owner Portal</h1>
    <p>Hello <strong>${name}</strong>,</p>
    <p>You have been invited to access the <strong>${clientName}</strong> owner portal on AivraSol.</p>
    <p>The portal gives you real-time visibility into your pharmacy's sales, inventory, and financial performance.</p>
    <p>To get started, click the button below to set your password and activate your account:</p>
    <div style="text-align: center; margin: 32px 0;">
      <a href="${inviteUrl}" class="btn" style="display: inline-block; background-color: #EA580C; color: #ffffff; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 16px;">
        Set Password &amp; Activate Account
      </a>
    </div>
    <div class="quote">
      This invitation link expires in <strong>${expiresInDays} days</strong> and can only be used once.
    </div>
    <p>If you did not expect this invitation, please ignore this email. If you have questions, contact your AivraSol administrator.</p>
    <p style="margin-top: 32px;">Best regards,<br><strong>The AivraSol Team</strong></p>
    <p style="font-size: 13px; color: #64748b; margin-top: 16px;">
      If the button above doesn't work, copy and paste this link into your browser:<br>
      <a href="${inviteUrl}" style="color: #EA580C; word-break: break-all;">${inviteUrl}</a>
    </p>
  `;

  const transporter = getTransporter();
  await transporter.sendMail({
    from: FROM_OBJECT,
    to: email,
    subject,
    html: baseTemplate(content),
  });
}

/**
 * Send renewal reminder to Admin.
 */
export async function sendAdminRenewalReminder(
  clientName: string,
  licenseKey: string,
  feeAmount: number,
  currency: string,
  expiryDate: Date
) {
  const subject = `Renewal Due: ${clientName} - AivraSol`;
  const content = `
    <h2>License Renewal Reminder</h2>
    <p>The license for <strong>${clientName}</strong> is approaching its renewal date.</p>
    <ul>
      <li><strong>License Key:</strong> ${licenseKey.substring(0, 16)}...</li>
      <li><strong>Renewal Fee:</strong> ${currency} ${feeAmount}</li>
      <li><strong>Expiry Date:</strong> ${expiryDate.toLocaleDateString()}</li>
    </ul>
    <p>Please coordinate with the client to collect the payment and record it in the admin panel to avoid service interruption.</p>
  `;

  try {
    const transporter = getTransporter();
    const recipient = process.env.RENEWAL_ADMIN_EMAIL || ADMIN_EMAIL;
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: recipient,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send admin renewal reminder", err);
  }
}

/**
 * Send renewal reminder to Client.
 */
export async function sendClientRenewalReminder(
  contactName: string,
  contactEmail: string,
  clientName: string,
  feeAmount: number,
  currency: string,
  expiryDate: Date
) {
  const subject = `Your AivraSol License Renewal is Due`;
  const content = `
    <h1>Hello ${contactName || clientName},</h1>
    <p>This is a friendly reminder that your AivraSol POS subscription for <strong>${clientName}</strong> is due for renewal soon.</p>
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 6px; margin: 20px 0; color: #334155;">
      <p><strong>Renewal Amount:</strong> ${currency} ${feeAmount}</p>
      <p><strong>Due Date:</strong> ${expiryDate.toLocaleDateString()}</p>
    </div>
    <p>To ensure uninterrupted service for your POS terminals, please arrange payment before the due date. Contact our support team if you have any questions or need payment instructions.</p>
    <p>Best regards,<br>The AivraSol Team</p>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: contactEmail,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send client renewal reminder", err);
    throw err;
  }
}

/**
 * Send payment confirmation and new expiry to Client.
 */
export async function sendClientPaymentConfirmation(
  contactName: string,
  contactEmail: string,
  clientName: string,
  amountPaid: number,
  currency: string,
  newExpiryDate: Date
) {
  const subject = `Payment Confirmation - AivraSol`;
  const content = `
    <h1>Hello ${contactName || clientName},</h1>
    <p>Thank you! We have successfully received your payment for the AivraSol POS subscription.</p>
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 6px; margin: 20px 0; color: #334155;">
      <p><strong>Amount Paid:</strong> ${currency} ${amountPaid}</p>
      <p><strong>New Expiry Date:</strong> ${newExpiryDate.toLocaleDateString()}</p>
    </div>
    <p>Your POS terminals will automatically synchronize this updated subscription within the next few hours.</p>
    <p>Best regards,<br>The AivraSol Team</p>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: contactEmail,
      subject,
      html: baseTemplate(content),
    });
  } catch (err) {
    console.error("Failed to send client payment confirmation", err);
    throw err;
  }
}

/**
 * Generate a PDF Payment Receipt and send it.
 * This is used for all payments (both Payment Only and Payment+Renew).
 */
export async function sendPaymentReceipt(paymentId: string) {
  // Dynamically import mongoose models to avoid circular dependencies
  const LicensePayment = (await import("@/models/LicensePayment")).default;
  const License = (await import("@/models/License")).default;
  const PDFDocument = (await import("pdfkit")).default;

  const payment = await LicensePayment.findById(paymentId).lean();
  if (!payment) throw new Error("Payment not found");

  const license = await License.findOne({ id: payment.license_id }).lean();
  if (!license) throw new Error("License not found");

  const clientName = license.client_snapshot?.name || "Client";
  const contactName = license.client_snapshot?.contact_name || "";
  const contactEmail = license.client_snapshot?.email || "";
  const phone = license.client_snapshot?.phone || "";

  // Generate PDF
  const doc = new PDFDocument({ margin: 50, size: "A4" });
  const chunks: Buffer[] = [];
  
  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // --- PDF Layout (Professional SaaS Receipt) ---
  // Header
  doc.fillColor("#EA580C").fontSize(26).text("AivraSolPOS", { align: "left" });
  doc.fillColor("#64748B").fontSize(10).text("Pharmacy POS", { align: "left" });
  
  doc.moveUp(2);
  doc.fillColor("#0F172A").fontSize(20).text("Payment Receipt", { align: "right" });
  doc.fillColor("#64748B").fontSize(10).text(`Receipt No: ${payment.receipt_number || payment.id}`, { align: "right" });
  doc.text(`Payment Date: ${new Date(payment.paid_at).toLocaleDateString()}`, { align: "right" });
  
  doc.moveDown(3);

  // Billed To
  doc.fillColor("#0F172A").fontSize(12).text("BILLED TO", { underline: true });
  doc.fontSize(10).fillColor("#334155");
  doc.text(clientName);
  if (contactName) doc.text(`Owner: ${contactName}`);
  if (phone) doc.text(`Phone: ${phone}`);
  if (contactEmail) doc.text(`Email: ${contactEmail}`);
  
  doc.moveDown(2);

  // Subscription Details
  const isPerInvoice = license.billing?.model === "per_invoice";
  doc.fillColor("#0F172A").fontSize(12).text("SUBSCRIPTION", { underline: true });
  doc.fontSize(10).fillColor("#334155");
  doc.text(`Plan: ${isPerInvoice ? "Pay Per Invoice" : "Fixed Subscription"}`);
  if (isPerInvoice && payment.rate_snapshot) {
    doc.text(`Rate: ${payment.currency} ${payment.rate_snapshot} / invoice`);
  }
  
  doc.moveDown(2);

  // Billing Summary
  doc.fillColor("#0F172A").fontSize(12).text("BILLING SUMMARY", { underline: true });
  doc.fontSize(10).fillColor("#334155");
  if (isPerInvoice) {
    doc.text(`Billable Invoices (Snapshot): ${payment.usage_count_snapshot || 0}`);
    doc.text(`Usage Charges (Snapshot): ${payment.currency} ${payment.usage_amount_snapshot || 0}`);
  }
  doc.text(`Previous Outstanding: ${payment.currency} ${payment.outstanding_before || 0}`);
  doc.fillColor("#EA580C").text(`Amount Paid: ${payment.currency} ${payment.amount_paid}`);
  doc.fillColor("#334155").text(`Outstanding After Payment: ${payment.currency} ${payment.outstanding_after || 0}`);
  
  doc.moveDown(2);

  // Payment Details
  doc.fillColor("#0F172A").fontSize(12).text("PAYMENT DETAILS", { underline: true });
  doc.fontSize(10).fillColor("#334155");
  doc.text(`Method: ${payment.payment_method || "N/A"}`);
  if (payment.payment_reference) doc.text(`Reference: ${payment.payment_reference}`);
  if (payment.recorded_by) doc.text(`Recorded By: ${payment.recorded_by}`);

  doc.moveDown(2);

  // License Info
  doc.fillColor("#0F172A").fontSize(12).text("LICENSE INFORMATION", { underline: true });
  doc.fontSize(10).fillColor("#334155");
  if (payment.action === "payment_only") {
    doc.text(`Current Expiry: ${new Date(license.expires_at).toLocaleDateString()}`);
    doc.fillColor("#64748B").text("License expiry is unchanged by this payment.");
  } else {
    doc.text(`Renewed Until: ${new Date(license.expires_at).toLocaleDateString()}`);
  }

  // Footer
  doc.moveDown(4);
  doc.fillColor("#64748B").fontSize(9).text("Thank you for choosing AivraSol.", { align: "center" });
  doc.text("support@aivrasol.com | www.aivrasol.com", { align: "center" });

  doc.end();

  const pdfBuffer = await pdfPromise;

  // Now send the email
  const subject = `AivraSol Payment Receipt - ${payment.currency} ${payment.amount_paid} Received`;
  const content = `
    <h1>Hello ${contactName || clientName},</h1>
    <p>We have successfully received your payment for the AivraSol POS subscription.</p>
    <div style="background-color: #f8fafc; padding: 16px; border-radius: 6px; margin: 20px 0; color: #334155;">
      <p><strong>Amount Paid:</strong> ${payment.currency} ${payment.amount_paid}</p>
      <p><strong>Payment Date:</strong> ${new Date(payment.paid_at).toLocaleDateString()}</p>
      <p><strong>Current Outstanding:</strong> ${payment.currency} ${payment.outstanding_after || 0}</p>
    </div>
    <p>Please find your detailed professional PDF receipt attached to this email.</p>
    <p>Best regards,<br>The AivraSol Team</p>
  `;

  if (!contactEmail) {
    console.warn(`Cannot email receipt for payment ${payment.id}, no client email.`);
    return;
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: contactEmail,
      subject,
      html: baseTemplate(content),
      attachments: [
        {
          filename: `AivraSol-Receipt-${payment.receipt_number || payment.id}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf"
        }
      ]
    });

    // Update status safely
    await LicensePayment.updateOne(
      { _id: payment._id }, 
      { $set: { email_status: "sent", email_sent_at: new Date() } }
    );
  } catch (err: any) {
    console.error("Failed to send client payment receipt", err);
    await LicensePayment.updateOne(
      { _id: payment._id }, 
      { $set: { email_status: "failed", email_error: err.message?.substring(0, 200) } }
    );
    throw err;
  }
}

/**
 * Sends the official AivraSol A4 PDF Voucher (Installation / Lifetime / Renewal)
 * directly to the pharmacy client's email and records delivery status.
 */
export async function sendVoucherEmail(
  voucherIdentifier: string,
  options?: { recipientEmail?: string }
): Promise<{ sent: boolean; email?: string; reason?: string; error?: string }> {
  const LicenseRenewalInvoice = (await import("@/models/LicenseRenewalInvoice")).default;
  const LicensePayment = (await import("@/models/LicensePayment")).default;
  const Client = (await import("@/models/Client")).default;
  const { resolveOrHydrateVoucher } = await import("@/lib/renewal-voucher");
  const { generateRenewalVoucherPdfBuffer } = await import("@/lib/renewal-voucher-pdf");
  const {
    getVoucherHeaderMeta,
    hasAcceptanceTerms,
    formatRecurringPlanSummary,
    VOUCHER_SATISFACTION_TERM,
    VOUCHER_CONFIDENTIALITY_TERM,
  } = await import("@/lib/voucher-presentation");

  const voucher = await resolveOrHydrateVoucher(voucherIdentifier);
  if (!voucher) {
    return { sent: false, reason: "voucher_not_found" };
  }

  let recipientEmail =
    options?.recipientEmail?.trim() ||
    voucher.client_snapshot?.email?.trim() ||
    "";

  if (!recipientEmail && voucher.client_id) {
    const clientDoc: any = await Client.findOne({ id: voucher.client_id }).lean();
    recipientEmail = clientDoc?.contact_email?.trim() || "";
  }

  const persistStatus = async (status: "sent" | "failed" | "skipped", errMsg?: string) => {
    const update: any = {
      $set: {
        email_status: status,
        ...(status === "sent" ? { email_sent_at: new Date(), email_last_error: null } : {}),
        ...(errMsg ? { email_last_error: errMsg.slice(0, 250) } : {}),
      },
      ...(status !== "skipped" ? { $inc: { email_attempt_count: 1 } } : {}),
    };
    if (voucher._id) {
      await LicenseRenewalInvoice.updateOne({ _id: voucher._id }, update);
    } else if (voucher.id) {
      await LicenseRenewalInvoice.updateOne({ id: voucher.id }, update);
    }
    if (voucher.payment_id && status !== "skipped") {
      await LicensePayment.updateOne(
        { id: voucher.payment_id },
        {
          $set: {
            email_status: status === "sent" ? "sent" : "failed",
            ...(status === "sent" ? { email_sent_at: new Date() } : {}),
            ...(errMsg ? { email_error: errMsg.slice(0, 200) } : {}),
          },
        }
      );
    }
  };

  if (!recipientEmail) {
    await persistStatus("skipped", "No client email address on file");
    return { sent: false, reason: "no_client_email" };
  }

  try {
    const pdfBuffer = await generateRenewalVoucherPdfBuffer(voucher);
    const voucherNo = voucher.voucher_number || voucher.invoice_number || voucher.id;
    const headerMeta = getVoucherHeaderMeta(voucher);
    const currency = voucher.financial_snapshot?.currency || voucher.currency || "PKR";
    const fin = voucher.financial_snapshot || {};
    const setup = voucher.setup_snapshot || {};
    const clientName = voucher.client_snapshot?.name || "Pharmacy Client";
    const contactName = voucher.client_snapshot?.contact_name || clientName;

    const totalPayable = Number(fin.total_payable ?? voucher.total_due ?? 0);
    const amountPaid = Number(fin.amount_paid ?? voucher.amount_paid ?? 0);
    const balance = Number(fin.remaining_balance ?? voucher.balance ?? 0);

    const fmtDateNice = (d: any) => {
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
    };

    const nextPayDisplay = setup.setup_type === "lifetime" && !setup.recurring_enabled
      ? "Lifetime Settled — No Recurring Payments"
      : setup.recurring_enabled === false
      ? "Not Applicable (One-Time Setup Only)"
      : setup.next_payment_date
      ? fmtDateNice(setup.next_payment_date)
      : voucher.period_snapshot?.is_lifetime
      ? "Lifetime / Never"
      : fmtDateNice(voucher.period_snapshot?.new_expiry || voucher.new_expiry);

    const rowsHtml: string[] = [];
    if (Number(fin.installation_charge || 0) > 0) {
      rowsHtml.push(
        `<p><strong>Installation Charges:</strong> ${escapeEmailHtml(currency)} ${formatEmailPkr(fin.installation_charge)}</p>`
      );
    }
    if (Number(fin.lifetime_charge || 0) > 0) {
      rowsHtml.push(
        `<p><strong>Lifetime License Settlement:</strong> ${escapeEmailHtml(currency)} ${formatEmailPkr(fin.lifetime_charge)}</p>`
      );
    }
    if (setup.recurring_enabled) {
      rowsHtml.push(
        `<p><strong>Recurring Plan:</strong> ${escapeEmailHtml(formatRecurringPlanSummary(voucher))}</p>`
      );
    }
    rowsHtml.push(`<p><strong>Total Payable:</strong> ${escapeEmailHtml(currency)} ${formatEmailPkr(totalPayable)}</p>`);
    rowsHtml.push(`<p style="color:#EA580C;"><strong>Amount Paid:</strong> ${escapeEmailHtml(currency)} ${formatEmailPkr(amountPaid)}</p>`);
    if (balance > 0) {
      rowsHtml.push(`<p style="color:#DC2626;"><strong>Remaining Balance:</strong> ${escapeEmailHtml(currency)} ${formatEmailPkr(balance)}</p>`);
    }
    rowsHtml.push(`<p><strong>Next Payment Date:</strong> ${escapeEmailHtml(nextPayDisplay)}</p>`);

    const termsHtml = hasAcceptanceTerms(voucher)
      ? `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin:20px 0;font-size:12.5px;color:#475569;">
           <p style="margin:0 0 6px;font-weight:700;color:#0f172a;">Client Acknowledgment &amp; Pricing Confidentiality</p>
           <p style="margin:0 0 6px;">${escapeEmailHtml(VOUCHER_SATISFACTION_TERM)}</p>
           <p style="margin:0;">${escapeEmailHtml(VOUCHER_CONFIDENTIALITY_TERM)}</p>
         </div>`
      : "";

    const subject = `${headerMeta.title} — ${voucherNo}`;
    const content = `
      <h1>Hello ${escapeEmailHtml(contactName)},</h1>
      <p>Please find attached your official <strong>${escapeEmailHtml(headerMeta.title)}</strong> issued for <strong>${escapeEmailHtml(clientName)}</strong>.</p>
      <div style="background-color:#f8fafc;padding:18px;border-radius:8px;border-left:4px solid #EA580C;margin:20px 0;font-size:14px;">
        <p style="margin-top:0;"><strong>Voucher #:</strong> ${escapeEmailHtml(voucherNo)}</p>
        ${rowsHtml.join("\n")}
      </div>
      ${termsHtml}
      <p>The signed official PDF voucher is attached to this email for your permanent records.</p>
      <p>Best regards,<br><strong>AivraSol Technologies Support</strong></p>
    `;

    const transporter = getTransporter();
    await transporter.sendMail({
      from: FROM_OBJECT,
      to: recipientEmail,
      subject,
      html: baseTemplate(content),
      attachments: [
        {
          filename: `AivraSol-Voucher-${voucherNo}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    await persistStatus("sent");
    return { sent: true, email: recipientEmail };
  } catch (err: any) {
    const errMsg = err?.message || "Failed to email voucher";
    await persistStatus("failed", errMsg);
    console.error("Failed to send voucher email:", err);
    return { sent: false, email: recipientEmail, error: errMsg };
  }
}

function escapeEmailHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatEmailPkr(val: unknown): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded)
    ? rounded.toLocaleString("en-US")
    : rounded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Send Customer Online Order Invoice Email + Attached 80mm POS PDF Receipt
 * Uses the existing server SMTP configuration (`getTransporter()`).
 */
export async function sendStorefrontOrderInvoiceEmail(params: {
  storefront: {
    pharmacy_name: string;
    slug: string;
    address_line?: string | null;
    city?: string | null;
    contact_phone?: string | null;
    contact_email?: string | null;
    drug_sale_license_no?: string | null;
    primary_color?: string | null;
    logo_url?: string | null;
    public_url?: string | null;
  };
  order: {
    order_number: string;
    pos_invoice_number?: string | null;
    created_at?: string | null;
    customer_name: string;
    customer_phone?: string | null;
    customer_email: string;
    fulfillment_type?: string | null;
    branch_name_snapshot?: string | null;
    delivery_address?: string | null;
    delivery_city?: string | null;
    delivery_instructions?: string | null;
    customer_notes?: string | null;
    payment_method?: string | null;
    payment_status?: string | null;
    subtotal_pkr?: number | null;
    discount_pkr?: number | null;
    delivery_fee_pkr?: number | null;
    total_pkr: number;
    applied_promo_code?: string | null;
    items?: Array<{
      product_name?: string | null;
      product_name_snapshot?: string | null;
      selling_unit_name?: string | null;
      unit_label_snapshot?: string | null;
      unit_label?: string | null;
      qty: number;
      unit_price_pkr?: number | null;
      line_total_pkr: number;
    }>;
  };
  pdfBuffer: Buffer;
}) {
  const { storefront, order, pdfBuffer } = params;
  const recipient = String(order.customer_email || "").trim();
  if (!recipient || !recipient.includes("@")) return { sent: false, reason: "invalid_email" };

  const brandColor =
    storefront.primary_color && /^#[0-9A-Fa-f]{6}$/.test(storefront.primary_color)
      ? storefront.primary_color
      : "#176B58";
  const pharmacyName = storefront.pharmacy_name || "Community Pharmacy";
  const isPickup = String(order.fulfillment_type || "").toLowerCase() === "pickup";
  const discountPkr = Math.max(0, Number(order.discount_pkr || 0));
  const deliveryFeePkr = Math.max(0, Number(order.delivery_fee_pkr || 0));
  const subtotalPkr = Number(order.subtotal_pkr || 0);
  const items = Array.isArray(order.items) ? order.items : [];

  const formattedDate = (() => {
    try {
      const d = order.created_at ? new Date(order.created_at) : new Date();
      return d.toLocaleString("en-GB", {
        timeZone: "Asia/Karachi",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch {
      return new Date().toUTCString();
    }
  })();

  const paymentLabel =
    order.payment_method === "cod"
      ? "Cash on Delivery (COD)"
      : order.payment_method === "counter_pay"
      ? "Pay at Pharmacy Counter"
      : "Bank Transfer / Raast";

  const itemRowsHtml = items
    .map((it) => {
      const name = escapeEmailHtml(
        it.product_name_snapshot || it.product_name || "Medicine Item"
      );
      const unit = escapeEmailHtml(
        it.selling_unit_name || it.unit_label_snapshot || it.unit_label || "Unit"
      );
      const qty = Math.max(1, Number(it.qty || 1));
      const rate =
        it.unit_price_pkr !== undefined && it.unit_price_pkr !== null
          ? Number(it.unit_price_pkr)
          : Number((Number(it.line_total_pkr || 0) / qty).toFixed(2));
      return `
        <tr>
          <td style="padding: 10px 8px; border-bottom: 1px solid #EEF3F0; font-size: 13px; color: #15283B;">
            <strong>${name}</strong>
            <div style="font-size: 11px; color: #64748B; margin-top: 2px;">Unit: ${unit}</div>
          </td>
          <td style="padding: 10px 6px; border-bottom: 1px solid #EEF3F0; font-size: 13px; color: #15283B; text-align: center;">
            ${qty}
          </td>
          <td style="padding: 10px 6px; border-bottom: 1px solid #EEF3F0; font-size: 13px; color: #475569; text-align: right;">
            PKR ${formatEmailPkr(rate)}
          </td>
          <td style="padding: 10px 8px; border-bottom: 1px solid #EEF3F0; font-size: 13px; font-weight: 600; color: #15283B; text-align: right;">
            PKR ${formatEmailPkr(it.line_total_pkr)}
          </td>
        </tr>
      `;
    })
    .join("");

  const logoHeaderHtml =
    storefront.logo_url && /^https?:\/\//i.test(storefront.logo_url)
      ? `<img src="${escapeEmailHtml(storefront.logo_url)}" alt="${escapeEmailHtml(pharmacyName)}" style="max-height: 54px; max-width: 140px; object-fit: contain; display: block; margin: 0 auto 10px;" />`
      : "";

  const html = `
  <!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /></head>
  <body style="margin: 0; padding: 28px 14px; background-color: #F4F7F6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #15283B;">
    <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #DCE7E2;">
      <div style="border-top: 5px solid ${brandColor}; padding: 26px 28px 20px; text-align: center; border-bottom: 1px solid #EEF3F0;">
        ${logoHeaderHtml}
        <div style="font-size: 20px; font-weight: 800; color: #15283B; letter-spacing: -0.01em;">
          ${escapeEmailHtml(pharmacyName)}
        </div>
        ${
          storefront.address_line || storefront.city
            ? `<div style="font-size: 12px; color: #64748B; margin-top: 4px;">${escapeEmailHtml([storefront.address_line, storefront.city].filter(Boolean).join(", "))}</div>`
            : ""
        }
        ${
          storefront.contact_phone
            ? `<div style="font-size: 12px; color: #475569; margin-top: 2px;">Tel: <strong>${escapeEmailHtml(storefront.contact_phone)}</strong></div>`
            : ""
        }
        <div style="display: inline-block; margin-top: 12px; padding: 4px 12px; border-radius: 999px; background: #EFF7F3; color: ${brandColor}; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase;">
          Official Online Order Invoice
        </div>
      </div>

      <div style="padding: 24px 28px;">
        <p style="margin: 0 0 14px; font-size: 14px; color: #334155;">
          Assalam-o-Alaikum <strong>${escapeEmailHtml(order.customer_name)}</strong>, thank you for ordering from <strong>${escapeEmailHtml(pharmacyName)}</strong>. Your 80mm thermal receipt PDF is attached to this email.
        </p>

        <div style="background: #F8FAF9; border: 1px solid #DCE7E2; border-radius: 12px; padding: 14px 16px; margin-bottom: 18px; font-size: 12.5px; line-height: 1.65;">
          <div><strong>Order Reference:</strong> <span style="font-family: monospace; font-size: 13.5px; font-weight: 700; color: ${brandColor};">${escapeEmailHtml(order.order_number)}</span></div>
          <div><strong>Date &amp; Time:</strong> ${escapeEmailHtml(formattedDate)}</div>
          <div><strong>Fulfillment:</strong> ${isPickup ? "Counter Pickup" : "Home Delivery"}</div>
          ${
            !isPickup && order.delivery_address
              ? `<div><strong>Delivery Address:</strong> ${escapeEmailHtml([order.delivery_address, order.delivery_city].filter(Boolean).join(", "))}</div>`
              : ""
          }
          <div><strong>Payment Method:</strong> ${escapeEmailHtml(paymentLabel)}</div>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
          <thead>
            <tr style="background: #15283B; color: #FFFFFF;">
              <th style="padding: 9px 8px; text-align: left; font-size: 11px; text-transform: uppercase;">Medicine &amp; Unit</th>
              <th style="padding: 9px 6px; text-align: center; font-size: 11px; text-transform: uppercase;">Qty</th>
              <th style="padding: 9px 6px; text-align: right; font-size: 11px; text-transform: uppercase;">Rate</th>
              <th style="padding: 9px 8px; text-align: right; font-size: 11px; text-transform: uppercase;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemRowsHtml}
          </tbody>
        </table>

        <div style="border-top: 1px dashed #CBD5E1; padding-top: 12px; font-size: 13px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #475569;">
            <span>Items Subtotal:</span>
            <strong style="float: right; color: #15283B;">PKR ${formatEmailPkr(subtotalPkr)}</strong>
          </div>
          ${
            discountPkr > 0
              ? `<div style="margin-bottom: 6px; color: ${brandColor}; font-weight: 700;">
                  <span>Promo Discount${order.applied_promo_code ? ` (${escapeEmailHtml(order.applied_promo_code)})` : ""}:</span>
                  <strong style="float: right;">- PKR ${formatEmailPkr(discountPkr)}</strong>
                </div>`
              : ""
          }
          <div style="margin-bottom: 10px; color: #475569;">
            <span>${isPickup ? "Counter Pickup:" : "Delivery Charges:"}</span>
            <strong style="float: right; color: #15283B;">${deliveryFeePkr === 0 ? "FREE" : `PKR ${formatEmailPkr(deliveryFeePkr)}`}</strong>
          </div>
          <div style="background: #EFF7F3; border: 1px solid ${brandColor}; border-radius: 10px; padding: 12px 14px; font-size: 15px; font-weight: 800; color: #15283B;">
            <span>Net Total Payable</span>
            <span style="float: right; color: ${brandColor};">PKR ${formatEmailPkr(order.total_pkr)}</span>
          </div>
        </div>

        ${
          storefront.public_url
            ? `<div style="text-align: center; margin-top: 22px;">
                <a href="${escapeEmailHtml(storefront.public_url)}" style="display: inline-block; background: ${brandColor}; color: #FFFFFF; text-decoration: none; padding: 11px 22px; border-radius: 10px; font-size: 13px; font-weight: 700;">
                  Track Order Online (${escapeEmailHtml(order.order_number)})
                </a>
              </div>`
            : ""
        }
      </div>

      <div style="background: #F8FAF9; border-top: 1px solid #EEF3F0; padding: 16px 24px; text-align: center; font-size: 11.5px; color: #64748B;">
        <div>Thank you for choosing <strong>${escapeEmailHtml(pharmacyName)}</strong> — Get well soon!</div>
        <div style="margin-top: 4px;">Powered by AivraSolPOS</div>
      </div>
    </div>
  </body>
  </html>
  `;

  const transporter = getTransporter();
  const safeOrderRef = String(order.order_number || "Order").replace(/[^A-Za-z0-9_-]/g, "");

  await transporter.sendMail({
    from: {
      name: `${pharmacyName} (via AivraSol)`,
      address: FROM_EMAIL,
    },
    replyTo: storefront.contact_email || undefined,
    to: recipient,
    subject: `Invoice ${order.order_number} — ${pharmacyName} (PKR ${formatEmailPkr(order.total_pkr)})`,
    html,
    attachments: [
      {
        filename: `Invoice-${safeOrderRef}-80mm.pdf`,
        content: pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });

  return { sent: true, recipient };
}

/**
 * Send Critical Fleet Diagnostics Alert Email to Admin with full pharmacy metadata,
 * exact error/stack/log tail, and AI Root-Cause Diagnosis + Fix Plan.
 */
export async function sendCriticalDiagnosticsAlertEmail(params: {
  to: string;
  pharmacyName: string;
  clientName?: string | null;
  clientPhone?: string | null;
  licenseKey: string;
  seatLabel: string;
  hostname?: string | null;
  appVersion: string;
  route?: string | null;
  category: string;
  riskCode?: string | null;
  severity: string;
  errorName: string;
  errorMessage: string;
  occurrenceCount: number;
  timestamp: Date | string;
  stackTrace?: string | null;
  exactLogTail?: string[] | null;
  aiDiagnosis?: {
    source?: string;
    model?: string | null;
    summary?: string;
    root_cause?: string;
    fix_mode?: string;
    fix_label?: string;
    steps?: string[];
    suspected_area?: string | null;
  } | null;
  logPullQueued?: boolean;
  isTest?: boolean;
}): Promise<{ sent: boolean; error?: string }> {
  const recipient = String(params.to || ADMIN_EMAIL).trim();
  if (!recipient || !recipient.includes("@")) {
    return { sent: false, error: "Invalid recipient email" };
  }

  const tsDate = params.timestamp instanceof Date ? params.timestamp : new Date(params.timestamp || Date.now());
  const pktTime = (() => {
    try {
      return tsDate.toLocaleString("en-GB", {
        timeZone: "Asia/Karachi",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    } catch {
      return tsDate.toISOString();
    }
  })();

  const appBase = (process.env.NEXT_PUBLIC_APP_URL || "https://mediqoo.vercel.app").replace(/\/+$/, "");
  const diagnosticsUrl = `${appBase}/infrastructure/fleet-diagnostics`;

  const riskBadge = params.riskCode ? params.riskCode.replace(/_/g, " ") : params.category.replace(/_/g, " ");
  const subjectPrefix = params.isTest ? "[TEST ALERT] " : "";
  const subject = `${subjectPrefix}🚨 CRITICAL: ${params.pharmacyName} (${params.seatLabel}) — ${params.errorName}`;

  const ai = params.aiDiagnosis;
  const fixModeColor =
    ai?.fix_mode === "development_fix"
      ? { bg: "#FEF2F2", border: "#DC2626", text: "#991B1B", label: "DEV FIX REQUIRED" }
      : ai?.fix_mode === "system_action"
        ? { bg: "#EFF6FF", border: "#2563EB", text: "#1E40AF", label: "SYSTEM FIXABLE" }
        : { bg: "#FFFBEB", border: "#D97706", text: "#92400E", label: "MANUAL CHECK" };

  const stepsHtml =
    ai?.steps && ai.steps.length > 0
      ? `<ol style="margin:8px 0 0;padding-left:20px;color:#1E293B;font-size:13.5px;line-height:1.55;">
          ${ai.steps.map((s) => `<li style="margin-bottom:5px;">${escapeEmailHtml(s)}</li>`).join("")}
        </ol>`
      : "";

  const aiBoxHtml = ai
    ? `
      <div style="margin:20px 0;border:1px solid ${fixModeColor.border};border-left:5px solid ${fixModeColor.border};background:${fixModeColor.bg};border-radius:8px;padding:16px 18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
          <span style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${fixModeColor.text};">
            ${params.aiDiagnosis?.source === "ai" ? "✨ AI DIAGNOSIS" : "🧠 SMART RULE DIAGNOSIS"} · ${fixModeColor.label}
          </span>
          ${ai.model ? `<span style="font-size:11px;color:#64748B;font-family:monospace;">${escapeEmailHtml(ai.model)}</span>` : ""}
        </div>
        <div style="font-size:15px;font-weight:700;color:#0F172A;margin-bottom:6px;">
          ${escapeEmailHtml(ai.summary || ai.fix_label || "Recommended Action")}
        </div>
        <p style="margin:0 0 8px;font-size:13.5px;color:#334155;line-height:1.55;">
          ${escapeEmailHtml(ai.root_cause || "")}
        </p>
        ${ai.suspected_area ? `<div style="font-size:12px;color:#475569;margin-bottom:6px;"><strong>Suspected Area:</strong> <code style="background:#FFFFFF;padding:1px 6px;border-radius:4px;border:1px solid #E2E8F0;">${escapeEmailHtml(ai.suspected_area)}</code></div>` : ""}
        ${stepsHtml}
      </div>
    `
    : "";

  const stackSnippet = params.stackTrace
    ? escapeEmailHtml(params.stackTrace.slice(0, 2200))
    : "";
  const logLines = Array.isArray(params.exactLogTail)
    ? params.exactLogTail.slice(-25).map((l) => escapeEmailHtml(String(l).slice(0, 400))).join("\n")
    : "";

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1E293B;">
  <div style="max-width:680px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 12px 32px rgba(15,23,42,0.08);">
    <div style="background:#0F172A;padding:20px 26px;border-top:5px solid #DC2626;">
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td>
            <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#F87171;">
              ${params.isTest ? "TEST NOTIFICATION · " : ""}AivraSol Fleet Diagnostics · CRITICAL ALERT
            </div>
            <div style="font-size:21px;font-weight:800;color:#FFFFFF;margin-top:4px;line-height:1.25;">
              ${escapeEmailHtml(params.pharmacyName)}
            </div>
            <div style="font-size:12.5px;color:#CBD5E1;margin-top:4px;">
              ${escapeEmailHtml(params.seatLabel)}${params.hostname ? ` · ${escapeEmailHtml(params.hostname)}` : ""} · v${escapeEmailHtml(params.appVersion)}
            </div>
          </td>
          <td style="text-align:right;vertical-align:top;">
            <span style="display:inline-block;background:#DC2626;color:#FFFFFF;font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;padding:5px 12px;border-radius:999px;">
              ${escapeEmailHtml(riskBadge)}
            </span>
          </td>
        </tr>
      </table>
    </div>

    <div style="padding:24px 26px;">
      <table style="width:100%;border-collapse:collapse;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;font-size:13px;margin-bottom:18px;">
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;width:34%;"><strong>Pharmacy</strong></td>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#0F172A;"><strong>${escapeEmailHtml(params.pharmacyName)}</strong></td>
        </tr>
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;"><strong>Client / Contact</strong></td>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#0F172A;">${escapeEmailHtml(params.clientName || "—")}${params.clientPhone ? ` · <span style="font-family:monospace;">${escapeEmailHtml(params.clientPhone)}</span>` : ""}</td>
        </tr>
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;"><strong>License Key</strong></td>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;font-family:monospace;color:#0F172A;">${escapeEmailHtml(params.licenseKey)}</td>
        </tr>
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;"><strong>Terminal / Route</strong></td>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#0F172A;">${escapeEmailHtml(params.seatLabel)} · Screen: <code>${escapeEmailHtml(params.route || "unknown")}</code></td>
        </tr>
        <tr>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#64748B;"><strong>Detected Time</strong></td>
          <td style="padding:9px 12px;border-bottom:1px solid #E2E8F0;color:#0F172A;">${escapeEmailHtml(pktTime)} PKT <span style="color:#64748B;font-size:11px;">(${escapeEmailHtml(tsDate.toISOString())})</span></td>
        </tr>
        <tr>
          <td style="padding:9px 12px;color:#64748B;"><strong>Occurrences / Full Logs</strong></td>
          <td style="padding:9px 12px;color:#0F172A;">${params.occurrenceCount}× ${params.logPullQueued ? " · <span style=\"color:#15803D;font-weight:700;\">Auto log pull queued ✓</span>" : ""}</td>
        </tr>
      </table>

      <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:13px 16px;margin-bottom:18px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#B91C1C;letter-spacing:0.05em;margin-bottom:4px;">Exact Error Message</div>
        <div style="font-family:Consolas,Monaco,monospace;font-size:12.5px;color:#7F1D1D;word-break:break-word;line-height:1.5;">
          <strong>${escapeEmailHtml(params.errorName)}:</strong> ${escapeEmailHtml(params.errorMessage)}
        </div>
      </div>

      ${aiBoxHtml}

      ${stackSnippet ? `
        <div style="margin-top:18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;letter-spacing:0.05em;margin-bottom:6px;">Stack Trace</div>
          <pre style="margin:0;background:#0F172A;color:#E2E8F0;padding:12px 14px;border-radius:8px;font-family:Consolas,Monaco,monospace;font-size:11px;line-height:1.45;overflow-x:auto;white-space:pre-wrap;word-break:break-all;">${stackSnippet}</pre>
        </div>
      ` : ""}

      ${logLines ? `
        <div style="margin-top:18px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;letter-spacing:0.05em;margin-bottom:6px;">Exact Recent main.log Lines</div>
          <pre style="margin:0;background:#09090B;color:#86EFAC;padding:12px 14px;border-radius:8px;font-family:Consolas,Monaco,monospace;font-size:10.5px;line-height:1.45;overflow-x:auto;white-space:pre-wrap;word-break:break-all;">${logLines}</pre>
        </div>
      ` : ""}

      <div style="text-align:center;margin:26px 0 6px;">
        <a href="${escapeEmailHtml(diagnosticsUrl)}" style="display:inline-block;background:#D8643D;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:8px;">
          Open Fleet Diagnostics &amp; Full Logs →
        </a>
      </div>
    </div>

    <div style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:14px 26px;text-align:center;font-size:11.5px;color:#64748B;">
      AivraSol POS Automated Reliability Monitor · Only genuine critical incidents trigger this email (cooldown protected).
    </div>
  </div>
</body>
</html>`;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: {
        name: "AivraSol Critical Monitor",
        address: FROM_EMAIL,
      },
      to: recipient,
      subject,
      html,
    });
    return { sent: true };
  } catch (err: any) {
    const errMsg = String(err?.message || err || "SMTP send failed").slice(0, 240);
    console.error("[email/critical-alert] Failed to send:", errMsg);
    return { sent: false, error: errMsg };
  }
}

/**
 * Send rich 2-day License Expiry Alert email to Super Admin with complete pharmacy/billing details,
 * ready-to-send renewal message, 1-click "Copy Renewal Message" link (auto-copies to clipboard),
 * direct WhatsApp button, and Manage/Renew button.
 */
export async function sendAdminExpiry2DayAlert(params: {
  snapshot: import("@/lib/renewal-alert-data").RenewalAlertSnapshot;
  to?: string;
  isTest?: boolean;
}): Promise<{ sent: boolean; recipient?: string; error?: string }> {
  const { snapshot, isTest } = params;
  const recipient = String(
    params.to || process.env.RENEWAL_ADMIN_EMAIL || ADMIN_EMAIL
  ).trim();
  if (!recipient || !recipient.includes("@")) {
    return { sent: false, error: "Invalid admin recipient email" };
  }

  const days = snapshot.daysUntilExpiry;
  const isExpiredOrToday = days !== null && days <= 0;
  const accentColor = isExpiredOrToday ? "#DC2626" : "#D97706";
  const badgeBg = isExpiredOrToday ? "#DC2626" : "#F59E0B";
  const badgeTextColor = isExpiredOrToday ? "#FFFFFF" : "#111827";
  const badgeLabel =
    days === null
      ? "ACTIVE"
      : days < 0
      ? `EXPIRED ${Math.abs(days)}D AGO`
      : days === 0
      ? "EXPIRES TODAY"
      : days === 1
      ? "1 DAY LEFT"
      : `${days} DAYS LEFT`;

  const daysLine =
    days === null
      ? `Expires on ${snapshot.expiryFormatted}`
      : days < 0
      ? `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago (${snapshot.expiryFormatted})`
      : days === 0
      ? `Expires today (${snapshot.expiryFormatted})`
      : days === 1
      ? `Expires tomorrow (${snapshot.expiryFormatted})`
      : `Expires in ${days} days (${snapshot.expiryFormatted})`;

  const subjectPrefix = isTest ? "[TEST] " : "";
  const subject = `${subjectPrefix}⏳ Expiry Alert (${badgeLabel}): ${snapshot.pharmacyName} — Due ${snapshot.expiryFormatted}`;

  const ownerName =
    snapshot.contactName &&
    snapshot.contactName.toLowerCase() !== snapshot.pharmacyName.toLowerCase()
      ? `${snapshot.contactName} (${snapshot.clientName})`
      : snapshot.clientName || snapshot.contactName || "—";

  const phoneHtml = snapshot.contactPhone
    ? `<a href="tel:${escapeEmailHtml(snapshot.contactPhone.replace(/\s+/g, ""))}" style="color:#0F172A;text-decoration:none;font-family:Consolas,Monaco,monospace;font-weight:600;">${escapeEmailHtml(snapshot.contactPhone)}</a>`
    : `<span style="color:#94A3B8;">Not saved</span>`;

  const emailHtml = snapshot.contactEmail
    ? `<a href="mailto:${escapeEmailHtml(snapshot.contactEmail)}" style="color:#0284C7;text-decoration:none;">${escapeEmailHtml(snapshot.contactEmail)}</a>`
    : `<span style="color:#94A3B8;">Not saved</span>`;

  const balanceDetail =
    snapshot.billingModel === "per_invoice" && snapshot.unpaidInvoiceCount > 0
      ? `${escapeEmailHtml(snapshot.currency)} ${formatEmailPkr(snapshot.amountDue)} <span style="color:#64748B;font-size:12px;">(${snapshot.unpaidInvoiceCount.toLocaleString()} invoices)</span>`
      : snapshot.amountDue > 0
      ? `${escapeEmailHtml(snapshot.currency)} ${formatEmailPkr(snapshot.amountDue)} <span style="color:#64748B;font-size:12px;">(${snapshot.unpaidPeriodCount > 0 ? `${snapshot.unpaidPeriodCount} pending cycle${snapshot.unpaidPeriodCount === 1 ? "" : "s"}` : "outstanding"})</span>`
      : `<span style="color:#15803D;font-weight:600;">${escapeEmailHtml(snapshot.currency)} 0 pending</span>`;

  const messageEscaped = escapeEmailHtml(snapshot.reminderMessage);
  const payableDisplay = `${escapeEmailHtml(snapshot.currency)} ${formatEmailPkr(snapshot.payableAmount)}`;

  const whatsappBtnCell = snapshot.whatsappUrl
    ? `<td style="padding:4px;">
         <a href="${escapeEmailHtml(snapshot.whatsappUrl)}" target="_blank" style="display:inline-block;background:#128C7E;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13.5px;padding:12px 20px;border-radius:9px;white-space:nowrap;">
           Send on WhatsApp
         </a>
       </td>`
    : "";

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:24px 12px;background-color:#F4F7F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 12px 30px rgba(15,23,42,0.08);">
    <!-- Brand Top Bar -->
    <div style="background:#FFFFFF;padding:18px 26px;border-bottom:1px solid #F1F5F9;text-align:center;">
      <table style="margin:0 auto;border-collapse:collapse;">
        <tr>
          <td style="vertical-align:middle;">
            <img src="https://mediqoo.vercel.app/aivrasol-wordmark-orange.png" alt="AivraSol" style="height:24px;display:block;" />
          </td>
          <td style="vertical-align:middle;padding:0 10px;">
            <span style="display:inline-block;width:1.5px;height:20px;background:#D6D3D1;"></span>
          </td>
          <td style="vertical-align:middle;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:21px;font-weight:800;letter-spacing:-0.03em;color:#EA580C;line-height:1;">
            POS
          </td>
        </tr>
      </table>
    </div>

    <!-- Urgency Header Banner -->
    <div style="background:#0C0E12;border-top:5px solid ${accentColor};padding:22px 26px;">
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="vertical-align:top;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#FCD34D;">
              ${isTest ? "TEST EMAIL · " : ""}AivraSol Billing · 2-Day Expiry Alert
            </div>
            <div style="font-size:22px;font-weight:800;color:#FFFFFF;margin-top:5px;line-height:1.25;">
              ${escapeEmailHtml(snapshot.pharmacyName)}
            </div>
            <div style="font-size:13px;color:#CBD5E1;margin-top:4px;">
              ${escapeEmailHtml(daysLine)} · PKT
            </div>
          </td>
          <td style="text-align:right;vertical-align:top;padding-left:12px;">
            <span style="display:inline-block;background:${badgeBg};color:${badgeTextColor};font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;padding:6px 12px;border-radius:999px;white-space:nowrap;">
              ${escapeEmailHtml(badgeLabel)}
            </span>
          </td>
        </tr>
      </table>
    </div>

    <!-- Body -->
    <div style="padding:24px 26px;">
      <!-- Highlight KPI Strip -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
        <tr>
          <td style="width:34%;padding:12px 14px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px 0 0 10px;vertical-align:top;">
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#92400E;">Payable / Plan Fee</div>
            <div style="font-size:18px;font-weight:800;color:#0F172A;margin-top:3px;">${payableDisplay}</div>
          </td>
          <td style="width:33%;padding:12px 14px;background:#F8FAFC;border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;vertical-align:top;">
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;">Expiry Date</div>
            <div style="font-size:15px;font-weight:800;color:#0F172A;margin-top:4px;">${escapeEmailHtml(snapshot.expiryFormatted)}</div>
          </td>
          <td style="width:33%;padding:12px 14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:0 10px 10px 0;vertical-align:top;">
            <div style="font-size:10.5px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#64748B;">Billing Model</div>
            <div style="font-size:14px;font-weight:700;color:#0F172A;margin-top:4px;">${escapeEmailHtml(snapshot.billingModelLabel)}</div>
          </td>
        </tr>
      </table>

      <!-- Complete License & Pharmacy Details -->
      <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#475569;margin-bottom:8px;">
        License &amp; Client Details
      </div>
      <table style="width:100%;border-collapse:collapse;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;font-size:13px;margin-bottom:22px;">
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;width:36%;"><strong>Pharmacy / Store</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#0F172A;font-weight:700;">${escapeEmailHtml(snapshot.pharmacyName)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Owner / Client</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#0F172A;">${escapeEmailHtml(ownerName)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Phone / WhatsApp</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;">${phoneHtml}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Client Email</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;">${emailHtml}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>License Key</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;font-family:Consolas,Monaco,monospace;font-size:12.5px;color:#0F172A;word-break:break-all;">${escapeEmailHtml(snapshot.licenseKey)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Plan Rate &amp; Seats</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#0F172A;">${escapeEmailHtml(snapshot.rateDisplay)} · ${snapshot.seats} seat${snapshot.seats === 1 ? "" : "s"}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Pending Balance</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#0F172A;">${balanceDetail}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#64748B;"><strong>Grace Period</strong></td>
          <td style="padding:10px 14px;border-bottom:1px solid #F1F5F9;color:#0F172A;">${snapshot.graceDays} day${snapshot.graceDays === 1 ? "" : "s"} after expiry</td>
        </tr>
        ${
          snapshot.address
            ? `<tr>
                 <td style="padding:10px 14px;color:#64748B;"><strong>Address</strong></td>
                 <td style="padding:10px 14px;color:#0F172A;">${escapeEmailHtml(snapshot.address)}</td>
               </tr>`
            : `<tr>
                 <td style="padding:10px 14px;color:#64748B;"><strong>Status</strong></td>
                 <td style="padding:10px 14px;color:#0F172A;text-transform:capitalize;">${escapeEmailHtml(snapshot.licenseStatus)}</td>
               </tr>`
        }
      </table>

      <!-- Ready-to-Send Renewal Message Box -->
      <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#EA580C;margin-bottom:8px;">
        Ready-to-Send Client Renewal Message
      </div>
      <div style="background:#FFF7ED;border:1px solid #FED7AA;border-left:4px solid #EA580C;border-radius:10px;padding:16px 18px;margin-bottom:18px;">
        <pre style="margin:0;white-space:pre-wrap;word-wrap:break-word;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;line-height:1.6;color:#1E293B;">${messageEscaped}</pre>
      </div>

      <!-- Primary Action Buttons -->
      <table style="width:100%;border-collapse:collapse;margin:18px 0 8px;">
        <tr>
          <td style="text-align:center;">
            <table style="margin:0 auto;border-collapse:collapse;">
              <tr>
                <td style="padding:4px;">
                  <a href="${escapeEmailHtml(snapshot.copyUrl)}" target="_blank" style="display:inline-block;background:#EA580C;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13.5px;padding:12px 22px;border-radius:9px;white-space:nowrap;">
                    &#128203; Copy Renewal Message
                  </a>
                </td>
                ${whatsappBtnCell}
                <td style="padding:4px;">
                  <a href="${escapeEmailHtml(snapshot.manageUrl)}" target="_blank" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:13.5px;padding:12px 20px;border-radius:9px;white-space:nowrap;">
                    Manage / Renew
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <p style="margin:10px 0 0;text-align:center;font-size:11.5px;color:#64748B;line-height:1.5;">
        <strong>Copy Renewal Message</strong> opens a 1-second secure page that automatically copies the full message to your clipboard
        (Gmail &amp; Outlook block direct JavaScript clipboard buttons inside emails for security).
      </p>
    </div>

    <!-- Footer -->
    <div style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 26px;text-align:center;font-size:11.5px;color:#64748B;">
      <div>Sent automatically <strong>exactly 2 days before expiry</strong> · AivraSol POS Admin Billing</div>
      <div style="margin-top:4px;">&copy; ${new Date().getFullYear()} AivraSol Technologies. All rights reserved.</div>
    </div>
  </div>
</body>
</html>`;

  const plainText = [
    `EXPIRY ALERT (${badgeLabel}): ${snapshot.pharmacyName}`,
    `Owner / Client: ${ownerName}`,
    `Phone: ${snapshot.contactPhone || "Not saved"}`,
    `Email: ${snapshot.contactEmail || "Not saved"}`,
    `License Key: ${snapshot.licenseKey}`,
    `Expiry Date: ${snapshot.expiryFormatted} (${daysLine})`,
    `Billing Model: ${snapshot.billingModelLabel} (${snapshot.rateDisplay})`,
    `Payable / Fee: ${snapshot.currency} ${snapshot.payableAmount.toLocaleString()}`,
    "",
    "--- READY-TO-SEND RENEWAL MESSAGE ---",
    snapshot.reminderMessage,
    "",
    `1-Click Copy Message: ${snapshot.copyUrl}`,
    snapshot.whatsappUrl ? `Send on WhatsApp: ${snapshot.whatsappUrl}` : "",
    `Manage / Renew: ${snapshot.manageUrl}`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: {
        name: "AivraSol Billing Alerts",
        address: FROM_EMAIL,
      },
      to: recipient,
      subject,
      text: plainText,
      html,
    });
    return { sent: true, recipient };
  } catch (err: any) {
    const errMsg = String(err?.message || err || "SMTP send failed").slice(0, 240);
    console.error("[email/expiry-2day-alert] Failed to send:", errMsg);
    return { sent: false, recipient, error: errMsg };
  }
}



