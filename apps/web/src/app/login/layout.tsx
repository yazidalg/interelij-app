import type { ReactNode } from "react";
import { IjTheme } from "@/components/ij-theme";

export default function ThemedLayout({ children }: { children: ReactNode }) {
  return <IjTheme>{children}</IjTheme>;
}
