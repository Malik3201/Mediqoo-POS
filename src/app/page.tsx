import { Header } from "@/components/landing/Header";
import { Hero } from "@/components/landing/Hero";
import { ChallengeAndIntro } from "@/components/landing/ChallengeAndIntro";
import { Features } from "@/components/landing/Features";
import { PakistanAndPricing } from "@/components/landing/PakistanAndPricing";
import { FaqAndFinalCta } from "@/components/landing/FaqAndFinalCta";
import { Footer } from "@/components/landing/Footer";
import { FeedbackModal } from "@/components/landing/FeedbackModal";
import {
  getLatestPublicAndroidPosRelease,
  getLatestPublicWindowsPosRelease,
} from "@/lib/public-releases";

export const revalidate = 60;

export default async function Home() {
  const [androidRelease, windowsRelease] = await Promise.all([
    getLatestPublicAndroidPosRelease(),
    getLatestPublicWindowsPosRelease(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 selection:bg-orange-100 selection:text-[#C2410C]">
      <Header />
      <main className="flex-1">
        <Hero
          androidVersion={androidRelease?.version ?? null}
          windowsVersion={windowsRelease?.version ?? null}
        />
        <ChallengeAndIntro />
        <Features />
        <PakistanAndPricing />
        <FaqAndFinalCta />
      </main>
      <Footer />
      <FeedbackModal />
    </div>
  );
}
