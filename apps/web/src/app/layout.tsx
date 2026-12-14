import type { Metadata } from "next";
import { Suspense } from "react";
import { DocViewerHost } from "@/components/doc-viewer";
import { IjTheme } from "@/components/ij-theme";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "intereliJ",
  description: "Shared vault for cross-border religious community funds on Stellar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>
          <IjTheme>
            {/* The header reads the path (it hides on pages with their own shell), so it streams in. */}
            <Suspense fallback={null}>
              <SiteHeader />
            </Suspense>
            {children}
            <DocViewerHost />
          </IjTheme>
        </Providers>
      </body>
    </html>
  );
}
