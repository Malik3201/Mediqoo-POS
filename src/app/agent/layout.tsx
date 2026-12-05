import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Sales Agent Panel · AivraSol",
  description: "Mobile-first 3-Day Trial & Commission panel for AivraSol Sales Agents.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-foreground antialiased">
      {children}
    </div>
  );
}
