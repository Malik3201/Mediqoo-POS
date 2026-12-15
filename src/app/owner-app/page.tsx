import type { Metadata } from "next";
import fs from "fs";
import path from "path";
import { Header } from "@/components/landing/Header";
import { Footer } from "@/components/landing/Footer";
import { OwnerAppShowcase } from "@/components/landing/OwnerAppShowcase";
import { formatReleaseBytes } from "@/lib/public-releases";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download AivraSol Owner App (APK) — Remote Pharmacy Monitoring Pakistan",
  description:
    "Download the official AivraSol Owner Portal Android App (APK). Monitor live pharmacy sales, profit, physical cash, bank balances, low-stock & expiry alerts, shifts, and cloud backups remotely.",
};

export default async function OwnerAppDownloadPage() {
  const apkPath = path.join(
    process.cwd(),
    "public",
    "downloads",
    "aivrasolpos_owner_portal.apk"
  );

  let apkAvailable = false;
  let formattedSize = "9.6 MB";
  let formattedDate: string | null = null;

  try {
    if (fs.existsSync(apkPath)) {
      const stat = fs.statSync(apkPath);
      apkAvailable = stat.size > 0;
      formattedSize = formatReleaseBytes(stat.size);
      formattedDate = stat.mtime.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    }
  } catch {
    apkAvailable = false;
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 selection:bg-orange-100 selection:text-[#C2410C]">
      <Header />
      <main className="flex-1">
        <OwnerAppShowcase
          apkAvailable={apkAvailable}
          formattedSize={formattedSize}
          formattedDate={formattedDate}
        />
      </main>
      <Footer />
    </div>
  );
}
