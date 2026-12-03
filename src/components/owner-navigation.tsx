"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/shell";

type NavigationItem = { label: string; href: string };
type NavigationGroup = { label: string; items: NavigationItem[] };

const groups: NavigationGroup[] = [
  { label: "Workspace", items: [{ label: "Overview", href: "/owner" }, { label: "Dashboard preferences", href: "/owner/preferences" }] },
  { label: "People", items: [{ label: "Users", href: "/owner/users" }, { label: "Profiles", href: "/owner/profiles" }, { label: "Linked identities", href: "/owner/identities" }] },
  { label: "Trust & safety", items: [{ label: "Moderation", href: "/owner/moderation" }, { label: "Templates", href: "/owner/community-templates" }] },
  { label: "Community", items: [
    { label: "Support inbox", href: "/owner/support" },
    { label: "Announcements", href: "/owner/announcements" },
    { label: "Unified community", href: "/owner/community" },
    { label: "Discord control", href: "/owner/discord" },
    { label: "Yapper control", href: "/owner/yapper" },
  ] },
  { label: "Creator operations", items: [
    { label: "Discovery", href: "/owner/discovery" },
    { label: "Achievements", href: "/owner/achievements" },
    { label: "Badge shop", href: "/owner/achievements/shop" },
    { label: "Premium", href: "/owner/premium" },
    { label: "Gift links", href: "/owner/gifts" },
  ] },
  { label: "Insights", items: [{ label: "Analytics", href: "/owner/analytics" }, { label: "Billing overview", href: "/owner/revenue" }] },
  { label: "Platform operations", items: [
    { label: "Attention inbox", href: "/owner/notifications" },
    { label: "Status management", href: "/owner/status" },
    { label: "Privacy requests", href: "/owner/privacy" },
    { label: "System health", href: "/owner/system" },
    { label: "Infrastructure centre", href: "/owner/infrastructure" },
    { label: "Platform settings", href: "/owner/settings" },
  ] },
  { label: "Product controls", items: [{ label: "Feature management", href: "/owner/features" }, { label: "Seasonal Worlds", href: "/owner/seasonal-worlds" }] },
  { label: "Automation", items: [{ label: "Automation engine", href: "/owner/automations" }] },
  { label: "Security", items: [{ label: "Owner security", href: "/owner/security" }, { label: "Owner registry", href: "/owner/security/registry" }, { label: "Audit log", href: "/owner/audit" }] },
];

function selectedPath(pathname: string, href: string) {
  return href === "/owner" ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

export function OwnerNavigation() {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const navigationId = useId();

  useEffect(() => {
    if (!mobileOpen) return;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusableElements = () => Array.from(
      sidebarRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? []
    ).filter((element) => element.getClientRects().length > 0);

    let focusFrame = 0;
    let focusAttempts = 0;
    const focusDialogWhenVisible = () => {
      const sidebar = sidebarRef.current;
      if (!sidebar) return;

      if (getComputedStyle(sidebar).visibility === "visible") {
        const initialFocus = sidebar.querySelector<HTMLElement>(".owner-sidebar-close") ?? getFocusableElements()[0];
        initialFocus?.focus({ preventScroll: true });
        return;
      }

      focusAttempts += 1;
      if (focusAttempts < 20) focusFrame = window.requestAnimationFrame(focusDialogWhenVisible);
    };
    focusFrame = window.requestAnimationFrame(focusDialogWhenVisible);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = getFocusableElements();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) {
        event.preventDefault();
      } else if (event.shiftKey && (document.activeElement === sidebarRef.current || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === sidebarRef.current || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (focusFrame) window.cancelAnimationFrame(focusFrame);
    };
  }, [mobileOpen]);
  const navigationItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return groups.map((group) => ({
      ...group,
      items: group.items.filter((item) => !needle
        || item.label.toLowerCase().includes(needle)
        || group.label.toLowerCase().includes(needle)),
    })).filter((group) => group.items.length > 0);
  }, [query]);
  const activeHref = groups.flatMap((group) => group.items)
    .filter((item) => selectedPath(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const closeMobile = () => {
    setMobileOpen(false);
    mobileTriggerRef.current?.focus();
  };

  return <>
    <button type="button" ref={mobileTriggerRef} className="owner-mobile-menu" aria-label={mobileOpen ? "Close Owner navigation" : "Open Owner navigation"} aria-expanded={mobileOpen} aria-controls={navigationId} onClick={() => setMobileOpen((value) => !value)}>
      <span aria-hidden="true">{mobileOpen ? "×" : "☰"}</span><span>Owner menu</span>
    </button>
    {mobileOpen && <button type="button" className="owner-sidebar-scrim" aria-label="Close navigation" onClick={closeMobile}/>}
    <aside id={navigationId} ref={sidebarRef} className={mobileOpen ? "owner-sidebar is-mobile-open" : "owner-sidebar"} aria-label="Owner navigation" role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen ? true : undefined} tabIndex={-1}>
      <div className="owner-sidebar-brand">
        <button type="button" className="owner-sidebar-close" aria-label="Close Owner navigation" onClick={closeMobile}>×</button>
        <Brand/>
        <span className="owner-access-mark">OWNER ACCESS / 4.0</span>
      </div>
      <div className="owner-sidebar-intro">
        <span className="owner-live-dot" aria-hidden="true"/>
        <div><strong>Control centre</strong><span>Platform administration</span></div>
      </div>
      <label className="owner-nav-search">
        <span>Search navigation</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a section…" aria-label="Search Owner navigation"/>
      </label>
      <nav aria-label="Owner administration" className="owner-nav">
        {navigationItems.map((group) => <section className="owner-nav-group" key={group.label}>
          <h2>{group.label}</h2>
          <ul>{group.items.map((item) => {
            const active = item.href === activeHref;
            return <li key={item.href}>
              <Link href={item.href} onClick={closeMobile} className={active ? "owner-nav-link is-active" : "owner-nav-link"} aria-current={active ? "page" : undefined}>
                <span>{item.label}</span><span className="owner-nav-indicator" aria-hidden="true"/>
              </Link>
            </li>;
          })}</ul>
        </section>)}
        {navigationItems.length === 0 && <p className="owner-nav-empty">No sections match “{query}”.</p>}
      </nav>
      <div className="owner-sidebar-footer">
        <Link href="/studio">← Return to Studio</Link>
        <span>Privileged actions require Owner MFA.</span>
      </div>
    </aside>
  </>;
}
