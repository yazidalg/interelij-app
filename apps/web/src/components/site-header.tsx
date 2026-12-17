"use client";

import { usePathname } from "next/navigation";
import { GlobalNav } from "@/components/proto/global-nav";

// The plain pages (public dashboard, lookup, login, new program) get the shared top bar here. The start page, the
// donor app (/give, house and program pages) and the steward board render it inside their own shells.
const OWN_SHELL = (path: string) =>
  path === "/" || path.startsWith("/give") || path.startsWith("/board") || path.startsWith("/houses/") || (path.startsWith("/programs/") && path !== "/programs/new");

export function SiteHeader() {
  const path = usePathname();
  if (OWN_SHELL(path)) return null;
  return <GlobalNav className="gn-site" />;
}
