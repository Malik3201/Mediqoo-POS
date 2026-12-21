"use client";

import React, { useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Camera,
  Trash2,
  Mail,
  KeyRound,
  ShieldCheck,
  User,
  Check,
  Loader2,
  Sparkles,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ANIME_AVATAR_OPTIONS } from "@/lib/agent-avatars";
import { AgentAvatar } from "./AgentAvatar";

interface AgentProfileData {
  id: string;
  agent_code: string;
  name: string;
  email: string;
  notification_email?: string;
  effective_notification_email?: string;
  phone: string | null;
  city: string | null;
  cnic?: string;
  designation?: string;
  payout_account: string | null;
  avatar_url?: string | null;
  anime_avatar_id?: string | null;
  resolved_avatar?: string;
}

interface AgentProfileSettingsTabProps {
  agent: AgentProfileData;
  onUpdated: () => Promise<void> | void;
}

async function compressImageToDataUrl(file: File, maxSize = 420): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - side) / 2);
  const sy = Math.max(0, (img.height - side) / 2);
  const canvas = document.createElement("canvas");
  canvas.width = maxSize;
  canvas.height = maxSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
  return canvas.toDataURL("image/jpeg", 0.86);
}

export function AgentProfileSettingsTab({
  agent,
  onUpdated,
}: AgentProfileSettingsTabProps) {
  const { update: updateSession } = useSession();
  const dpInputRef = useRef<HTMLInputElement | null>(null);

  const [uploadingDp, setUploadingDp] = useState(false);
  const [savingAnime, setSavingAnime] = useState<string | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);

  const [name, setName] = useState(agent.name || "");
  const [phone, setPhone] = useState(agent.phone || "");
  const [city, setCity] = useState(agent.city || "");
  const [cnic, setCnic] = useState(agent.cnic || "");
  const [payoutAccount, setPayoutAccount] = useState(agent.payout_account || "");

  const [notifEmail, setNotifEmail] = useState(agent.notification_email || "");

  const [newLoginEmail, setNewLoginEmail] = useState(agent.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleUploadDp = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a PNG, JPG, or WebP photo.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      toast.error("Please select an image under 6 MB.");
      return;
    }
    setUploadingDp(true);
    try {
      const compressed = await compressImageToDataUrl(file, 420);
      const res = await fetch("/api/agent/avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data_url: compressed }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Upload failed");
      toast.success("Profile photo updated!");
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Could not upload profile photo");
    } finally {
      setUploadingDp(false);
      if (dpInputRef.current) dpInputRef.current.value = "";
    }
  };

  const handleRemoveDp = async () => {
    setUploadingDp(true);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remove_avatar: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to remove DP");
      toast.success("Removed custom photo — showing anime avatar now!");
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Could not remove photo");
    } finally {
      setUploadingDp(false);
    }
  };

  const handleSelectAnime = async (id: string) => {
    setSavingAnime(id);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anime_avatar_id: id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Failed to save avatar");
      toast.success("Anime avatar updated!");
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save avatar");
    } finally {
      setSavingAnime(null);
    }
  };

  const handleSaveBasicInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInfo(true);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          city: city.trim(),
          cnic: cnic.trim(),
          payout_account: payoutAccount.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not save profile");
      toast.success("Profile & payout details saved!");
      await updateSession().catch(() => {});
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSavingInfo(false);
    }
  };

  const handleSaveNotifEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notification_email: notifEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Could not update email");
      toast.success(
        notifEmail.trim()
          ? `Congratulations & Voucher emails will be sent to ${notifEmail.trim()}!`
          : `Defaulted back to login email (${agent.email})`
      );
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Update failed");
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailChanged = newLoginEmail.trim().toLowerCase() !== agent.email.toLowerCase();
    const passChanged = newPassword.length > 0;
    if (!emailChanged && !passChanged) {
      toast.info("No login email or password changes to save.");
      return;
    }
    if (!currentPassword) {
      toast.error("Please enter your current password to confirm.");
      return;
    }
    if (passChanged && newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (passChanged && newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setSavingSecurity(true);
    try {
      const res = await fetch("/api/agent/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          ...(emailChanged ? { email: newLoginEmail.trim().toLowerCase() } : {}),
          ...(passChanged ? { new_password: newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Update failed");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await updateSession().catch(() => {});
      toast.success(
        emailChanged && passChanged
          ? "Login email & password updated!"
          : emailChanged
          ? "Login email updated!"
          : "Password changed successfully!"
      );
      await onUpdated();
    } catch (err: any) {
      toast.error(err?.message || "Security update failed");
    } finally {
      setSavingSecurity(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Profile Photo (DP) & Anime Avatar Picker */}
      <div className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-4 shadow-2xs">
        <div className="flex items-center gap-3.5">
          <AgentAvatar agent={agent} size={68} ringColor="#D85A30" />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm truncate">{agent.name}</div>
            <div className="text-xs text-muted-foreground font-mono">{agent.agent_code}</div>
            <div className="flex items-center gap-2 mt-2">
              <input
                ref={dpInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadDp(e.target.files?.[0])}
              />
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-xl bg-[#D85A30] hover:bg-[#C04B23] text-white text-xs font-semibold"
                disabled={uploadingDp}
                onClick={() => dpInputRef.current?.click()}
              >
                {uploadingDp ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5 mr-1" />
                )}
                {agent.avatar_url ? "Change DP" : "Upload DP"}
              </Button>
              {agent.avatar_url && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-xl text-xs text-rose-600"
                  disabled={uploadingDp}
                  onClick={() => void handleRemoveDp()}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Sparkles className="h-3.5 w-3.5 text-[#D85A30]" />
            Or Choose Your Anime Avatar
          </div>
          <p className="text-[11px] text-muted-foreground">
            Used on your Congratulations Card &amp; Emails whenever no custom DP is set.
          </p>
          <div className="grid grid-cols-4 gap-2 pt-1">
            {ANIME_AVATAR_OPTIONS.map((opt) => {
              const selected = agent.anime_avatar_id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={savingAnime === opt.id}
                  onClick={() => void handleSelectAnime(opt.id)}
                  className={`relative rounded-xl p-1.5 border text-center transition ${
                    selected
                      ? "border-[#D85A30] bg-orange-50/70 dark:bg-orange-950/30 ring-2 ring-[#D85A30]/30"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <img
                    src={opt.src}
                    alt={opt.label}
                    className="w-full aspect-square rounded-lg object-cover"
                  />
                  {selected && (
                    <span className="absolute top-1 right-1 h-4 w-4 rounded-full bg-[#D85A30] text-white flex items-center justify-center shadow">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                  <span className="block text-[9.5px] font-semibold mt-1 truncate text-muted-foreground">
                    {opt.label.split(" ")[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Email Receive Address (Congratulations & Voucher PDFs) */}
      <form
        onSubmit={handleSaveNotifEmail}
        className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-2xs"
      >
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Mail className="h-4 w-4 text-emerald-600" /> Email Receive Settings
          </h3>
          <p className="text-[11.5px] text-muted-foreground mt-0.5">
            Receive Congratulations cards &amp; Commission Payout Voucher PDFs on this email.
            If blank, we send to your login email ({agent.email}).
          </p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Notification / Receive Email</Label>
          <Input
            type="email"
            className="h-10 rounded-xl"
            value={notifEmail}
            onChange={(e) => setNotifEmail(e.target.value)}
            placeholder={agent.email}
          />
        </div>
        <Button
          type="submit"
          disabled={savingEmail}
          className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
        >
          {savingEmail ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Check className="h-3.5 w-3.5 mr-1.5" />}
          Save Receive Email
        </Button>
      </form>

      {/* 3. Personal & Payout Details */}
      <form
        onSubmit={handleSaveBasicInfo}
        className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-2xs"
      >
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <User className="h-4 w-4 text-[#D85A30]" /> Personal &amp; Payout Account
        </h3>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Full Name</Label>
          <Input className="h-10 rounded-xl" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Phone</Label>
            <Input className="h-10 rounded-xl" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300-..." />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">City</Label>
            <Input className="h-10 rounded-xl" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Lahore" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">CNIC (Optional — printed on Vouchers)</Label>
          <Input className="h-10 rounded-xl" value={cnic} onChange={(e) => setCnic(e.target.value)} placeholder="35202-..." />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5 text-muted-foreground" /> Payout Account (JazzCash / EasyPaisa / Bank)
          </Label>
          <Input
            className="h-10 rounded-xl"
            value={payoutAccount}
            onChange={(e) => setPayoutAccount(e.target.value)}
            placeholder="JazzCash 0300-1234567 · Name"
          />
        </div>
        <Button type="submit" disabled={savingInfo} variant="outline" className="w-full h-10 rounded-xl text-xs font-bold">
          {savingInfo ? "Saving…" : "Save Personal Details"}
        </Button>
      </form>

      {/* 4. Login Email & Password Security */}
      <form
        onSubmit={handleSaveSecurity}
        className="rounded-2xl border bg-white dark:bg-zinc-900 p-4 space-y-3 shadow-2xs"
      >
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-sky-600" /> Login Email &amp; Password
          </h3>
          <p className="text-[11.5px] text-muted-foreground mt-0.5">
            Enter your current password to change your login email or password.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold">Login Email</Label>
          <Input
            type="email"
            className="h-10 rounded-xl"
            value={newLoginEmail}
            onChange={(e) => setNewLoginEmail(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold flex items-center gap-1">
            <KeyRound className="h-3.5 w-3.5 text-muted-foreground" /> Current Password *
          </Label>
          <Input
            type="password"
            className="h-10 rounded-xl"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Required to confirm changes"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">New Password</Label>
            <Input
              type="password"
              className="h-10 rounded-xl"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 6 chars"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Confirm Password</Label>
            <Input
              type="password"
              className="h-10 rounded-xl"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new"
            />
          </div>
        </div>
        <Button type="submit" disabled={savingSecurity} className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
          {savingSecurity ? "Updating…" : "Update Login Email / Password"}
        </Button>
      </form>
    </div>
  );
}
