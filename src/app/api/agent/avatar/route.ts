import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import Profile from "@/models/Profile";
import { AdminAuthError, requireAdminRequest } from "@/lib/admin-auth";
import { uploadBufferToR2, deleteR2Object, extractR2KeyFromUrl } from "@/lib/r2";

export const dynamic = "force-dynamic";

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIMES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

function hasValidImageMagic(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/png") {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === "image/jpeg" || mime === "image/jpg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/webp") {
    return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    const actor = await requireAdminRequest(req, { allowSalesAgent: true });
    await connectToDatabase();

    const body = await req.json().catch(() => null);
    const requestedAgentId =
      actor.isSuperAdmin && typeof body?.agent_id === "string" && body.agent_id.trim()
        ? body.agent_id.trim()
        : actor.userId;

    if (requestedAgentId === "master-admin") {
      return NextResponse.json({ ok: false, error: "Cannot upload avatar for master-admin." }, { status: 400 });
    }

    const dataUrl = String(body?.data_url || "").trim();
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
    if (!match) {
      return NextResponse.json(
        { ok: false, error: "Please upload a valid PNG, JPG, or WebP image." },
        { status: 400 }
      );
    }

    const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
    const ext = ALLOWED_MIMES[mime];
    const buffer = Buffer.from(match[2], "base64");
    if (!ext || buffer.length === 0 || buffer.length > MAX_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Profile photo must be under 2 MB." },
        { status: 400 }
      );
    }
    if (!hasValidImageMagic(buffer, mime)) {
      return NextResponse.json(
        { ok: false, error: "Invalid image file contents." },
        { status: 400 }
      );
    }

    const profile: any = await Profile.findOne({ id: requestedAgentId });
    if (!profile) {
      return NextResponse.json({ ok: false, error: "Agent profile not found." }, { status: 404 });
    }

    const oldR2Key = extractR2KeyFromUrl(profile.avatar_url);
    let storedUrl: string | null = null;
    const publicBase = String(process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

    if (publicBase && process.env.R2_ENDPOINT && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) {
      try {
        const safeId = requestedAgentId.replace(/[^a-zA-Z0-9_-]/g, "");
        const objectKey = `avatars/agents/${safeId}-${Date.now()}.${ext}`;
        await uploadBufferToR2(objectKey, buffer, mime);
        storedUrl = `${publicBase}/${objectKey}`;
      } catch (e: any) {
        console.warn("[agent/avatar] R2 upload fallback to data URL:", e?.message || e);
      }
    }

    if (!storedUrl) {
      // Compact data-URL fallback (client canvas downscales to 360px JPEG ~25-80KB)
      if (buffer.length > 450 * 1024) {
        return NextResponse.json(
          { ok: false, error: "Image is too large after processing; please choose a smaller photo." },
          { status: 400 }
        );
      }
      storedUrl = `data:${mime};base64,${buffer.toString("base64")}`;
    }

    profile.avatar_url = storedUrl;
    await profile.save();

    if (oldR2Key && oldR2Key.startsWith("avatars/")) {
      void deleteR2Object(oldR2Key).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      avatar_url: storedUrl,
    });
  } catch (err: any) {
    const status = err instanceof AdminAuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err?.message || "Failed to upload avatar" }, { status });
  }
}
