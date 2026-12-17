import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default (phase: string): NextConfig => ({
  output: "export",
  images: { unoptimized: true },
  // relative asset paths, so the exported page also works from a sub-folder; off in dev, where a
  // relative prefix stops the page from hydrating
  assetPrefix: phase === PHASE_DEVELOPMENT_SERVER ? undefined : "./",
  reactStrictMode: true,
});
