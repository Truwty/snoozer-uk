"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/shell";

const groups = [
  { label: "Workspace", items: [{ label: "Overview", href: "/owner" }] },
  { label: "People & profiles", items: [{ label: "Users", href: "/owner/users" }, { label: "Profiles", href: "/owner/profiles" }] },
  { label: "Trust & safety", items: [{ label: "Moderation", href: "/owner/moderation" }, { label: "Templates", href: "/owner/community-templates" }] },
  { label: "Recognition", items: [{ label: "Achievements", href: "/owner/achievements" }, { label: "Badge shop", href: "/owner/achievements/shop" }] },
  { label: "Discovery & revenue", items: [{ label: "Discovery", href: "/owner/discovery" }, { label: "Premium", href: "/owner/premium" }, { label: "Gift links", href: "/owner/gifts" }] },
  { label: "Operations", items: [
    { label: "Analytics", href: "/owner/analytics" },
    { label: "Status", href: "/owner/status" },
    { label: "Announcements", href: "/owner/announcements" },
    { label: "Privacy requests", href: "/owner/privacy" },
    { label: "Audit log", href: "/owner/audit" },
    { label: "System", href: "/owner/system" },
    { label: "Settings", href: "/owner/settings" },
  ] },
  { label: "Owner access", items: [{ label: "Owner MFA", href: "/owner/security" }] },
] as const;

function selectedPath(pathname: string, href: string) {
  return href === "/owner" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

export function OwnerNavigation() {
  const pathname = usePathname();
  const navigationItems: { label: string; href: string }[] = [];
  for (const group of groups) {
    for (const item of group.items) navigationItems.push({ label: item.label, href: item.href });
  }
  const activeHref = navigationItems
    .filter((item) => selectedPath(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return <aside className="owner-sidebar">
    <div className="owner-sidebar-brand"><Brand/><span className="owner-access-mark">OWNER ACCESS</span></div>
    <div className="owner-sidebar-intro">
      <span className="owner-live-dot" aria-hidden="true"/>
      <div><strong>Control centre</strong><span>Platform administration</span></div>
    </div>
    <nav aria-label="Owner administration" className="owner-nav">
      {groups.map((group) => <section className="owner-nav-group" key={group.label}>
        <h2>{group.label}</h2>
        <ul>{group.items.map((item) => {
          const active = item.href === activeHref;
          return <li key={item.href}>
            <Link href={item.href} className={active ? "owner-nav-link is-active" : "owner-nav-link"} aria-current={active ? "page" : undefined}>
              <span>{item.label}</span><span className="owner-nav-indicator" aria-hidden="true"/>
            </Link>
          </li>;
        })}</ul>
      </section>)}
    </nav>
    <div className="owner-sidebar-footer">
      <Link href="/studio">← Return to Studio</Link>
      <span>Privileged actions require Owner MFA.</span>
    </div>
  </aside>;
}
