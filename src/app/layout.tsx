import type { Metadata } from "next";
import { Instrument_Serif, Plus_Jakarta_Sans, Noto_Sans_Kannada } from "next/font/google";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  variable: "--font-kn",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "SwasthVaani",
    template: "%s · SwasthVaani",
  },
  description: "A voice-first clinic tool for Kannada-speaking patients.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${instrumentSerif.variable} ${plusJakarta.variable} ${notoKannada.variable}`}>
      <body>{children}</body>
    </html>
  );
}
