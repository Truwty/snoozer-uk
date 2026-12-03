import type { ReactNode } from "react";
import "../discovery-form-controls.css";
import "./owner-discovery.css";
import "./owner-refresh.css";
import "./seasonal-worlds/seasonal-worlds.css";
import "./owner-control-centre.css";
import { requireOwner } from "@/lib/owner/auth";
import { OwnerNavigation } from "@/components/owner-navigation";
import { OwnerCommandPalette } from "@/components/owner-command-palette";

export const dynamic = "force-dynamic";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  await requireOwner();
  return <div className="owner-admin-shell">
    <OwnerNavigation/>
    <div className="owner-admin-main">
      <div className="owner-admin-topline">
        <span>PLATFORM CONTROL / SNOOZER 4.0</span>
        <span><i aria-hidden="true"/> OWNER SESSION</span>
      </div>
      <div className="owner-admin-utility">
        <form action="/owner/search" className="owner-global-search">
          <label className="sr-only" htmlFor="owner-global-search">Search Owner records</label>
          <input id="owner-global-search" type="search" name="q" minLength={2} maxLength={120} placeholder="Search accounts, profiles, tickets…"/>
          <button className="button button-small" type="submit">Search</button>
        </form>
        <OwnerCommandPalette/>
      </div>
      {children}
    </div>
  </div>;
}
