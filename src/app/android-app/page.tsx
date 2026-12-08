import type { Metadata } from "next";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { AndroidDownloadShowcase } from "@/components/landing/AndroidDownloadShowcase";
import {
  formatReleaseBytes,
  getLatestPublicAndroidPosRelease,
} from "@/lib/public-releases";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download AivraSol POS Android App (APK) — Pharmacy Management Software Pakistan",
  description:
    "Download the latest official signed AivraSol Pharmacy POS Android APK. Offline-first pharmacy billing, 42,000+ medicine catalog, purchases, Khata, returns, and LAN sync.",
};

export default async function AndroidAppDownloadPage({
  searchParams,
}: {
  searchParams: Promise<{ unavailable?: string; error?: string }>;
}) {
  const [release, sp] = await Promise.all([
    getLatestPublicAndroidPosRelease(),
    searchParams,
  ]);

  const formattedDate = release?.publishedAt
    ? new Date(release.publishedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const formattedSize = release ? formatReleaseBytes(release.sizeBytes) : "—";
  const statusAlert =
    sp?.unavailable === "1" ? "unavailable" : sp?.error === "1" ? "error" : null;

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 selection:bg-orange-100 selection:text-[#C2410C]">
      <Header />
      <main className="flex-1">
        <AndroidDownloadShowcase
          release={release}
          formattedSize={formattedSize}
          formattedDate={formattedDate}
          statusAlert={statusAlert}
        />
      </main>
      <Footer />
    </div>
  );
}
