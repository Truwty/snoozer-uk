"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { widgetVisitorToken } from "@/lib/widget-visitor";
import type { ProfileWidgets } from "@/lib/profile-widgets";

type TabItem = ProfileWidgets["tabs"]["items"][number];
type UpdateItem = ProfileWidgets["updates"]["items"][number];
type ReactionKey = "heart" | "fire" | "clap" | "sparkles" | "eyes";
const reactionChoices: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: "heart", emoji: "❤️", label: "Love" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "clap", emoji: "👏", label: "Applause" },
  { key: "sparkles", emoji: "✨", label: "Sparkles" },
  { key: "eyes", emoji: "👀", label: "Eyes" },
];
const tokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function ProfileTabsWidget({ heading, items }: { heading: string; items: TabItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = items.find((item) => item.id === activeId) ?? items[0];
  const currentActiveId = active?.id ?? "";
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === "ArrowRight" ? (index + 1) % items.length
      : event.key === "ArrowLeft" ? (index - 1 + items.length) % items.length
      : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const item = items[next];
    if (!item) return;
    setActiveId(item.id);
    buttons.current[item.id]?.focus();
  }
  if (!active) return null;
  return <section className="profile-widget profile-tabs-widget">
    <h2>{heading}</h2>
    <div className="profile-widget-tabs" role="tablist" aria-label={heading}>
      {items.map((item, index) => <button key={item.id} ref={(node) => { buttons.current[item.id] = node; }}
        id={"profile-tab-" + item.id} type="button" role="tab" aria-selected={currentActiveId === item.id}
        aria-controls={"profile-tab-panel-" + item.id} tabIndex={currentActiveId === item.id ? 0 : -1}
        onClick={() => setActiveId(item.id)} onKeyDown={(event) => onKeyDown(event, index)}>{item.title}</button>)}
    </div>
    <div id={"profile-tab-panel-" + active.id} role="tabpanel" aria-labelledby={"profile-tab-" + active.id} className="profile-tab-panel" tabIndex={0}>
      <p>{active.body}</p>
      {active.url && <a className="profile-widget-action" href={active.url} target="_blank" rel="ugc nofollow noreferrer">{active.buttonLabel || "Learn more"} <span aria-hidden="true">↗</span></a>}
    </div>
  </section>;
}

