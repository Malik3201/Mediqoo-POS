import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AivraSolPOS — Pharmacy Management Software & Mobile POS in Pakistan",
  description:
    "AivraSolPOS is a complete Windows & Android pharmacy POS software built for Pakistan. Retail & wholesale billing, mixed-unit purchasing, 42,000+ medicine catalog, damage & expiry claims, Khata & supplier ledgers, FBR Digital Invoicing & POS integration, 50+ reports, LAN sync, Owner App, AI Assistant & pharmacy online store.",
  keywords: [
    "Pharmacy Management Software in Pakistan",
    "Pharmacy POS Software Pakistan",
    "Medical Store Software Pakistan",
    "AivraSolPOS",
    "Pharmacy Billing Software",
    "Medicine Inventory Software",
    "FBR Integrated Pharmacy POS Pakistan",
    "Android Pharmacy POS App",
    "Medical Store Khata Software",
    "Wholesale Pharmacy Software Pakistan",
    "Barcode Label Printing Pharmacy POS",
    "Pharmacy Online Store Pakistan",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable} scroll-smooth`}>
      <body className={`${inter.className} antialiased`}>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
