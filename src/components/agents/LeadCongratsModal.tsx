"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  Trophy,
  Download,
  Mail,
  MessageSquare,
  ChevronRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  X,
  Building2,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { resolveAgentAvatarUrl } from "@/lib/agent-avatars";

export interface LeadCongratsData {
  lead_id: string;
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
  congrats_email_status?: string;
  congrats_email_sent_at?: string | null;
  congrats_email_recipient?: string | null;
  agent: {
    id: string;
    agent_code: string;
    name: string;
    email?: string;
    notification_email?: string;
    designation?: string;
    avatar_url?: string | null;
    anime_avatar_id?: string | null;
    resolved_avatar?: string;
    tier?: { id: string; label: string; color: string };
  };
  stats?: {
    completed_leads: number;
    total_commission_earned: number;
    pending_commission: number;
  };
}

interface LeadCongratsModalProps {
  open: boolean;
  data: LeadCongratsData | null;
  mode: "admin" | "agent";
  queueIndex?: number;
  queueTotal?: number;
  onClose: () => void;
  onNext?: () => void;
  onEmailSent?: (leadId: string, recipient: string) => void;
}

function fmtPkr(n: number): string {
  return `Rs ${Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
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

const CONFETTI_PIECES = [
  { left: "6%", color: "#FDE047", delay: "0s", dur: "3.1s", rot: "18deg", w: 8, h: 12 },
  { left: "14%", color: "#34D399", delay: "0.25s", dur: "3.5s", rot: "-28deg", w: 7, h: 11 },
  { left: "22%", color: "#FB923C", delay: "0.5s", dur: "2.9s", rot: "42deg", w: 9, h: 8 },
  { left: "32%", color: "#FFFFFF", delay: "0.15s", dur: "3.8s", rot: "-15deg", w: 6, h: 10 },
  { left: "44%", color: "#FBBF24", delay: "0.4s", dur: "3.2s", rot: "30deg", w: 8, h: 8 },
  { left: "56%", color: "#6EE7B7", delay: "0.1s", dur: "3.6s", rot: "-35deg", w: 7, h: 12 },
  { left: "66%", color: "#FDBA74", delay: "0.35s", dur: "3.0s", rot: "22deg", w: 9, h: 9 },
  { left: "76%", color: "#FEF08A", delay: "0.55s", dur: "3.4s", rot: "-20deg", w: 6, h: 11 },
  { left: "86%", color: "#FFFFFF", delay: "0.2s", dur: "3.7s", rot: "38deg", w: 8, h: 10 },
  { left: "93%", color: "#34D399", delay: "0.45s", dur: "2.8s", rot: "-42deg", w: 7, h: 12 },
];

export function LeadCongratsModal({
  open,
  data,
  mode,
  queueIndex = 0,
  queueTotal = 1,
  onClose,
  onNext,
  onEmailSent,
}: LeadCongratsModalProps) {
  const [sendingEmail, setSendingEmail] = useState(false);
  const [requeueing, setRequeueing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  if (!data) return null;

  const resolvedAvatar = resolveAgentAvatarUrl(data.agent);
  const avatarSrc =
    !avatarFailed && data.agent.resolved_avatar
      ? data.agent.resolved_avatar
      : !avatarFailed
      ? resolvedAvatar.src
      : resolvedAvatar.anime.src;

  const validityText =
    data.verified_days === null || data.verified_days === undefined
      ? "Lifetime Plan"
      : `${data.verified_days} Days Plan`;

  const hasMore = queueTotal > 1 && queueIndex + 1 < queueTotal;

  const handleCopyWhatsApp = () => {
    const msg =
      `🎉 *CONGRATULATIONS, ${data.agent.name}!* (${data.agent.agent_code})\n\n` +
      `✅ Lead Closed & Verified: *${data.pharmacy_name}*\n` +
      `📋 Certificate: ${data.congrats_code} (${data.lead_code})\n` +
      `💰 Verified Deal: ${fmtPkr(data.deal_amount)}\n` +
      `🏆 *Commission Earned (${data.commission_pct}%): ${fmtPkr(data.commission_amount)}*\n\n` +
      `Keep crushing it with *AivraSol Pharmacy POS*! 🚀`;
    navigator.clipboard?.writeText(msg).catch(() => {});
    toast.success("Congratulations message copied for WhatsApp!");
  };

  const handleDownloadCard = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unsupported");

      // Background gradient
      const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
      bg.addColorStop(0, "#D85A30");
      bg.addColorStop(0.45, "#0F172A");
      bg.addColorStop(1, "#064E3B");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);

      // Decorative soft glow circles
      const g1 = ctx.createRadialGradient(540, 290, 40, 540, 290, 420);
      g1.addColorStop(0, "rgba(253, 224, 71, 0.32)");
      g1.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 1080, 760);

      // Card container
      ctx.fillStyle = "rgba(255,255,255,0.97)";
      roundRect(ctx, 64, 72, 952, 1206, 44);
      ctx.fill();

      // Top hero gradient inside card
      ctx.save();
      roundRect(ctx, 64, 72, 952, 470, 44);
      ctx.clip();
      const hero = ctx.createLinearGradient(64, 72, 1016, 542);
      hero.addColorStop(0, "#D85A30");
      hero.addColorStop(0.55, "#EA580C");
      hero.addColorStop(1, "#059669");
      ctx.fillStyle = hero;
      ctx.fillRect(64, 72, 952, 470);
      ctx.restore();

      // Brand pill
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      roundRect(ctx, 310, 114, 460, 48, 24);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 22px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`AIVRASOL POS  •  ${data.congrats_code}`, 540, 146);

      // Load avatar image safely (fallback if CORS prevents tainting)
      try {
        const img = await loadImage(avatarSrc);
        ctx.save();
        ctx.beginPath();
        ctx.arc(540, 290, 104, 0, Math.PI * 2);
        ctx.fillStyle = "#FDE047";
        ctx.fill();
        ctx.closePath();

        ctx.beginPath();
        ctx.arc(540, 290, 96, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, 444, 194, 192, 192);
        ctx.restore();
      } catch {
        ctx.beginPath();
        ctx.arc(540, 290, 96, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.fillStyle = "#D85A30";
        ctx.font = "bold 76px system-ui, sans-serif";
        ctx.fillText((data.agent.name || "A").slice(0, 1).toUpperCase(), 540, 316);
      }

      // Headline
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "900 62px system-ui, -apple-system, sans-serif";
      ctx.fillText("CONGRATULATIONS!", 540, 462);
      ctx.fillStyle = "#FEF3C7";
      ctx.font = "600 30px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${data.agent.name}  (${data.agent.agent_code})`, 540, 508);

      // Big Commission Dark Card
      ctx.fillStyle = "#0F172A";
      roundRect(ctx, 128, 594, 824, 240, 28);
      ctx.fill();
      ctx.fillStyle = "#6EE7B7";
      ctx.font = "bold 24px system-ui, sans-serif";
      ctx.fillText("VERIFIED COMMISSION EARNED", 540, 650);
      ctx.fillStyle = "#34D399";
      ctx.font = "900 92px system-ui, -apple-system, sans-serif";
      ctx.fillText(fmtPkr(data.commission_amount), 540, 754);
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "500 26px system-ui, sans-serif";
      ctx.fillText(`${data.commission_pct}% commission on ${fmtPkr(data.deal_amount)} deal`, 540, 804);

      // Deal details box
      ctx.fillStyle = "#F8FAFC";
      roundRect(ctx, 128, 876, 824, 270, 24);
      ctx.fill();
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 2;
      roundRect(ctx, 128, 876, 824, 270, 24);
      ctx.stroke();

      ctx.textAlign = "left";
      const rows = [
        ["Pharmacy", data.pharmacy_name],
        ["Client", `${data.client_name}${data.city ? ` • ${data.city}` : ""}`],
        ["Lead / Plan", `${data.lead_code} • ${validityText}`],
        ["Confirmed On", fmtDate(data.completed_at)],
      ];
      rows.forEach(([k, v], i) => {
        const ry = 934 + i * 56;
        ctx.fillStyle = "#64748B";
        ctx.font = "600 24px system-ui, sans-serif";
        ctx.fillText(k, 168, ry);
        ctx.fillStyle = "#0F172A";
        ctx.font = "bold 26px system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(String(v).slice(0, 32), 912, ry);
        ctx.textAlign = "left";
      });

      // Footer
      ctx.textAlign = "center";
      ctx.fillStyle = "#475569";
      ctx.font = "600 24px system-ui, sans-serif";
      ctx.fillText("AivraSol Pharmacy POS Partner Program", 540, 1218);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `AivraSol-Congrats-${data.congrats_code}-${data.agent.agent_code}.png`;
      a.click();
      toast.success("Celebration card downloaded!");
    } catch {
      toast.error("Could not export celebration image.");
    } finally {
      setDownloading(false);
    }
  };

  const handleSendEmail = async () => {
    setSendingEmail(true);
    try {
      const res = await fetch(`/api/admin/sales-leads/${encodeURIComponent(data.lead_id)}/congrats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ send_email: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Email failed");
      if (json.email_result?.sent) {
        toast.success(`Congratulations email sent to ${json.email_result.email}!`);
        onEmailSent?.(data.lead_id, json.email_result.email);
      } else {
        toast.warning(json.email_result?.error || "Email could not be sent.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to send email");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRequeueAgentPopup = async () => {
    setRequeueing(true);
    try {
      const res = await fetch(`/api/admin/sales-leads/${encodeURIComponent(data.lead_id)}/congrats`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset_popup: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not re-queue popup");
      toast.success(`Popup queued! ${data.agent.name} will see it next time they open /agent.`);
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    } finally {
      setRequeueing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden border-0 rounded-3xl shadow-2xl bg-white dark:bg-zinc-950 [&>button]:hidden">
        <DialogTitle className="sr-only">Congratulations — Deal Closed</DialogTitle>

        <style>{`
          @keyframes aivraConfettiFall {
            0% { transform: translateY(-16px) rotate(0deg); opacity: 1; }
            100% { transform: translateY(270px) rotate(420deg); opacity: 0; }
          }
          @keyframes aivraPulseGlow {
            0%, 100% { box-shadow: 0 0 0 4px rgba(253,224,71,0.45), 0 12px 30px rgba(0,0,0,0.28); }
            50% { box-shadow: 0 0 0 10px rgba(253,224,71,0.2), 0 16px 38px rgba(0,0,0,0.34); }
          }
        `}</style>

        {/* Celebratory Hero */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#D85A30] via-[#EA580C] to-[#059669] px-6 pt-7 pb-6 text-center text-white">
          {/* Confetti */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {CONFETTI_PIECES.map((c, idx) => (
              <span
                key={idx}
                style={{
                  position: "absolute",
                  top: 0,
                  left: c.left,
                  width: c.w,
                  height: c.h,
                  borderRadius: 2,
                  backgroundColor: c.color,
                  animation: `aivraConfettiFall ${c.dur} ease-in ${c.delay} infinite`,
                }}
              />
            ))}
          </div>

          {/* Close & Queue Counter */}
          <div className="absolute top-3.5 left-4 right-4 z-10 flex items-center justify-between">
            {queueTotal > 1 ? (
              <span className="rounded-full bg-black/25 backdrop-blur px-2.5 py-0.5 text-[10.5px] font-bold">
                {queueIndex + 1} of {queueTotal}
              </span>
            ) : (
              <span className="rounded-full bg-black/20 backdrop-blur px-2.5 py-0.5 text-[10.5px] font-mono font-bold">
                {data.congrats_code}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center transition"
              aria-label="Close"
            >
              <X className="h-4 w-4 text-white" />
            </button>
          </div>

          {/* Avatar with Golden Glow */}
          <div className="relative z-10 mx-auto mt-3 mb-3 w-24 h-24">
            <div
              className="w-24 h-24 rounded-full p-1 bg-gradient-to-br from-yellow-200 via-white to-emerald-200"
              style={{ animation: "aivraPulseGlow 2.4s ease-in-out infinite" }}
            >
              <img
                src={avatarSrc}
                alt={data.agent.name}
                onError={() => setAvatarFailed(true)}
                className="w-full h-full rounded-full object-cover border-2 border-white bg-white"
              />
            </div>
            <div className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-yellow-400 text-zinc-900 border-2 border-white flex items-center justify-center shadow-md">
              <Trophy className="h-4 w-4" />
            </div>
          </div>

          <div className="relative z-10">
            <div className="inline-flex items-center gap-1 rounded-full bg-white/20 backdrop-blur px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              <Sparkles className="h-3 w-3 text-yellow-200" /> Deal Closed &amp; Verified
            </div>
            <h2 className="text-[28px] font-black tracking-tight leading-tight mt-2 drop-shadow-xs">
              CONGRATULATIONS!
            </h2>
            <p className="text-sm font-semibold text-amber-50 mt-0.5">
              {data.agent.name}{" "}
              <span className="font-mono text-xs bg-white/20 rounded-md px-1.5 py-0.5 ml-1">
                {data.agent.agent_code}
              </span>
            </p>
            {data.agent.tier?.label && (
              <div className="mt-1.5">
                <span className="inline-block rounded-full bg-zinc-950/75 text-yellow-300 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5">
                  {data.agent.tier.label}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* HUGE Commission Amount Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-zinc-900 to-emerald-950 p-4 text-center shadow-inner">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-emerald-300">
              {mode === "agent" ? "Your Earned Commission" : "Commission Credited to Agent"}
            </div>
            <div className="text-4xl sm:text-[42px] font-black text-emerald-400 tracking-tight leading-none mt-1.5 tabular-nums">
              {fmtPkr(data.commission_amount)}
            </div>
            <div className="text-xs text-slate-300 mt-2">
              <strong className="text-white">{data.commission_pct}%</strong> of verified deal{" "}
              <strong className="text-white">{fmtPkr(data.deal_amount)}</strong>
            </div>
          </div>

          {/* Deal Details */}
          <div className="rounded-2xl border bg-slate-50/80 dark:bg-zinc-900/60 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" /> Pharmacy
              </span>
              <span className="font-bold text-foreground truncate">{data.pharmacy_name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Client / Owner</span>
              <span className="font-semibold text-foreground truncate">
                {data.client_name}
                {data.city ? ` · ${data.city}` : ""}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Lead / Plan
              </span>
              <span className="font-mono font-bold text-[#D85A30]">
                {data.lead_code} · {validityText}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" /> Confirmed On
              </span>
              <span className="font-semibold text-foreground">{fmtDate(data.completed_at)}</span>
            </div>
          </div>

          {/* Admin Email Status */}
          {mode === "admin" && (
            <div className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white dark:bg-zinc-900">
              <div className="flex items-center gap-1.5 min-w-0">
                <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">
                  {data.congrats_email_status === "sent"
                    ? `Emailed to ${data.congrats_email_recipient || "agent"}`
                    : data.congrats_email_status === "failed"
                    ? "Email delivery failed — retry?"
                    : data.congrats_email_status === "skipped"
                    ? "No email address on agent profile"
                    : "Congrats email not sent yet"}
                </span>
              </div>
              {data.congrats_email_status === "sent" && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl text-xs font-bold"
              onClick={() => void handleDownloadCard()}
              disabled={downloading}
            >
              {downloading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Download className="h-3.5 w-3.5 mr-1.5" />}
              Save Card PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl text-xs font-bold text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              onClick={handleCopyWhatsApp}
            >
              <MessageSquare className="h-3.5 w-3.5 mr-1.5" /> WhatsApp Share
            </Button>
          </div>

          {mode === "admin" && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                className="h-10 rounded-xl text-xs font-bold bg-[#D85A30] hover:bg-[#C04B23] text-white"
                onClick={() => void handleSendEmail()}
                disabled={sendingEmail}
              >
                {sendingEmail ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Mail className="h-3.5 w-3.5 mr-1.5" />}
                {data.congrats_email_status === "sent" ? "Resend Email" : "Send Email"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl text-xs font-bold"
                onClick={() => void handleRequeueAgentPopup()}
                disabled={requeueing}
              >
                {requeueing ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 mr-1.5" />}
                Show on Portal
              </Button>
            </div>
          )}

          {hasMore && onNext ? (
            <Button
              type="button"
              onClick={onNext}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-[#D85A30] to-emerald-600 text-white font-extrabold text-sm shadow-md"
            >
              Next Celebration ({queueIndex + 2}/{queueTotal}) <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-[#D85A30] text-white font-extrabold text-sm shadow-md"
            >
              {mode === "agent" ? "Awesome, Keep Going!" : "Done"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
