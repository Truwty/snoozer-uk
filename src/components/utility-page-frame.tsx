import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export function UtilityPageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="utility-page-frame shell">
      <SiteHeader />
      <div className="utility-page-frame-content">{children}</div>
      <SiteFooter />
    </div>
  );
}
