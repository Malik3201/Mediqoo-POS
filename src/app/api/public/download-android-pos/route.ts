import { NextRequest, NextResponse } from "next/server";
import {
  findLatestPublishedAndroidApkDoc,
  resolvePublicReleaseArtifactUrl,
} from "@/lib/public-releases";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/download-android-pos
 * Serves the latest published full native Android POS APK uploaded in Admin Releases.
 * Pass ?meta=1 to inspect JSON metadata instead of redirecting to the APK download.
 */
export async function GET(req: NextRequest) {
  try {
    const release = await findLatestPublishedAndroidApkDoc();
    const wantsMeta = req.nextUrl.searchParams.get("meta") === "1";

    if (!release) {
      if (wantsMeta) {
        return NextResponse.json(
          { ok: false, available: false, error: "No published Android POS APK release found." },
          { status: 404 }
        );
      }
      return NextResponse.redirect(new URL("/android-app?unavailable=1", req.url), 302);
    }

    const filename = `AivraSol-POS-v${String(release.version || "latest").replace(/[^0-9A-Za-z._-]/g, "_")}.apk`;

    if (wantsMeta) {
      return NextResponse.json({
        ok: true,
        available: true,
        id: release.id,
        version: release.version,
        versionCode: release.version_code ?? null,
        channel: release.channel || "stable",
        sizeBytes: Number(release.installer_size || 0),
        sha256: release.sha256 || null,
        changelog: release.changelog || "",
        publishedAt: release.published_at || release.created_at || null,
        filename,
        downloadUrl: "/api/public/download-android-pos",
      });
    }

    const signedUrl = await resolvePublicReleaseArtifactUrl(release, filename, 900);
    if (!signedUrl) {
      return NextResponse.redirect(new URL("/android-app?unavailable=1", req.url), 302);
    }

    const res = NextResponse.redirect(signedUrl, 302);
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  } catch (err: any) {
    console.error("[public/download-android-pos] failed:", err);
    if (req.nextUrl.searchParams.get("meta") === "1") {
      return NextResponse.json(
        { ok: false, error: err?.message || "Failed resolving Android POS release." },
        { status: 500 }
      );
    }
    return NextResponse.redirect(new URL("/android-app?error=1", req.url), 302);
  }
}
