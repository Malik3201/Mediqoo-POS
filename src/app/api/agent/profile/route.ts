import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import SalesLead from "@/models/SalesLead";
import AgentCommissionPayout from "@/models/AgentCommissionPayout";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { recordAdminActivity } from "@/lib/audit-logger";
import { VALID_ANIME_AVATAR_IDS, resolveAgentAvatarUrl } from "@/lib/agent-avatars";
import { getAgentNotificationEmail } from "@/lib/sales-agents";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();

    const targetId =
      actor.isSuperAdmin && req.nextUrl.searchParams.get("agent_id")
        ? String(req.nextUrl.searchParams.get("agent_id")).trim()
        : actor.userId;

    const profile: any = await Profile.findOne({ id: targetId }).lean();
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Profile not found." }, { status: 404 });
    }
    const avatar = resolveAgentAvatarUrl(profile);

    return NextResponse.json({
      ok: true,
      profile: {
        id: profile.id,
        agent_code: profile.agent_code || null,
        name: profile.name,
        email: profile.email,
        notification_email: profile.notification_email || "",
        effective_notification_email: getAgentNotificationEmail(profile),
        phone: profile.phone || "",
        city: profile.city || "",
        cnic: profile.cnic || "",
        designation: profile.designation || "Sales Executive",
        payout_account: profile.payout_account || "",
        avatar_url: profile.avatar_url || null,
        anime_avatar_id: profile.anime_avatar_id || avatar.anime.id,
        resolved_avatar: avatar.src,
      },
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load profile" }, { status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();

    if (actor.userId === "master-admin") {
      return NextResponse.json(
        { ok: false, error: "Master Super Admin account settings are managed via server environment." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const profile: any = await Profile.findOne({ id: actor.userId });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Profile not found." }, { status: 404 });
    }

    const changes: string[] = [];
    let requireReauth = false;

    // 1. Optional basic details
    if (typeof body?.name === "string" && body.name.trim().length >= 2 && body.name.trim() !== profile.name) {
      profile.name = body.name.trim().slice(0, 80);
      changes.push("name");
    }
    if (typeof body?.phone === "string") {
      profile.phone = body.phone.trim().slice(0, 40);
      changes.push("phone");
    }
    if (typeof body?.city === "string") {
      profile.city = body.city.trim().slice(0, 60);
      changes.push("city");
    }
    if (typeof body?.cnic === "string") {
      profile.cnic = body.cnic.trim().slice(0, 30);
      changes.push("cnic");
    }
    if (typeof body?.payout_account === "string") {
      profile.payout_account = body.payout_account.trim().slice(0, 140);
      changes.push("payout_account");
    }

    // 2. Notification / Receive Email (no password required to change preference)
    if (typeof body?.notification_email === "string") {
      const notifEmail = body.notification_email.trim().toLowerCase();
      if (notifEmail && !EMAIL_RE.test(notifEmail)) {
        return NextResponse.json(
          { ok: false, error: "Please enter a valid Email Address for receiving notifications." },
          { status: 400 }
        );
      }
      profile.notification_email = notifEmail || undefined;
      changes.push("notification_email");
    }

    // 3. Anime Avatar / Remove custom DP
    if (typeof body?.anime_avatar_id === "string" && body.anime_avatar_id.trim()) {
      const id = body.anime_avatar_id.trim();
      if (!VALID_ANIME_AVATAR_IDS.has(id)) {
        return NextResponse.json({ ok: false, error: "Invalid avatar selection." }, { status: 400 });
      }
      profile.anime_avatar_id = id;
      changes.push("anime_avatar_id");
    }
    if (body?.remove_avatar === true) {
      profile.avatar_url = undefined;
      changes.push("remove_avatar");
    }

    // 4. Sensitive changes (Login Email OR Password) strictly require current password check
    const nextLoginEmail =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const emailChanged = Boolean(nextLoginEmail && nextLoginEmail !== String(profile.email || "").toLowerCase());
    const newPassword = typeof body?.new_password === "string" ? body.new_password : "";
    const passwordChanged = newPassword.length > 0;

    if (emailChanged || passwordChanged) {
      const currentPassword = String(body?.current_password || "");
      if (!currentPassword) {
        return NextResponse.json(
          { ok: false, error: "Current password is required to change your login email or password." },
          { status: 400 }
        );
      }
      if (!profile.password_hash) {
        return NextResponse.json(
          { ok: false, error: "Password verification failed for this account." },
          { status: 400 }
        );
      }
      const match = await bcrypt.compare(currentPassword, profile.password_hash);
      if (!match) {
        return NextResponse.json(
          { ok: false, error: "Current password is incorrect." },
          { status: 401 }
        );
      }

      if (emailChanged) {
        if (!EMAIL_RE.test(nextLoginEmail)) {
          return NextResponse.json(
            { ok: false, error: "Please enter a valid new login email address." },
            { status: 400 }
          );
        }
        const masterEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
        if (masterEmail && nextLoginEmail === masterEmail) {
          return NextResponse.json(
            { ok: false, error: "This email address is reserved." },
            { status: 409 }
          );
        }
        const dup = await Profile.findOne({ email: nextLoginEmail, id: { $ne: profile.id } }).lean();
        if (dup) {
          return NextResponse.json(
            { ok: false, error: "Another account is already using this email address." },
            { status: 409 }
          );
        }
        profile.email = nextLoginEmail;
        changes.push("email");
        requireReauth = true;
      }

      if (passwordChanged) {
        if (newPassword.length < 6) {
          return NextResponse.json(
            { ok: false, error: "New password must be at least 6 characters long." },
            { status: 400 }
          );
        }
        profile.password_hash = await bcrypt.hash(newPassword, 10);
        changes.push("password");
      }
    }

    await profile.save();

    if (changes.includes("name")) {
      await Promise.all([
        SalesLead.updateMany({ agent_user_id: profile.id }, { $set: { agent_name: profile.name } }),
        AgentCommissionPayout.updateMany({ agent_user_id: profile.id }, { $set: { agent_name: profile.name } }),
      ]);
    }

    await recordAdminActivity({
      actor,
      action: "sales_agent.self_profile_update",
      entity_type: "sales_agent",
      entity_id: profile.id,
      summary: `Agent ${profile.agent_code || profile.email} updated profile: ${changes.join(", ") || "none"}`,
      metadata: { changes },
    });

    const avatar = resolveAgentAvatarUrl(profile);
    return NextResponse.json({
      ok: true,
      require_reauth: requireReauth,
      profile: {
        id: profile.id,
        agent_code: profile.agent_code || null,
        name: profile.name,
        email: profile.email,
        notification_email: profile.notification_email || "",
        effective_notification_email: getAgentNotificationEmail(profile),
        phone: profile.phone || "",
        city: profile.city || "",
        cnic: profile.cnic || "",
        designation: profile.designation || "Sales Executive",
        payout_account: profile.payout_account || "",
        avatar_url: profile.avatar_url || null,
        anime_avatar_id: profile.anime_avatar_id || avatar.anime.id,
        resolved_avatar: avatar.src,
      },
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to update profile" }, { status });
  }
}
