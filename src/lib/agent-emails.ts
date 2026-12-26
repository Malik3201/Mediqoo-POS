import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import { resolveAgentAvatarUrl } from "./agent-avatars";
import {
  generateAgentPayoutVoucherPdfBuffer,
  type AgentPayoutVoucherPdfPayload,
} from "./agent-voucher-pdf";

const getTransporter = () =>
  nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp-relay.brevo.com",
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

const FROM_EMAIL = process.env.SMTP_FROM || "support@aivrasol.com";

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtPkr(val: unknown): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return "Rs 0";
  return `Rs ${n.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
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

async function resolveAvatarAttachment(agent: {
  avatar_url?: string | null;
  anime_avatar_id?: string | null;
  agent_code?: string | null;
  id?: string | null;
}): Promise<{
  srcAttr: string;
  attachments: Array<{ filename: string; content: Buffer; contentType: string; cid: string }>;
}> {
  const resolved = resolveAgentAvatarUrl(agent);

  // 1. Custom base64 data URL -> embed inline via CID so Gmail/Outlook display it reliably
  if (resolved.isCustom && resolved.src.startsWith("data:image/")) {
    const match = resolved.src.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
    if (match) {
      const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
      const ext = mime.split("/")[1] || "png";
      return {
        srcAttr: "cid:agent-avatar",
        attachments: [
          {
            filename: `agent-avatar.${ext}`,
            content: Buffer.from(match[2], "base64"),
            contentType: mime,
            cid: "agent-avatar",
          },
        ],
      };
    }
  }

  // 2. Public HTTPS custom DP URL -> link directly
  if (resolved.isCustom && /^https?:\/\//i.test(resolved.src)) {
    return { srcAttr: resolved.src, attachments: [] };
  }

  // 3. Bundled anime avatar JPG -> embed via CID from public/images/agent-avatars/
  const localFile = path.join(process.cwd(), "public", "images", "agent-avatars", resolved.anime.filename);
  try {
    if (fs.existsSync(localFile)) {
      const contentType = resolved.anime.filename.toLowerCase().endsWith(".png")
        ? "image/png"
        : "image/jpeg";
      return {
        srcAttr: "cid:agent-avatar",
        attachments: [
          {
            filename: resolved.anime.filename,
            content: fs.readFileSync(localFile),
            contentType,
            cid: "agent-avatar",
          },
        ],
      };
    }
  } catch {
    // Fallback to public URL
  }

  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://mediqoo.vercel.app").replace(/\/+$/, "");
  return { srcAttr: `${baseUrl}${resolved.anime.src}`, attachments: [] };
}

export interface SendLeadCongratsEmailInput {
  to: string;
  agent: {
    id: string;
    name: string;
    agent_code: string;
    avatar_url?: string | null;
    anime_avatar_id?: string | null;
    tier_label?: string;
  };
  lead: {
    lead_code: string;
    congrats_code: string;
    pharmacy_name: string;
    client_name: string;
    city?: string | null;
    deal_amount: number;
    commission_pct: number;
    commission_amount: number;
    verified_days?: number | null;
    verified_seats?: number;
    completed_at?: string | Date | null;
  };
  stats?: {
    completed_leads: number;
    total_commission_earned: number;
    pending_commission: number;
  };
}

export async function sendAgentLeadCongratsEmail(
  input: SendLeadCongratsEmailInput
): Promise<{ sent: boolean; email: string; error?: string }> {
  const recipient = String(input.to || "").trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    return { sent: false, email: recipient, error: "Invalid or missing recipient email" };
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://mediqoo.vercel.app").replace(/\/+$/, "");
  const avatar = await resolveAvatarAttachment(input.agent);
  const validityLabel =
    input.lead.verified_days === null || input.lead.verified_days === undefined
      ? "Lifetime License"
      : `${input.lead.verified_days} Days Plan`;

  const subject = `Congratulations ${input.agent.name}! ${fmtPkr(input.lead.commission_amount)} Commission Earned (${input.lead.pharmacy_name})`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:24px 12px;background:#FFF7ED;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #FED7AA;box-shadow:0 18px 40px -12px rgba(216,90,48,0.22);">
    <!-- Radiant Celebration Hero -->
    <tr>
      <td style="background:linear-gradient(135deg,#D85A30 0%,#EA580C 48%,#059669 100%);padding:34px 28px 28px;text-align:center;color:#FFFFFF;">
        <div style="display:inline-block;background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.35);border-radius:999px;padding:5px 14px;font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:16px;">
          AivraSol Deal Closed · ${escapeHtml(input.lead.congrats_code)}
        </div>
        <div style="margin:0 auto 14px;width:104px;height:104px;border-radius:50%;padding:4px;background:linear-gradient(135deg,#FDE047,#FFFFFF,#6EE7B7);box-shadow:0 10px 26px rgba(15,23,42,0.28);">
          <img src="${avatar.srcAttr}" alt="${escapeHtml(input.agent.name)}" width="96" height="96" style="width:96px;height:96px;border-radius:50%;object-fit:cover;display:block;border:3px solid #FFFFFF;" />
        </div>
        <div style="font-size:28px;font-weight:900;letter-spacing:-0.02em;line-height:1.15;">
          CONGRATULATIONS!
        </div>
        <div style="font-size:15px;color:#FFF7ED;margin-top:6px;font-weight:500;">
          Fantastic work, <strong style="color:#FFFFFF;">${escapeHtml(input.agent.name)}</strong> (${escapeHtml(input.agent.agent_code)})
        </div>
        ${input.agent.tier_label ? `<div style="margin-top:8px;"><span style="display:inline-block;background:#0F172A;color:#FDE047;font-size:10.5px;font-weight:800;letter-spacing:0.06em;padding:4px 12px;border-radius:999px;text-transform:uppercase;">${escapeHtml(input.agent.tier_label)}</span></div>` : ""}
      </td>
    </tr>

    <!-- Big Commission Highlight -->
    <tr>
      <td style="padding:26px 28px 10px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0F172A;border-radius:14px;text-align:center;">
          <tr>
            <td style="padding:22px 18px;">
              <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#6EE7B7;">
                Your Earned Commission
              </div>
              <div style="font-size:40px;font-weight:900;color:#34D399;letter-spacing:-0.03em;margin-top:6px;line-height:1.1;">
                ${escapeHtml(fmtPkr(input.lead.commission_amount))}
              </div>
              <div style="font-size:12.5px;color:#CBD5E1;margin-top:8px;">
                ${Number(input.lead.commission_pct || 0)}% commission on verified deal of <strong style="color:#FFFFFF;">${escapeHtml(fmtPkr(input.lead.deal_amount))}</strong>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Deal Details Card -->
    <tr>
      <td style="padding:14px 28px 10px;">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#64748B;margin-bottom:8px;">
          Verified Deal Details
        </div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;font-size:13.5px;">
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;width:42%;">Pharmacy</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-weight:700;color:#0F172A;">${escapeHtml(input.lead.pharmacy_name)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">Client / Owner</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-weight:600;color:#0F172A;">${escapeHtml(input.lead.client_name)}${input.lead.city ? ` · ${escapeHtml(input.lead.city)}` : ""}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">Lead / Certificate</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-family:Consolas,Monaco,monospace;font-weight:700;color:#D85A30;">${escapeHtml(input.lead.lead_code)} · ${escapeHtml(input.lead.congrats_code)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">License Verified</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#0F172A;">${escapeHtml(validityLabel)} · ${Number(input.lead.verified_seats || 1)} PC Seat(s)</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;color:#64748B;">Confirmed On</td>
            <td style="padding:10px 14px;color:#0F172A;">${escapeHtml(fmtDate(input.lead.completed_at || new Date()))}</td>
          </tr>
        </table>
      </td>
    </tr>

    ${
      input.stats
        ? `<tr>
            <td style="padding:10px 28px 6px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td width="33%" style="padding:10px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;text-align:center;">
                    <div style="font-size:10px;font-weight:700;color:#065F46;text-transform:uppercase;">Completed Deals</div>
                    <div style="font-size:17px;font-weight:900;color:#047857;margin-top:2px;">${input.stats.completed_leads}</div>
                  </td>
                  <td width="6"></td>
                  <td width="33%" style="padding:10px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;text-align:center;">
                    <div style="font-size:10px;font-weight:700;color:#1E40AF;text-transform:uppercase;">Total Earned</div>
                    <div style="font-size:14px;font-weight:900;color:#1D4ED8;margin-top:4px;">${escapeHtml(fmtPkr(input.stats.total_commission_earned))}</div>
                  </td>
                  <td width="6"></td>
                  <td width="33%" style="padding:10px;background:#FFF7ED;border:1px solid #FED7AA;border-radius:10px;text-align:center;">
                    <div style="font-size:10px;font-weight:700;color:#9A3412;text-transform:uppercase;">Pending Balance</div>
                    <div style="font-size:14px;font-weight:900;color:#C2410C;margin-top:4px;">${escapeHtml(fmtPkr(input.stats.pending_commission))}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
        : ""
    }

    <!-- CTA -->
    <tr>
      <td style="padding:20px 28px 28px;text-align:center;">
        <p style="font-size:13.5px;color:#475569;margin:0 0 18px;line-height:1.55;">
          Your verified commission has been credited to your AivraSol Partner Ledger. Open your Sales Agent Portal to view your celebration card &amp; commission history.
        </p>
        <a href="${escapeHtml(appUrl)}/agent" style="display:inline-block;background:linear-gradient(135deg,#D85A30,#EA580C);color:#FFFFFF;text-decoration:none;font-weight:800;font-size:14px;padding:13px 30px;border-radius:10px;box-shadow:0 6px 16px rgba(216,90,48,0.28);">
          Open My Agent Portal →
        </a>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 28px;text-align:center;font-size:11.5px;color:#64748B;">
        &copy; ${new Date().getFullYear()} AivraSol Technologies · Pharmacy POS Partner Program<br />
        Keep closing deals and hitting new milestones!
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: { name: "AivraSol Partner Rewards", address: FROM_EMAIL },
      to: recipient,
      subject,
      html,
      attachments: avatar.attachments,
    });
    return { sent: true, email: recipient };
  } catch (err: any) {
    const msg = String(err?.message || err || "SMTP send failed").slice(0, 240);
    console.error("[agent-emails] congrats send failed:", msg);
    return { sent: false, email: recipient, error: msg };
  }
}

