import connectToDatabase from "@/lib/db";
import Release from "@/models/Release";
import { WINDOWS_POS_SCOPE_FILTER } from "@/lib/release";
import { ANDROID_POS_PLATFORM, ANDROID_POS_PRODUCT } from "@/lib/release-signing";
import { extractR2KeyFromUrl, getPresignedDownloadUrl } from "@/lib/r2";

export interface PublicAndroidReleaseInfo {
  id: string;
  version: string;
  versionCode: number | null;
  channel: string;
  sizeBytes: number;
  sha256: string | null;
  changelog: string;
  publishedAt: string | null;
  packageId: string;
  downloadApiUrl: string;
  hasDirectFile: boolean;
}

export interface PublicWindowsReleaseInfo {
  id: string;
  version: string;
  sizeBytes: number;
  changelog: string;
  publishedAt: string | null;
  downloadUrl: string;
}

export function formatReleaseBytes(bytes?: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}

export async function findLatestPublishedAndroidApkDoc(): Promise<any | null> {
  await connectToDatabase();

  const baseFilter = {
    app_type: ANDROID_POS_PRODUCT,
    platform: ANDROID_POS_PLATFORM,
    release_type: "apk",
    status: "published",
    disabled: { $ne: true },
    storage_deleted_at: null,
  };

  // Prefer stable non-prerelease full native APK first
  const stableApk = await Release.findOne({
    ...baseFilter,
    is_prerelease: { $ne: true },
    channel: "stable",
  })
    .sort({ version_code: -1, published_at: -1, created_at: -1 })
    .lean();

  if (stableApk) return stableApk;

  // Fallback to any published non-disabled native APK release
  return Release.findOne(baseFilter)
    .sort({ version_code: -1, published_at: -1, created_at: -1 })
    .lean();
}

export async function resolvePublicReleaseArtifactUrl(
  release: any,
  defaultFilename: string,
  expiresInSeconds = 900
): Promise<string | null> {
  if (!release) return null;

  const objectKey =
    release.object_key ||
    extractR2KeyFromUrl(release.full_package_url) ||
    extractR2KeyFromUrl(release.bundle_url) ||
    extractR2KeyFromUrl(release.storage_path);

  if (objectKey) {
    try {
      const safeName = defaultFilename.replace(/[^a-zA-Z0-9._-]/g, "-");
      return await getPresignedDownloadUrl(objectKey, safeName, expiresInSeconds);
    } catch {
      // Fall through to direct stored URL if R2 env is not configured locally
    }
  }

  const direct = release.full_package_url || release.bundle_url || release.storage_path;
  if (typeof direct === "string" && direct.startsWith("http")) {
    return direct;
  }
  return null;
}

export async function getLatestPublicAndroidPosRelease(): Promise<PublicAndroidReleaseInfo | null> {
  try {
    const doc = await findLatestPublishedAndroidApkDoc();
    if (!doc) return null;
    const hasFile = Boolean(
      doc.object_key || doc.full_package_url || doc.bundle_url || doc.storage_path
    );
    return {
      id: String(doc.id),
      version: String(doc.version || "1.0.0"),
      versionCode: typeof doc.version_code === "number" ? doc.version_code : null,
      channel: String(doc.channel || "stable"),
      sizeBytes: Number(doc.installer_size || 0),
      sha256: doc.sha256 ? String(doc.sha256) : null,
      changelog: typeof doc.changelog === "string" ? doc.changelog.trim() : "",
      publishedAt: doc.published_at
        ? new Date(doc.published_at).toISOString()
        : doc.created_at
          ? new Date(doc.created_at).toISOString()
          : null,
      packageId: String(doc.package_id || "com.aivrasol.pos"),
      downloadApiUrl: "/api/public/download-android-pos",
      hasDirectFile: hasFile,
    };
  } catch {
    return null;
  }
}

export async function getLatestPublicWindowsPosRelease(): Promise<PublicWindowsReleaseInfo | null> {
  try {
    await connectToDatabase();
    const doc: any = await Release.findOne({
      is_prerelease: { $ne: true },
      status: "published",
      disabled: { $ne: true },
      storage_deleted_at: null,
      release_type: "full",
      ...WINDOWS_POS_SCOPE_FILTER,
    })
      .sort({ published_at: -1, created_at: -1 })
      .lean();

    if (!doc) return null;
    const directUrl =
      (await resolvePublicReleaseArtifactUrl(
        doc,
        `AivraSolPOS-v${doc.version || "latest"}-win-x64.zip`,
        1800
      )) ||
      doc.full_package_url ||
      doc.storage_path ||
      "#";

    return {
      id: String(doc.id),
      version: String(doc.version || "1.0.0"),
      sizeBytes: Number(doc.installer_size || 0),
      changelog: typeof doc.changelog === "string" ? doc.changelog.trim() : "",
      publishedAt: doc.published_at ? new Date(doc.published_at).toISOString() : null,
      downloadUrl: directUrl,
    };
  } catch {
    return null;
  }
}
