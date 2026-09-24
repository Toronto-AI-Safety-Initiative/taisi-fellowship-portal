import type { Metadata } from "next";
import { Libre_Franklin } from "next/font/google";
import ReportProblem from "@/components/ReportProblem";
import "./globals.css";

const font = Libre_Franklin({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "TAISI Fellowship Portal",
  description: "Readings, notes and attendance for the TAISI AI safety fellowship.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body className="min-h-screen">
        {children}
        <ReportProblem />
      </body>
    </html>
  );
}