export async function sendAgentPayoutVoucherEmail(params: {
  to: string;
  voucher: AgentPayoutVoucherPdfPayload;
}): Promise<{ sent: boolean; email: string; error?: string }> {
  const recipient = String(params.to || "").trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    return { sent: false, email: recipient, error: "Invalid or missing recipient email" };
  }

  try {
    const pdfBuffer = await generateAgentPayoutVoucherPdfBuffer(params.voucher);
    const v = params.voucher;
    const subject = `Commission Payout Voucher ${v.voucher_number} — ${fmtPkr(v.amount)} Paid`;
    const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px 12px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;">
    <tr>
      <td style="background:#0C0E12;border-top:5px solid #EA580C;padding:24px 28px;color:#FFFFFF;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#FB923C;">
          AivraSolPOS Partner Accounts
        </div>
        <div style="font-size:22px;font-weight:800;margin-top:4px;">Commission Payout Voucher</div>
        <div style="font-size:12.5px;color:#CBD5E1;margin-top:4px;">Voucher #: <strong>${escapeHtml(v.voucher_number)}</strong> · Payout: ${escapeHtml(v.payout_code)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <p style="margin:0 0 16px;font-size:14.5px;color:#334155;line-height:1.6;">
          Hello <strong>${escapeHtml(v.agent.name)}</strong> (${escapeHtml(v.agent.agent_code)}),<br />
          Your commission payout has been processed. Please find your official PDF voucher attached for your permanent records.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFF7ED;border:1px solid #FED7AA;border-left:4px solid #EA580C;border-radius:8px;font-size:13.5px;">
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">Amount Paid</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;font-weight:800;color:#059669;text-align:right;">${escapeHtml(fmtPkr(v.amount))}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">Method / Date</td>
            <td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;text-align:right;color:#0F172A;">${escapeHtml(v.method)} · ${escapeHtml(fmtDate(v.paid_at))}</td>
          </tr>
          ${v.reference ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;color:#64748B;">Reference / TID</td><td style="padding:10px 14px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;">${escapeHtml(v.reference)}</td></tr>` : ""}
          <tr>
            <td style="padding:10px 14px;color:#64748B;">Remaining Balance Due</td>
            <td style="padding:10px 14px;font-weight:700;text-align:right;color:#0F172A;">${escapeHtml(fmtPkr(v.summary.balance_after))}</td>
          </tr>
        </table>
        <p style="margin:18px 0 0;font-size:12.5px;color:#64748B;">
          Thank you for growing AivraSol Pharmacy POS!
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const transporter = getTransporter();
    await transporter.sendMail({
      from: { name: "AivraSol Partner Accounts", address: FROM_EMAIL },
      to: recipient,
      subject,
      html,
      attachments: [
        {
          filename: `AivraSol-Agent-Voucher-${v.voucher_number}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });
    return { sent: true, email: recipient };
  } catch (err: any) {
    const msg = String(err?.message || err || "SMTP send failed").slice(0, 240);
    console.error("[agent-emails] voucher send failed:", msg);
    return { sent: false, email: recipient, error: msg };
  }
}
