"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ProfileQrShare } from "@/components/profile-qr-share";
import { accountLabel, type AccountLocale } from "@/lib/account-locale";
import { matchStudioNavigation, studioNavigationGroups, withStudioProfile } from "@/lib/studio-navigation";

type Props = {
  pageHref?: string;
  pagePublished: boolean;
  accountFooter?: ReactNode;
  locale?: AccountLocale;
};

export function StudioSidebar({ pageHref, pagePublished, accountFooter, locale = "en-US" }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedProfile = searchParams.get("profile");
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const navigationId = useId();
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const mobileOpen = mobileOpenPath === pathname;
  const [collapsed, setCollapsed] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const activeMatch = matchStudioNavigation(pathname);
  const activeGroupId = activeMatch?.group.id;
  const t = (key: string) => accountLabel(locale, key);

  useEffect(() => {
    const closeOnHistoryNavigation = () => setMobileOpenPath(null);
    window.addEventListener("popstate", closeOnHistoryNavigation);
    return () => window.removeEventListener("popstate", closeOnHistoryNavigation);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpenPath(null);
        mobileTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    if (!activeGroupId) return;
    setCollapsedGroups((current) => current.filter((groupId) => groupId !== activeGroupId));
  }, [activeGroupId]);

  const hrefFor = (href: string) => withStudioProfile(href, selectedProfile);
  const isActive = (href: string) => activeMatch?.item.href === href;

  function toggleGroup(groupId: string) {
    setCollapsedGroups((current) => current.includes(groupId)
      ? current.filter((item) => item !== groupId)
      : [...current, groupId]);
  }

  return (
    <aside
      className={"studio-sidebar" + (mobileOpen ? " is-mobile-open" : "") + (collapsed ? " is-collapsed" : "")}
      aria-label="Studio navigation"
    >
      <div className="studio-sidebar-brand-row">
        <Link href={hrefFor("/studio")} className="studio-sidebar-brand">
          <span className="studio-brand-mark" aria-hidden="true">☾</span>
          <span className="studio-brand-word">snoozer<small>STUDIO</small></span>
        </Link>
        <div className="studio-sidebar-tools">
          <button
            type="button"
            className="studio-collapse-menu"
            aria-label={collapsed ? "Expand Studio navigation" : "Collapse Studio navigation"}
            aria-pressed={collapsed}
            title={collapsed ? "Expand navigation" : "Collapse navigation"}
            onClick={() => setCollapsed((value) => !value)}
          >
            <span aria-hidden="true">{collapsed ? "→" : "←"}</span>
          </button>
          <button
            type="button"
            ref={mobileTriggerRef}
            className="studio-mobile-menu"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            aria-controls={navigationId}
            onClick={() => setMobileOpenPath((open) => open === pathname ? null : pathname)}
          >
            {mobileOpen ? "×" : "☰"}
          </button>
        </div>
      </div>

      <nav id={navigationId} className="studio-sidebar-nav" aria-label="Studio sections">
        {studioNavigationGroups.map((group) => {
          const groupId = navigationId + "-" + group.id;
          const expanded = !collapsedGroups.includes(group.id);
          return (
            <section className="studio-sidebar-group" key={group.id}>
              <button
                type="button"
                className={"studio-sidebar-group-trigger" + (expanded ? " is-open" : "")}
                aria-expanded={expanded}
                aria-controls={groupId}
                title={group.label}
                onClick={() => toggleGroup(group.id)}
              >
                <span className="studio-sidebar-icon" aria-hidden="true">{group.icon}</span>
                <span className="studio-nav-copy">{t(group.label)}</span>
                <span className="studio-sidebar-chevron" aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
              </button>
              {expanded && (
                <div id={groupId} className="studio-sidebar-subnav">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={hrefFor(item.href)}
                        title={item.label}
                        className={"studio-sidebar-link" + (active ? " is-active" : "")}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMobileOpenPath(null)}
                      >
                        <span className="studio-sidebar-icon" aria-hidden="true">{item.icon}</span>
                        <span className="studio-nav-copy">{t(item.label)}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </nav>

      <div className="studio-sidebar-footer">
        <div className="studio-help-card">
          <span className="studio-help-mark" aria-hidden="true">?</span>
          <div className="studio-nav-copy">
            <strong>{t("Have a question or need support?")}</strong>
            <span>{t("Guides, answers and support for Snoozer.")}</span>
          </div>
          <Link href="/help" className="studio-help-action">
            {t("Help Centre")} <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="studio-sidebar-page-actions">
          <p className="studio-sidebar-group-label">{t("Check out your page")}</p>
          {pageHref && pagePublished
            ? (
              <Link className="studio-sidebar-page-button" href={pageHref} target="_blank" rel="noreferrer">
                <span aria-hidden="true">↗</span><span className="studio-nav-copy">{t("My Page")}</span>
              </Link>
            )
            : (
              <Link className="studio-sidebar-page-button" href={hrefFor("/studio/customize")}>
                <span aria-hidden="true">＋</span><span className="studio-nav-copy">{t("Customise your page")}</span>
              </Link>
            )}
          {pageHref && pagePublished && <ProfileQrShare profilePath={pageHref} />}
        </div>
        {accountFooter && <div className="studio-sidebar-account-footer">{accountFooter}</div>}
      </div>
    </aside>
  );
}
