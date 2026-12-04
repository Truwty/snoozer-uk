import { useEffect, useState } from "react";
import type { ProfileWidgets } from "@/lib/profile-widgets";
type EventItem = ProfileWidgets["events"]["items"][number];
type ProgressItem = ProfileWidgets["progress"]["items"][number];
type MilestoneItem = ProfileWidgets["timeline"]["items"][number];
type TeamItem = ProfileWidgets["team"]["items"][number];
function formatDate(value: string, timezone: string) {
  try { return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(value)); }
  catch { return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(value)); }
}
function SafeLink({ href, label }: { href?: string; label: string }) {
  return href ? <a className="profile-widget-action" href={href} target="_blank" rel="ugc nofollow noreferrer">{label}</a> : null;
}
export function EventsScheduleWidget({ heading, items, presentation }: { heading: string; items: EventItem[]; presentation: ProfileWidgets["events"]["presentation"] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); }, []);
  if (!items.length) return null;
  return <section className="profile-widget profile-events-widget" data-presentation={presentation}><h2>{heading}</h2><div className="profile-events-list">{items.map((item) => {
    const past = now !== null && new Date(item.startsAt).getTime() < now;
    return <article className="profile-event-item" key={item.id} data-event-state={past ? "past" : "upcoming"}>
      <div className="profile-event-heading"><h3>{item.title}</h3><span>{now === null ? "Event" : past ? "Past event" : "Upcoming"}</span></div>
      <p className="profile-event-date"><time dateTime={item.startsAt}>{formatDate(item.startsAt, item.timezone)} · {item.timezone}</time></p>
      {item.location && <p className="profile-event-location">{item.location}</p>}{item.description && <p>{item.description}</p>}<SafeLink href={item.url} label="Event details"/>
    </article>;
  })}</div></section>;
}
export function ProjectProgressWidget({ heading, items, presentation }: { heading: string; items: ProgressItem[]; presentation: ProfileWidgets["progress"]["presentation"] }) {
  if (!items.length) return null;
  return <section className="profile-widget profile-progress-widget" data-presentation={presentation}><h2>{heading}</h2><div className="profile-progress-list">{items.map((item) => {
    const percent = Math.max(0, Math.min(100, item.current / item.target * 100));
    const values = item.current.toLocaleString("en-GB") + " / " + item.target.toLocaleString("en-GB") + (item.unit ? " " + item.unit : "");
    return <article className="profile-progress-item" key={item.id}><div className="profile-progress-heading"><h3>{item.title}</h3><strong>{presentation === "number" ? values : Math.round(percent) + "%"}</strong></div>
      {item.description && <p>{item.description}</p>}
      {presentation === "bar" && <div className="profile-progress-track" role="progressbar" aria-label={item.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><span style={{ width: Math.round(percent) + "%" }}/></div>}
      {presentation === "ring" && <div className="profile-progress-ring" role="progressbar" aria-label={item.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><svg viewBox="0 0 36 36" aria-hidden="true"><circle className="profile-progress-ring-track" cx="18" cy="18" r="15.9" pathLength="100"/><circle className="profile-progress-ring-value" cx="18" cy="18" r="15.9" pathLength="100" strokeDasharray="100 100" strokeDashoffset={100 - percent}/></svg><span>{Math.round(percent)}%</span></div>}
      {presentation === "number" && <p className="profile-progress-values">{values}</p>}</article>;
  })}</div></section>;
}
export function MilestoneTimelineWidget({ heading, items, presentation }: { heading: string; items: MilestoneItem[]; presentation: ProfileWidgets["timeline"]["presentation"] }) {
  if (!items.length) return null;
  return <section className="profile-widget profile-timeline-widget" data-presentation={presentation}><h2>{heading}</h2><ol className="profile-milestone-list">{items.map((item) => <li key={item.id} data-milestone-state={item.status}>
    <span className="profile-milestone-marker" aria-hidden="true"/><div className="profile-milestone-copy"><p className="profile-milestone-date"><time dateTime={item.at}>{formatDate(item.at, "UTC")}</time></p>
      <h3>{item.title}</h3>{item.description && <p>{item.description}</p>}<span className="profile-milestone-state">{item.status === "in_progress" ? "In progress" : item.status === "completed" ? "Completed" : "Upcoming"}</span></div>
  </li>)}</ol></section>;
}
export function TeamCreditsWidget({ heading, items, presentation }: { heading: string; items: TeamItem[]; presentation: ProfileWidgets["team"]["presentation"] }) {
  if (!items.length) return null;
  return <section className="profile-widget profile-team-widget" data-presentation={presentation}><h2>{heading}</h2><div className="profile-team-list">{items.map((item) => <article className="profile-team-item" key={item.id}>
    <span className="profile-team-initials" aria-hidden="true">{Array.from(item.name.trim())[0]?.toLocaleUpperCase("en-GB") ?? "?"}</span><div className="profile-team-copy"><h3>{item.name}</h3><p>{item.role}</p></div><SafeLink href={item.url} label="View profile"/>
  </article>)}</div></section>;
}