export function CreatorUpdatesWidget({ heading, items }: { heading: string; items: UpdateItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const ordered = [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const visible = expanded ? ordered : ordered.slice(0, 3);
  return <section className="profile-widget profile-updates-widget">
    <h2>{heading}</h2>
    <ol className="profile-updates-list">
      {visible.map((item) => <li key={item.id} data-pinned={item.pinned ? "true" : undefined}>
        {item.pinned && <span className="profile-update-pin">Pinned update</span>}
        <h3>{item.title}</h3>
        <p>{item.body}</p>
        {item.url && <a className="profile-widget-action" href={item.url} target="_blank" rel="ugc nofollow noreferrer">{item.buttonLabel || "Read more"} <span aria-hidden="true">↗</span></a>}
      </li>)}
    </ol>
    {items.length > 3 && <button type="button" className="profile-widget-expand" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      {expanded ? "Show fewer updates" : "Show all " + items.length + " updates"}
    </button>}
  </section>;
}

export function AvailabilityStatusWidget({ heading, status, message, nextAvailableAt, layout }: {
  heading: string; status: "available" | "limited" | "unavailable"; message: string;
  nextAvailableAt: string | null; layout: "compact" | "detailed";
}) {
  const labels = { available: "Available", limited: "Limited availability", unavailable: "Unavailable" };
  const next = nextAvailableAt ? new Date(nextAvailableAt) : null;
  return <section className="profile-widget profile-availability-widget" data-status={status} data-layout={layout}>
    <h2>{heading}</h2>
    <p className="profile-availability-state"><span aria-hidden="true" className="profile-availability-dot"/> {labels[status]}</p>
    {message && <p>{message}</p>}
    {next && Number.isFinite(next.valueOf()) && <p className="profile-availability-next">Next available: <time dateTime={next.toISOString()}>{next.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</time></p>}
  </section>;
}

function readExistingReactionToken(username: string, pageId?: string) {
  try {
    const token = window.localStorage.getItem("snoozer-profile-widget-visitor-v1:reactions:" + username + (pageId ? ":" + pageId : ""));
    return token && tokenPattern.test(token) ? token : null;
  } catch { return null; }
}

type ReactionPayload = { counts: Record<string, number>; total: number; selected: ReactionKey | null };
function isReactionPayload(value: unknown): value is ReactionPayload {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (!record.counts || typeof record.counts !== "object"
    || typeof record.total !== "number" || !Number.isSafeInteger(record.total) || record.total < 0) return false;
  if (record.selected !== null && !reactionChoices.some((choice) => choice.key === record.selected)) return false;
  return reactionChoices.every((choice) => Number.isInteger((record.counts as Record<string, unknown>)[choice.key])
    && Number((record.counts as Record<string, unknown>)[choice.key]) >= 0);
}

export function ProfileReactionsWidget({ username, pageId, heading, style, preview = false }: {
  username: string; pageId?: string; heading: string; style: "compact" | "pills"; preview?: boolean;
}) {
  const [selected, setSelected] = useState<ReactionKey | null>(null);
  const [counts, setCounts] = useState<Record<ReactionKey, number>>({ heart: 0, fire: 0, clap: 0, sparkles: 0, eyes: 0 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const visitorToken = useRef<string | null>(null);

  useEffect(() => {
    if (preview) return;
    const stored = readExistingReactionToken(username, pageId);
    visitorToken.current = stored;
    const query = new URLSearchParams({ username, ...(pageId ? { pageId } : {}) });
    if (stored) query.set("visitorToken", stored);
    const controller = new AbortController();
    void fetch("/api/v1/widgets/reactions?" + query.toString(), { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Reactions are temporarily unavailable.");
        const payload: unknown = await response.json();
        if (!isReactionPayload(payload)) throw new Error("Reaction response invalid.");
        if (!controller.signal.aborted) {
          setCounts(payload.counts as Record<ReactionKey, number>);
          setSelected(payload.selected);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setNotice("Reactions are temporarily unavailable."); });
    return () => controller.abort();
  }, [username, pageId, preview]);

  async function chooseReaction(key: ReactionKey) {
    if (preview || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const token = visitorToken.current ?? widgetVisitorToken("reactions:" + username + (pageId ? ":" + pageId : ""));
      visitorToken.current = token;
      const reaction = selected === key ? null : key;
      const response = await fetch("/api/v1/widgets/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, ...(pageId ? { pageId } : {}), visitorToken: token, reaction }),
      });
      const payload: unknown = await response.json();
      if (response.status === 429) throw new Error("You've reacted recently. Try again in a moment.");
      if (response.status === 404) throw new Error("Reactions are no longer available on this profile.");
      if (!response.ok || !isReactionPayload(payload)) throw new Error("Your reaction could not be saved.");
      setCounts(payload.counts as Record<ReactionKey, number>);
      setSelected(payload.selected);
      setNotice(reaction ? "Reaction added." : "Reaction removed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your reaction could not be saved.");
    } finally { setBusy(false); }
  }

  return <section className="profile-widget profile-reactions-widget" data-style={style}>
    <h2>{heading}</h2>
    <div className="profile-reaction-list" aria-label="Profile reactions">
      {reactionChoices.map((choice) => <button key={choice.key} type="button" disabled={busy || preview}
        aria-label={choice.label + " reaction, " + counts[choice.key] + " total"}
        aria-pressed={selected === choice.key} data-selected={selected === choice.key ? "true" : undefined}
        onClick={() => void chooseReaction(choice.key)}>
        <span aria-hidden="true">{choice.emoji}</span><strong>{counts[choice.key]}</strong>
      </button>)}
    </div>
    {notice && <p className="profile-widget-status" role="status" aria-live="polite">{notice}</p>}
    <p className="profile-widget-footnote">One active reaction per browser for this profile. This is not a count of unique people.</p>
  </section>;
}
