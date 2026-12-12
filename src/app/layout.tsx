import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CEQA Permit Review Copilot",
  description: "Evidence-backed CEQA document review and agency coordination for a human reviewer",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
