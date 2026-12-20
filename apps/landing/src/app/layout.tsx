import type { Metadata, Viewport } from "next";
import "@fontsource-variable/urbanist";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";
import { AppLeaveLoader } from "@/components/ui/app-leave-loader";
import { LogoLoader } from "@/components/ui/logo-loader";

export const metadata: Metadata = {
  title: "intereliJ",
  description:
    "Donations from abroad are held per stage of work, released once 2 of 3 board members approve, then paid out in local currency to the store or contractor.",
  openGraph: {
    title: "intereliJ: diaspora giving for houses of worship in Asia Pacific",
    description: "Per-stage escrow on Stellar, 2-of-3 board approval, local-currency payouts (rupiah through Gaian today).",
    type: "website",
    images: ["share.jpg"],
  },
  twitter: { card: "summary_large_image" },
  other: { "page-type": "software", "site-kind": "software" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f9f8",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // the inline script below adds m-enter before React hydrates, on purpose
    <html lang="en" data-type="software" data-radius="soft" data-buttons="tonal" suppressHydrationWarning>
      <head>
        {/* the hero's words wait for the entrance instead of flashing (motion.md); 700 ms at most, plus the
            850 ms logo splash on the first visit of a session */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var h=document.documentElement,w=0;h.classList.add('m-enter');try{if(!sessionStorage.getItem('ij-splash')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){sessionStorage.setItem('ij-splash','1');h.classList.add('splash');w=850;setTimeout(function(){h.classList.remove('splash')},1400)}}catch(e){}setTimeout(function(){h.classList.add('m-enter-done')},700+w)})()",
          }}
        />
      </head>
      <body>
        <div className="ij-splash" aria-hidden="true">
          <LogoLoader inline size={72} />
        </div>
        {children}
        <AppLeaveLoader />
      </body>
    </html>
  );
}
