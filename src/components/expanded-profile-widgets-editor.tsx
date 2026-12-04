"use client";
import { useState } from "react";
import type { ProfileWidgetKind, ProfileWidgets } from "@/lib/profile-widgets";

const labels: Record<ProfileWidgetKind, string> = {
  guestbook: "Guestbook", testimonials: "Testimonials", poll: "Poll", faq: "FAQ", tabs: "Tabbed Content", updates: "Creator Updates", availability: "Availability", reactions: "Profile Reactions",
  events: "Events & Schedule", progress: "Project Progress", timeline: "Milestone Timeline", team: "Team & Credits",
};
function newId() { return crypto.randomUUID(); }
function localDateTime(value: string) { const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
function toIso(value: string, fallback: string) { return value ? new Date(value).toISOString() : fallback; }
function defaultDate() { return new Date(Date.now() + 86400000).toISOString(); }

export function ExpandedProfileWidgetsEditor({ value, onChange }: { value: ProfileWidgets; onChange: (next: ProfileWidgets) => void }) {
  const [dragged, setDragged] = useState<ProfileWidgetKind | null>(null);
  const [query, setQuery] = useState("");
  function patchEvents(patch: Partial<ProfileWidgets["events"]>) { onChange({ ...value, events: { ...value.events, ...patch } }); }
  function patchProgress(patch: Partial<ProfileWidgets["progress"]>) { onChange({ ...value, progress: { ...value.progress, ...patch } }); }
  function patchTimeline(patch: Partial<ProfileWidgets["timeline"]>) { onChange({ ...value, timeline: { ...value.timeline, ...patch } }); }
  function patchTeam(patch: Partial<ProfileWidgets["team"]>) { onChange({ ...value, team: { ...value.team, ...patch } }); }
  function moveWidget(from: ProfileWidgetKind, to: ProfileWidgetKind) {
    if (from === to) return;
    const order = [...value.order]; const fromIndex = order.indexOf(from); const toIndex = order.indexOf(to);
    if (fromIndex < 0 || toIndex < 0) return;
    const moved = order.splice(fromIndex, 1)[0]; order.splice(toIndex, 0, moved); onChange({ ...value, order });
  }
  function moveBy(kind: ProfileWidgetKind, delta: -1 | 1) { const index = value.order.indexOf(kind); const target = value.order[index + delta]; if (target) moveWidget(kind, target); }
  function setWidth(kind: ProfileWidgetKind, width: ProfileWidgets["layout"]["widths"][ProfileWidgetKind]) { onChange({ ...value, layout: { ...value.layout, widths: { ...value.layout.widths, [kind]: width } } }); }
  function setAlignment(kind: ProfileWidgetKind, alignment: ProfileWidgets["layout"]["alignments"][ProfileWidgetKind]) { onChange({ ...value, layout: { ...value.layout, alignments: { ...value.layout.alignments, [kind]: alignment } } }); }
  const newKinds: ProfileWidgetKind[] = ["events", "progress", "timeline", "team"];
  const visibleKinds = newKinds.filter((kind) => labels[kind].toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="expanded-widget-studio stack">
    <section className="expanded-widget-library stack" aria-labelledby="expanded-widget-library-title">
      <header><p className="eyebrow">WIDGET LIBRARY</p><h3 id="expanded-widget-library-title">New widgets</h3><p className="muted">Add these modules to your profile. All twelve widget types remain available on every Snoozer plan. Changes become public only after publishing.</p></header>
      <label className="expanded-widget-search">Search widgets<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a new widget"/></label>
      <div className="expanded-widget-library-grid">
        {visibleKinds.includes("events") && <article><div><strong>Events & Schedule</strong><p>Upcoming dates, times, locations and public event details.</p></div><label className="check"><input type="checkbox" checked={value.events.enabled} onChange={(event) => patchEvents({ enabled: event.target.checked })}/> Enable</label></article>}
        {visibleKinds.includes("progress") && <article><div><strong>Project Progress</strong><p>Creator-managed project progress and targets.</p></div><label className="check"><input type="checkbox" checked={value.progress.enabled} onChange={(event) => patchProgress({ enabled: event.target.checked })}/> Enable</label></article>}
        {visibleKinds.includes("timeline") && <article><div><strong>Milestone Timeline</strong><p>Completed, current and upcoming milestones.</p></div><label className="check"><input type="checkbox" checked={value.timeline.enabled} onChange={(event) => patchTimeline({ enabled: event.target.checked })}/> Enable</label></article>}
        {visibleKinds.includes("team") && <article><div><strong>Team & Credits</strong><p>Credit collaborators, contributors and teammates.</p></div><label className="check"><input type="checkbox" checked={value.team.enabled} onChange={(event) => patchTeam({ enabled: event.target.checked })}/> Enable</label></article>}
        {!visibleKinds.length && <p className="muted">No widgets match that search.</p>}
      </div>
    </section>
    <section className="expanded-widget-canvas stack" aria-labelledby="expanded-widget-canvas-title">
      <header><p className="eyebrow">VISUAL PAGE LAYOUT</p><h3 id="expanded-widget-canvas-title">Widget Canvas</h3><p className="muted">Drag an item to reorder it. Use Up and Down for keyboard or touch alternatives. Choose a width and alignment for every widget.</p></header>
      <div className="expanded-widget-layout-controls">
        <label>Layout preset<select value={value.layout.preset} onChange={(event) => onChange({ ...value, layout: { ...value.layout, preset: event.target.value as ProfileWidgets["layout"]["preset"] } })}>
          <option value="stacked">Stacked · single column</option><option value="split">Split · two columns</option><option value="grid">Grid · three columns</option><option value="editorial">Editorial · feature + secondary</option><option value="compact">Compact · denser two-column</option>
        </select></label>
        <label>Widget spacing<select value={value.layout.spacing} onChange={(event) => onChange({ ...value, layout: { ...value.layout, spacing: event.target.value as ProfileWidgets["layout"]["spacing"] } })}><option value="compact">Compact</option><option value="balanced">Balanced</option><option value="spacious">Spacious</option></select></label>
      </div>
      <ol className="expanded-widget-order-list">{value.order.map((kind, index) => <li key={kind} draggable data-dragging={dragged === kind}
        onDragStart={(event) => { setDragged(kind); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", kind); }}
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
        onDrop={(event) => { event.preventDefault(); const source = dragged ?? event.dataTransfer.getData("text/plain") as ProfileWidgetKind; moveWidget(source, kind); setDragged(null); }}
        onDragEnd={() => setDragged(null)}>
        <div className="expanded-widget-order-title"><span aria-hidden="true">⠿</span><strong>{String(index + 1).padStart(2, "0")}</strong>{labels[kind]}<small>{value[kind].enabled ? "Enabled" : "Disabled"}</small></div>
        <div className="expanded-widget-order-controls">
          <label>Width<select aria-label={labels[kind] + " width"} value={value.layout.widths[kind]} onChange={(event) => setWidth(kind, event.target.value as ProfileWidgets["layout"]["widths"][ProfileWidgetKind])}><option value="full">Full</option><option value="half">Half</option><option value="third">Third</option></select></label>
          <label>Alignment<select aria-label={labels[kind] + " alignment"} value={value.layout.alignments[kind]} onChange={(event) => setAlignment(kind, event.target.value as ProfileWidgets["layout"]["alignments"][ProfileWidgetKind])}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
          <button className="button small" type="button" disabled={index === 0} aria-label={"Move " + labels[kind] + " up"} onClick={() => moveBy(kind, -1)}>Up</button>
          <button className="button small" type="button" disabled={index === value.order.length - 1} aria-label={"Move " + labels[kind] + " down"} onClick={() => moveBy(kind, 1)}>Down</button>
        </div>
      </li>)}</ol>
    </section>
    <section className="expanded-widget-editors stack" aria-labelledby="expanded-widget-editors-title">
      <header><p className="eyebrow">CONTENT SETTINGS</p><h3 id="expanded-widget-editors-title">Configure new widgets</h3></header>
      <fieldset className="expanded-widget-config stack" disabled={!value.events.enabled}><legend>Events & Schedule</legend>
        <label>Heading<input maxLength={80} value={value.events.heading} onChange={(event) => patchEvents({ heading: event.target.value })}/></label>
        <label>Presentation<select value={value.events.presentation} onChange={(event) => patchEvents({ presentation: event.target.value as ProfileWidgets["events"]["presentation"] })}><option value="cards">Event cards</option><option value="list">Compact list</option></select></label>
        {value.events.items.map((item, index) => <article className="expanded-widget-item" key={item.id}><h4>Event {index + 1}</h4>
          <label>Title<input maxLength={80} value={item.title} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, title: event.target.value } : row) })}/></label>
          <label>Description<textarea rows={2} maxLength={240} value={item.description} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, description: event.target.value } : row) })}/></label>
          <label>Date and time (device timezone)<input type="datetime-local" value={localDateTime(item.startsAt)} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, startsAt: toIso(event.target.value, row.startsAt) } : row) })}/></label>
          <label>Display timezone<input maxLength={80} value={item.timezone} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, timezone: event.target.value } : row) })}/></label>
          <label>Location<input maxLength={120} value={item.location} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, location: event.target.value } : row) })}/></label>
          <label>Event link (HTTP/HTTPS)<input type="url" maxLength={2048} value={item.url ?? ""} onChange={(event) => patchEvents({ items: value.events.items.map((row) => row.id === item.id ? { ...row, url: event.target.value || undefined } : row) })}/></label>
          <button className="button small" type="button" onClick={() => patchEvents({ items: value.events.items.filter((row) => row.id !== item.id) })}>Remove event</button>
        </article>)}
        <button className="button small" type="button" disabled={value.events.items.length >= 8} onClick={() => patchEvents({ items: [...value.events.items, { id: newId(), title: "", description: "", startsAt: defaultDate(), timezone: "Europe/London", location: "" }] })}>Add event</button>
      </fieldset>
      <fieldset className="expanded-widget-config stack" disabled={!value.progress.enabled}><legend>Project Progress</legend>
        <label>Heading<input maxLength={80} value={value.progress.heading} onChange={(event) => patchProgress({ heading: event.target.value })}/></label>
        <label>Presentation<select value={value.progress.presentation} onChange={(event) => patchProgress({ presentation: event.target.value as ProfileWidgets["progress"]["presentation"] })}><option value="bar">Progress bars</option><option value="ring">Progress indicators</option><option value="number">Numbers only</option></select></label>
        {value.progress.items.map((item, index) => <article className="expanded-widget-item" key={item.id}><h4>Project {index + 1}</h4>
          <label>Title<input maxLength={80} value={item.title} onChange={(event) => patchProgress({ items: value.progress.items.map((row) => row.id === item.id ? { ...row, title: event.target.value } : row) })}/></label>
          <label>Description<textarea rows={2} maxLength={160} value={item.description} onChange={(event) => patchProgress({ items: value.progress.items.map((row) => row.id === item.id ? { ...row, description: event.target.value } : row) })}/></label>
          <div className="expanded-widget-number-fields"><label>Current<input type="number" min="0" max="1000000000" step="any" value={item.current} onChange={(event) => patchProgress({ items: value.progress.items.map((row) => row.id === item.id ? { ...row, current: Number(event.target.value) } : row) })}/></label>
            <label>Target<input type="number" min="0.01" max="1000000000" step="any" value={item.target} onChange={(event) => patchProgress({ items: value.progress.items.map((row) => row.id === item.id ? { ...row, target: Number(event.target.value) } : row) })}/></label>
            <label>Unit<input maxLength={20} value={item.unit} onChange={(event) => patchProgress({ items: value.progress.items.map((row) => row.id === item.id ? { ...row, unit: event.target.value } : row) })}/></label></div>
          <button className="button small" type="button" onClick={() => patchProgress({ items: value.progress.items.filter((row) => row.id !== item.id) })}>Remove project</button>
        </article>)}
        <button className="button small" type="button" disabled={value.progress.items.length >= 4} onClick={() => patchProgress({ items: [...value.progress.items, { id: newId(), title: "", description: "", current: 0, target: 100, unit: "%" }] })}>Add project</button>
      </fieldset>
      <fieldset className="expanded-widget-config stack" disabled={!value.timeline.enabled}><legend>Milestone Timeline</legend>
        <label>Heading<input maxLength={80} value={value.timeline.heading} onChange={(event) => patchTimeline({ heading: event.target.value })}/></label>
        <label>Presentation<select value={value.timeline.presentation} onChange={(event) => patchTimeline({ presentation: event.target.value as ProfileWidgets["timeline"]["presentation"] })}><option value="vertical">Vertical</option><option value="horizontal">Horizontal</option></select></label>
        {value.timeline.items.map((item, index) => <article className="expanded-widget-item" key={item.id}><h4>Milestone {index + 1}</h4>
          <label>Title<input maxLength={80} value={item.title} onChange={(event) => patchTimeline({ items: value.timeline.items.map((row) => row.id === item.id ? { ...row, title: event.target.value } : row) })}/></label>
          <label>Description<textarea rows={2} maxLength={240} value={item.description} onChange={(event) => patchTimeline({ items: value.timeline.items.map((row) => row.id === item.id ? { ...row, description: event.target.value } : row) })}/></label>
          <label>Date (device timezone)<input type="datetime-local" value={localDateTime(item.at)} onChange={(event) => patchTimeline({ items: value.timeline.items.map((row) => row.id === item.id ? { ...row, at: toIso(event.target.value, row.at) } : row) })}/></label>
          <label>Status<select value={item.status} onChange={(event) => patchTimeline({ items: value.timeline.items.map((row) => row.id === item.id ? { ...row, status: event.target.value as typeof row.status } : row) })}><option value="completed">Completed</option><option value="in_progress">In progress</option><option value="upcoming">Upcoming</option></select></label>
          <button className="button small" type="button" onClick={() => patchTimeline({ items: value.timeline.items.filter((row) => row.id !== item.id) })}>Remove milestone</button>
        </article>)}
        <button className="button small" type="button" disabled={value.timeline.items.length >= 12} onClick={() => patchTimeline({ items: [...value.timeline.items, { id: newId(), title: "", description: "", at: defaultDate(), status: "upcoming" }] })}>Add milestone</button>
      </fieldset>
      <fieldset className="expanded-widget-config stack" disabled={!value.team.enabled}><legend>Team & Credits</legend>
        <label>Heading<input maxLength={80} value={value.team.heading} onChange={(event) => patchTeam({ heading: event.target.value })}/></label>
        <label>Presentation<select value={value.team.presentation} onChange={(event) => patchTeam({ presentation: event.target.value as ProfileWidgets["team"]["presentation"] })}><option value="grid">Grid</option><option value="list">List</option><option value="compact">Compact</option></select></label>
        {value.team.items.map((item, index) => <article className="expanded-widget-item" key={item.id}><h4>Collaborator {index + 1}</h4>
          <label>Name<input maxLength={80} value={item.name} onChange={(event) => patchTeam({ items: value.team.items.map((row) => row.id === item.id ? { ...row, name: event.target.value } : row) })}/></label>
          <label>Role<input maxLength={80} value={item.role} onChange={(event) => patchTeam({ items: value.team.items.map((row) => row.id === item.id ? { ...row, role: event.target.value } : row) })}/></label>
          <label>Profile or portfolio link (HTTP/HTTPS)<input type="url" maxLength={2048} value={item.url ?? ""} onChange={(event) => patchTeam({ items: value.team.items.map((row) => row.id === item.id ? { ...row, url: event.target.value || undefined } : row) })}/></label>
          <button className="button small" type="button" onClick={() => patchTeam({ items: value.team.items.filter((row) => row.id !== item.id) })}>Remove collaborator</button>
        </article>)}
        <button className="button small" type="button" disabled={value.team.items.length >= 6} onClick={() => patchTeam({ items: [...value.team.items, { id: newId(), name: "", role: "" }] })}>Add collaborator</button>
      </fieldset>
    </section>
    <p className="muted">Events, progress, timelines and credits are creator-provided information, not verified bookings, audits or independent endorsements. Dates are stored as timestamps. Links accept HTTP or HTTPS only.</p>
  </div>;
}