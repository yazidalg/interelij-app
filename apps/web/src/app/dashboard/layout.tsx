import { DM_Mono, Urbanist } from "next/font/google";
import type { ReactNode } from "react";
import "./dashboard.css";

// The prototype's (and landing page's) type: Urbanist for text, DM Mono for numbers.
const urbanist = Urbanist({ subsets: ["latin"], variable: "--font-urbanist" });
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono" });

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <div className={`ij-dash ${urbanist.variable} ${dmMono.variable}`}>{children}</div>;
}
