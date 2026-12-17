import type { Metadata, Viewport } from "next";
import "@fontsource-variable/urbanist";
import "@fontsource/dm-mono/400.css";
import "@fontsource/dm-mono/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "intereliJ: diaspora donation escrow for houses of worship in Asia Pacific",
  description:
    "Donations from abroad are held per stage of work, released once 2 of 3 board members approve, then paid out in local currency to the store or contractor.",
  openGraph: {
    title: "intereliJ: diaspora giving for houses of worship in Asia Pacific",
    description: "Per-stage escrow on Stellar, 2-of-3 board approval, local-currency payouts (rupiah through Gaian today).",
    type: "website",
    images: ["share.jpg"],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "favicon.svg" },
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
        {/* the hero's words wait for the entrance instead of flashing (motion.md); 700 ms at most */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.classList.add('m-enter');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},700)",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
