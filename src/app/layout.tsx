import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SwasthVaani",
  description: "A voice-first clinic tool for Kannada-speaking patients.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
