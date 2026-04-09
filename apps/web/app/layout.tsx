import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Council of AIs",
  description: "Multi-model orchestration MVP",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
