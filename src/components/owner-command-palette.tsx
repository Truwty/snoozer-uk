"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

const commands = [
  { label: "Overview", detail: "Open Owner Control Centre 4.0", href: "/owner", keywords: "dashboard home" },
  { label: "Dashboard preferences", detail: "Customise Owner widgets, date range and pinned pages", href: "/owner/preferences", keywords: "settings personalisation layout widgets" },
  { label: "Infrastructure centre", detail: "Inspect Render service and provider health", href: "/owner/infrastructure", keywords: "render supabase database workers deployments" },
  { label: "Feature management", detail: "Manage feature flags and deterministic rollouts", href: "/owner/features", keywords: "flags rollout releases" },
  { label: "Automation engine", detail: "Manage scheduled Owner reminders and execution history", href: "/owner/automations", keywords: "automation schedule reminders cron" },
  { label: "Unified community", detail: "View Discord, Yapper and support operations together", href: "/owner/community", keywords: "discord yapper tickets community" },
  { label: "Global record search", detail: "Search accounts, profiles and support tickets", href: "/owner/search", keywords: "find lookup search" },
  { label: "Find accounts", detail: "Search user accounts and identity records", href: "/owner/users", keywords: "users search people" },
  { label: "Find profiles", detail: "Search creator profile inventory", href: "/owner/profiles", keywords: "creator pages" },
  { label: "Linked identities", detail: "Inspect verified Discord and Yapper account links", href: "/owner/identities", keywords: "discord yapper oauth connections" },
  { label: "Moderation", detail: "Review reports, cases and appeals", href: "/owner/moderation", keywords: "trust reports safety appeals" },
  { label: "Support inbox", detail: "View Discord and Yapper support tickets", href: "/owner/support", keywords: "tickets help community" },
  { label: "Announcements", detail: "Publish to the website, Discord and Yapper", href: "/owner/announcements", keywords: "community updates posts" },
  { label: "Discord control", detail: "Inspect Discord resources, jobs and tickets", href: "/owner/discord", keywords: "bot server guild" },
  { label: "Yapper control", detail: "Inspect Yapper resources, state and queues", href: "/owner/yapper", keywords: "bot server" },
  { label: "Analytics", detail: "Review profile views and click activity", href: "/owner/analytics", keywords: "insights metrics charts" },
  { label: "Financial centre", detail: "Inspect read-only Stripe reporting and entitlements", href: "/owner/revenue", keywords: "revenue mrr arr invoices premium stripe payments" },
  { label: "Notifications", detail: "Review platform items requiring attention", href: "/owner/notifications", keywords: "alerts inbox queue" },
  { label: "Premium", detail: "Open Premium entitlement administration", href: "/owner/premium", keywords: "plus pro studio billing" },
  { label: "Gift links", detail: "Issue and review Premium gifts", href: "/owner/gifts", keywords: "gifts rewards" },
  { label: "Achievements", detail: "Manage achievement catalogue and awards", href: "/owner/achievements", keywords: "badges recognition" },
  { label: "System health", detail: "Inspect application operations and providers", href: "/owner/system", keywords: "health diagnostics email" },
  { label: "Status management", detail: "Manage incidents and maintenance", href: "/owner/status", keywords: "incident outage maintenance" },
  { label: "Privacy requests", detail: "Review export and deletion requests", href: "/owner/privacy", keywords: "gdpr export delete" },
  { label: "Platform settings", detail: "Manage global feature settings", href: "/owner/settings", keywords: "configuration maintenance" },
  { label: "Owner security", detail: "Review authentication and MFA", href: "/owner/security", keywords: "mfa access auth" },
  { label: "Owner access registry", detail: "Inspect protected platform Owner principals", href: "/owner/security/registry", keywords: "registry roles owners permissions" },
  { label: "Audit log", detail: "Inspect privileged platform operations", href: "/owner/audit", keywords: "history events" },
  { label: "Return to Studio", detail: "Open creator Studio", href: "/studio", keywords: "creator editor" },
];

export function OwnerCommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((item) => (item.label + " " + item.detail + " " + item.keywords).toLowerCase().includes(needle));
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setOpen(true);
      } else if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  return <>
    <button type="button" className="owner-command-trigger" onClick={() => { setQuery(""); setOpen(true); }} aria-haspopup="dialog" aria-expanded={open}>
      <span>Search Owner</span><kbd>Ctrl K</kbd>
    </button>
    {open && <div className="owner-command-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setOpen(false); setQuery(""); } }}>
      <section className="owner-command-dialog" role="dialog" aria-modal="true" aria-label="Owner command palette">
        <label className="owner-command-search">
          <span className="sr-only">Search Owner pages</span>
          <input ref={input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages and actions…" autoComplete="off"/>
          <kbd>ESC</kbd>
        </label>
        <div className="owner-command-results">
          {filtered.map((item) => <Link key={item.href} href={item.href} onClick={() => { setOpen(false); setQuery(""); }} className="owner-command-result">
            <span><strong>{item.label}</strong><small>{item.detail}</small></span><span aria-hidden="true">↗</span>
          </Link>)}
          {filtered.length === 0 && <p className="owner-command-empty">No Owner destinations match that search.</p>}
        </div>
        <footer><span>Navigate with search</span><span>Ctrl K to reopen · Esc to close</span></footer>
      </section>
    </div>}
  </>;
}
