import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700"],
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Vaani (वाणी) — Native Hindi Speaking Tutor",
  description:
    "Practice speaking natural, everyday Hindi with a native-sounding Indian AI teacher powered by Sarvam Bulbul & Saaras.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="hi" className={`${jakarta.variable} ${devanagari.variable}`}>
      <body className="antialiased bg-[#FAF7F2] text-[#1C1917] selection:bg-[#D95D39]/20">
        {children}
      </body>
    </html>
  );
}
