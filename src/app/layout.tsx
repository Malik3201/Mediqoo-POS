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
  title: "AivraSolPOS — Pharmacy Management Software in Pakistan",
  description:
    "AivraSolPOS is an advanced pharmacy POS and medical store management software built for pharmacies in Pakistan. Billing, 42,000+ medicine catalog, smart purchasing, Khata, Owner App, Mobile App & AI Assistant.",
  keywords: [
    "Pharmacy Management Software in Pakistan",
    "Pharmacy POS Software Pakistan",
    "Medical Store Software Pakistan",
    "AivraSolPOS",
    "Pharmacy Billing Software",
    "Medicine Inventory Software",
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
