"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

type Labels = {
  help: string;
  templates: string;
  discover: string;
  leaderboard: string;
  pricing: string;
};

const destinations = [
  { href: "/help", key: "help" },
  { href: "/templates", key: "templates" },
  { href: "/discover", key: "discover" },
  { href: "/leaderboard", key: "leaderboard" },
  { href: "/pricing", key: "pricing" },
] as const;

export function SiteNavigation({
  labels,
  showFeatures = false,
  featuresLabel = "Features",
}: {
  labels: Labels;
  showFeatures?: boolean;
  featuresLabel?: string;
}) {
  const pathname = usePathname();
  const menuId = useId();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const closeOnHistoryNavigation = () => setOpenPath(null);
    window.addEventListener("popstate", closeOnHistoryNavigation);
    return () => window.removeEventListener("popstate", closeOnHistoryNavigation);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPath(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const closeMenu = () => setOpenPath(null);
  const active = (href: string) => href.startsWith("#") ? false : pathname === href || pathname.startsWith(href + "/");
  const items = [
    ...(showFeatures ? [{ href: "#features", label: featuresLabel }] : []),
    ...destinations.map((item) => ({ href: item.href, label: labels[item.key] })),
    { href: "/events", label: "Seasonal events" },
  ];

  return (
    <div className="snoozer-nav-wrap">
      <button
        ref={triggerRef}
        className="snoozer-mobile-menu-trigger"
        type="button"
        aria-label={open ? "Close site navigation" : "Open site navigation"}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenPath((value) => value === pathname ? null : pathname)}
      >
        <span className={open ? "snoozer-menu-glyph is-open" : "snoozer-menu-glyph"} aria-hidden="true">
          <i /><i /><i />
        </span>
        <span className="snoozer-mobile-menu-label">Menu</span>
      </button>

      <nav
        id={menuId}
        className={"snoozer-header-links" + (open ? " is-open" : "")}
        aria-label="Primary navigation"
        data-open={open ? "true" : "false"}
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active(item.href) ? "page" : undefined}
            onClick={closeMenu}
          >
            {item.label}
          </Link>
        ))}
        <a
          className="discord-server-button"
          href="https://discord.gg/PVk9UskfjD"
          target="_blank"
          rel="noopener noreferrer"
          onClick={closeMenu}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
            <path d="M7.5 6.1a16.9 16.9 0 0 1 9 0l.7 1.2c.9.3 1.8.7 2.6 1.2l1.1 7.2a2 2 0 0 1-1.1 2.1l-2.2 1.1-1.1-1.7c.7-.2 1.3-.6 1.8-1a13.8 13.8 0 0 1-12.6 0c.5.4 1.1.8 1.8 1l-1.1 1.7-2.2-1.1a2 2 0 0 1-1.1-2.1l1.1-7.2c.8-.5 1.7-.9 2.6-1.2l.7-1.2Zm2.1 5.1a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Zm4.8 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5Z"/>
          </svg>
          <span>Join Discord</span>
        </a>
        <a
          className="yapper-server-button"
          href="https://yapin.gg/invite/SNZR"
          target="_blank"
          rel="noopener noreferrer"
          onClick={closeMenu}
        >
          <span>Join Yapper</span>
        </a>
      </nav>
    </div>
  );
}
