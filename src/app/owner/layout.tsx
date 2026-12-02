import type { ReactNode } from "react";
import "../discovery-form-controls.css";
import "./owner-discovery.css";
import "./owner-refresh.css";
import "./owner-control-centre.css";
import { requireOwner } from "@/lib/owner/auth";
import { OwnerNavigation } from "@/components/owner-navigation";

export const dynamic = "force-dynamic";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  return <div className="owner-admin-shell">
    <OwnerNavigation/>
    <div className="owner-admin-main">
      <div className="owner-admin-topline">
        <span>PLATFORM CONTROL / SNOOZER 3.0</span>
        <span><i aria-hidden="true"/> OWNER SESSION</span>
      </div>
      {children}
    </div>
  </div>;
}
