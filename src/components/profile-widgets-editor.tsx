"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { ProfileWidgetKind, ProfileWidgets } from "@/lib/profile-widgets";

function newId() { return crypto.randomUUID(); }
function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const widgetLabels: Record<ProfileWidgetKind, string> = {
  guestbook: "Guestbook",
  testimonials: "Testimonials",
  poll: "Poll",
  faq: "FAQ",
  tabs: "Tabbed Content",
  updates: "Creator Updates",
  availability: "Availability",
  reactions: "Profile Reactions",
  events: "Events & Schedule",
  progress: "Project Progress",
  timeline: "Milestone Timeline",
  team: "Team & Credits",
};

export function ProfileWidgetsEditor({ value, onChange }: {
  value: ProfileWidgets;
  onChange: (next: ProfileWidgets) => void;
}) {
  const [activeWidget, setActiveWidget] = useState<ProfileWidgetKind>(value.order[0] ?? "guestbook");
  const tabRefs = useRef<Partial<Record<ProfileWidgetKind, HTMLButtonElement | null>>>({});

  function updateGuestbook(patch: Partial<ProfileWidgets["guestbook"]>) {
    onChange({ ...value, guestbook: { ...value.guestbook, ...patch } });
  }
  function updateTestimonials(patch: Partial<ProfileWidgets["testimonials"]>) {
    onChange({ ...value, testimonials: { ...value.testimonials, ...patch } });
  }
  function updateFaq(patch: Partial<ProfileWidgets["faq"]>) {
    onChange({ ...value, faq: { ...value.faq, ...patch } });
  }
  function updatePoll(patch: Partial<ProfileWidgets["poll"]>, resetVotes = false) {
    onChange({ ...value, poll: { ...value.poll, ...patch, ...(resetVotes ? { id: newId() } : {}) } });
  }
  function updateTabs(patch: Partial<ProfileWidgets["tabs"]>) {
    onChange({ ...value, tabs: { ...value.tabs, ...patch } });
  }
  function updateUpdates(patch: Partial<ProfileWidgets["updates"]>) {
    onChange({ ...value, updates: { ...value.updates, ...patch } });
  }
  function updateAvailability(patch: Partial<ProfileWidgets["availability"]>) {
    onChange({ ...value, availability: { ...value.availability, ...patch } });
  }
  function updateReactions(patch: Partial<ProfileWidgets["reactions"]>) {
    onChange({ ...value, reactions: { ...value.reactions, ...patch } });
  }
  function updatePresentation(patch: Partial<ProfileWidgets["presentation"]>) {
    onChange({ ...value, presentation: { ...value.presentation, ...patch } });
  }
  function moveTab(index: number, direction: -1 | 1) {
    const items = [...value.tabs.items];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    updateTabs({ items });
  }
  function moveUpdate(index: number, direction: -1 | 1) {
    const items = [...value.updates.items];
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    updateUpdates({ items });
  }
  function moveWidget(index: number, direction: -1 | 1) {
    const next = [...value.order];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...value, order: next });
  }

  function readiness(kind: ProfileWidgetKind) {
    if (kind === "guestbook") return {
      state: value.guestbook.enabled ? "configured" : "off",
      label: value.guestbook.enabled ? "Configured" : "Off",
      detail: value.guestbook.submissionsOpen ? "Submission setting: open" : "Submission setting: closed",
      count: value.guestbook.maxEntries + " max approved entries",
    };
    if (kind === "testimonials") {
      const items = value.testimonials.items;
      const ready = items.length > 0 && items.every((item) => item.quote.trim() && item.author.trim());
      return { state: !value.testimonials.enabled ? "off" : ready ? "ready" : "incomplete",
        label: !value.testimonials.enabled ? "Off" : ready ? "Ready" : "Needs content",
        detail: items.length + " of 6 entries", count: items.length + "/6 testimonials" };
    }
    if (kind === "poll") {
      const labels = value.poll.options.map((option) => option.label.trim().toLocaleLowerCase("en-GB")).filter(Boolean);
      const ready = value.poll.question.trim().length >= 5 && value.poll.options.length >= 2
        && value.poll.options.length <= 6 && labels.length === value.poll.options.length && new Set(labels).size === labels.length;
      return { state: !value.poll.enabled ? "off" : ready ? "ready" : "incomplete",
        label: !value.poll.enabled ? "Off" : ready ? "Ready" : "Needs setup",
        detail: value.poll.open ? "Voting setting: open" : "Voting setting: closed",
        count: value.poll.options.length + "/6 choices" };
    }
    if (kind === "faq") {
      const items = value.faq.items;
      const ready = items.length > 0 && items.every((item) => item.question.trim() && item.answer.trim());
      return { state: !value.faq.enabled ? "off" : ready ? "ready" : "incomplete",
        label: !value.faq.enabled ? "Off" : ready ? "Ready" : "Needs content",
        detail: items.length + " of 10 questions", count: items.length + "/10 questions" };
    }
    if (kind === "tabs") {
      const ready = value.tabs.items.length > 0 && value.tabs.items.every((item) => item.title.trim() && item.body.trim());
      return { state: !value.tabs.enabled ? "off" : ready ? "ready" : "incomplete",
        label: !value.tabs.enabled ? "Off" : ready ? "Ready" : "Needs content",
        detail: value.tabs.items.length + " of 5 tabs", count: value.tabs.items.length + "/5 tabs" };
    }
    if (kind === "updates") {
      const ready = value.updates.items.length > 0 && value.updates.items.every((item) => item.title.trim() && item.body.trim());
      return { state: !value.updates.enabled ? "off" : ready ? "ready" : "incomplete",
        label: !value.updates.enabled ? "Off" : ready ? "Ready" : "Needs content",
        detail: value.updates.items.length + " of 8 updates", count: value.updates.items.length + "/8 updates" };
    }
    if (kind === "availability") return {
      state: value.availability.enabled ? "ready" : "off",
      label: value.availability.enabled ? "Ready" : "Off",
      detail: value.availability.status === "available" ? "Available" : value.availability.status === "limited" ? "Limited availability" : "Unavailable",
      count: value.availability.layout + " layout",
    };
    if (kind === "reactions") return {
      state: value.reactions.enabled ? "ready" : "off", label: value.reactions.enabled ? "Ready" : "Off",
      detail: "Five preset reactions", count: value.reactions.style + " presentation",
    };
    if (kind === "events") return { state: !value.events.enabled ? "off" : value.events.items.length ? "ready" : "incomplete", label: !value.events.enabled ? "Off" : value.events.items.length ? "Ready" : "Needs content", detail: value.events.items.length + " of 8 events", count: value.events.items.length + "/8 events" };
    if (kind === "progress") return { state: !value.progress.enabled ? "off" : value.progress.items.length ? "ready" : "incomplete", label: !value.progress.enabled ? "Off" : value.progress.items.length ? "Ready" : "Needs content", detail: value.progress.items.length + " of 4 projects", count: value.progress.items.length + "/4 projects" };
    if (kind === "timeline") return { state: !value.timeline.enabled ? "off" : value.timeline.items.length ? "ready" : "incomplete", label: !value.timeline.enabled ? "Off" : value.timeline.items.length ? "Ready" : "Needs content", detail: value.timeline.items.length + " of 12 milestones", count: value.timeline.items.length + "/12 milestones" };
    return { state: !value.team.enabled ? "off" : value.team.items.length ? "ready" : "incomplete", label: !value.team.enabled ? "Off" : value.team.items.length ? "Ready" : "Needs content", detail: value.team.items.length + " of 6 collaborators", count: value.team.items.length + "/6 collaborators" };
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, kind: ProfileWidgetKind) {
    const legacyOrder = value.order.filter((item) => ["guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions"].includes(item));
    const current = legacyOrder.indexOf(kind);
    const next = event.key === "ArrowRight" ? (current + 1) % legacyOrder.length
      : event.key === "ArrowLeft" ? (current - 1 + legacyOrder.length) % legacyOrder.length
      : event.key === "Home" ? 0
      : event.key === "End" ? legacyOrder.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const target = value.order.filter((item) => ["guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions"].includes(item))[next];
    setActiveWidget(target);
    tabRefs.current[target]?.focus();
  }

  return <div className="profile-widgets-editor stack studio-widget-manager">
    <header className="studio-widget-manager-heading">
      <div>
        <p className="eyebrow">PAGE BUILDER / WIDGETS</p>
        <h2>Interactive widgets</h2>
        <p className="muted">Configure the visitor-facing content and interactions saved with this profile draft. Changes appear publicly only after you publish.</p>
      </div>
      <span className="studio-widget-plan-note">Included on every plan</span>
    </header>

    <div className="studio-widget-manager-tabs" role="tablist" aria-label="Widget configuration">
      {value.order.filter((kind) => ["guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions"].includes(kind)).map((kind) => {
        const summary = readiness(kind);
        return <button key={kind} ref={(node) => { tabRefs.current[kind] = node; }}
          id={`studio-widget-tab-${kind}`} type="button" role="tab"
          aria-selected={activeWidget === kind} aria-controls={`studio-widget-panel-${kind}`}
          tabIndex={activeWidget === kind ? 0 : -1}
          className="studio-widget-manager-tab" data-widget-state={summary.state}
          onClick={() => setActiveWidget(kind)} onKeyDown={(event) => onTabKeyDown(event, kind)}>
          <span className="studio-widget-tab-topline">
            <strong>{widgetLabels[kind]}</strong>
            <span className="studio-widget-state">{summary.label}</span>
          </span>
          <span className="studio-widget-tab-detail">{summary.detail}</span>
          <small>{summary.count}</small>
        </button>;
      })}
    </div>

    <section className="studio-widget-order-card" aria-labelledby="studio-widget-order-title">
      <div className="studio-widget-order-heading">
        <div><p className="eyebrow">PUBLIC PAGE</p><h3 id="studio-widget-order-title">Display order</h3></div>
        <span>Controls the order in the published layout</span>
      </div>
      <ol className="widget-order-list">
        {value.order.map((kind, index) => <li key={kind}>
          <span><strong>{String(index + 1).padStart(2, "0")}</strong>{widgetLabels[kind]}</span>
          <span className="actions">
            <button className="button small" type="button" disabled={index === 0}
              aria-label={`Move ${widgetLabels[kind]} up`} onClick={() => moveWidget(index, -1)}>Move up</button>
            <button className="button small" type="button" disabled={index === value.order.length - 1}
              aria-label={`Move ${widgetLabels[kind]} down`} onClick={() => moveWidget(index, 1)}>Move down</button>
          </span>
        </li>)}
      </ol>
    </section>

    <section id="studio-widget-panel-guestbook" role="tabpanel" aria-labelledby="studio-widget-tab-guestbook"
      hidden={activeWidget !== "guestbook"} tabIndex={activeWidget === "guestbook" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "guestbook"} className="widget-config-card stack studio-widget-config-panel">
      <div className="studio-widget-panel-heading"><div><p className="eyebrow">VISITOR MESSAGES</p><h3>Guestbook settings</h3></div>
        <span className="studio-widget-panel-state" data-widget-state={readiness("guestbook").state}>{readiness("guestbook").label}</span></div>
      <label>Presentation<select value={value.presentation.guestbook} onChange={(event) => updatePresentation({ guestbook: event.target.value as ProfileWidgets["presentation"]["guestbook"] })}><option value="list">Standard list</option><option value="compact">Compact</option></select></label>
      <label className="check"><input type="checkbox" checked={value.guestbook.enabled}
        onChange={(event) => updateGuestbook({ enabled: event.target.checked })}/> Enable Guestbook configuration</label>
      <label>Heading<input maxLength={80} value={value.guestbook.heading}
        onChange={(event) => updateGuestbook({ heading: event.target.value })}/></label>
      <label>Description<textarea rows={2} maxLength={240} value={value.guestbook.description}
        onChange={(event) => updateGuestbook({ description: event.target.value })}/></label>
      <label>Approved messages setting
        <select value={value.guestbook.maxEntries} onChange={(event) => updateGuestbook({ maxEntries: Number(event.target.value) as ProfileWidgets["guestbook"]["maxEntries"] })}>
          {[3,5,8,10].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={value.guestbook.submissionsOpen}
        onChange={(event) => updateGuestbook({ submissionsOpen: event.target.checked })}/> Accept new visitor messages</label>
      <div className="studio-widget-notice" role="note">
        <strong>Public display limitation</strong>
        <p>The Guestbook is hidden while the public profile is at its click-to-enter screen. When the profile layout contains its Widgets section, an enabled Guestbook is rendered after the visitor enters. Messages still go through owner moderation.</p>
      </div>
      <p className="muted">New entries are held for your approval. Visitor names and messages are plain text; visitors cannot publish HTML or links.</p>
    </fieldset></section>

    <section id="studio-widget-panel-testimonials" role="tabpanel" aria-labelledby="studio-widget-tab-testimonials"
      hidden={activeWidget !== "testimonials"} tabIndex={activeWidget === "testimonials" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "testimonials"} className="widget-config-card stack studio-widget-config-panel">
      <div className="studio-widget-panel-heading"><div><p className="eyebrow">SOCIAL PROOF</p><h3>Testimonials</h3></div>
        <span className="studio-widget-panel-state" data-widget-state={readiness("testimonials").state}>{readiness("testimonials").label}</span></div>
      <label>Presentation<select value={value.presentation.testimonials} onChange={(event) => updatePresentation({ testimonials: event.target.value as ProfileWidgets["presentation"]["testimonials"] })}><option value="stacked">Stacked cards</option><option value="carousel">Horizontal carousel</option></select></label>
      <label className="check"><input type="checkbox" checked={value.testimonials.enabled}
        onChange={(event) => updateTestimonials({ enabled: event.target.checked })}/> Enable Testimonials</label>
      <label>Heading<input maxLength={80} value={value.testimonials.heading}
        onChange={(event) => updateTestimonials({ heading: event.target.value })}/></label>
      <p className="muted">Testimonials are creator-curated profile content. Only add feedback you have permission to publish.</p>
      {value.testimonials.items.map((item, index) => <div className="widget-item-editor stack" key={item.id}>
        <h3>Testimonial {index + 1}</h3>
        <label>Quote<textarea required={value.testimonials.enabled} rows={3} maxLength={500} value={item.quote}
          onChange={(event) => updateTestimonials({ items: value.testimonials.items.map((current) => current.id === item.id ? { ...current, quote: event.target.value } : current) })}/></label>
        <label>Author<input required={value.testimonials.enabled} maxLength={80} value={item.author}
          onChange={(event) => updateTestimonials({ items: value.testimonials.items.map((current) => current.id === item.id ? { ...current, author: event.target.value } : current) })}/></label>
        <label>Role or description<input maxLength={80} value={item.role}
          onChange={(event) => updateTestimonials({ items: value.testimonials.items.map((current) => current.id === item.id ? { ...current, role: event.target.value } : current) })}/></label>
        <button type="button" className="button small" onClick={() => updateTestimonials({ items: value.testimonials.items.filter((current) => current.id !== item.id) })}>Remove testimonial</button>
      </div>)}
      <button type="button" className="button small" disabled={value.testimonials.items.length >= 6}
        onClick={() => updateTestimonials({ items: [...value.testimonials.items, { id: newId(), quote: "", author: "", role: "" }] })}>Add testimonial</button>
    </fieldset></section>

    <section id="studio-widget-panel-poll" role="tabpanel" aria-labelledby="studio-widget-tab-poll"
      hidden={activeWidget !== "poll"} tabIndex={activeWidget === "poll" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "poll"} className="widget-config-card stack studio-widget-config-panel">
      <div className="studio-widget-panel-heading"><div><p className="eyebrow">AUDIENCE ENGAGEMENT</p><h3>Poll</h3></div>
        <span className="studio-widget-panel-state" data-widget-state={readiness("poll").state}>{readiness("poll").label}</span></div>
      <label>Option layout<select value={value.presentation.poll} onChange={(event) => updatePresentation({ poll: event.target.value as ProfileWidgets["presentation"]["poll"] })}><option value="list">Vertical list</option><option value="grid">Grid</option></select></label>
      <label className="check"><input type="checkbox" checked={value.poll.enabled}
        onChange={(event) => updatePoll({ enabled: event.target.checked })}/> Enable Poll</label>
      <label>Question<input required={value.poll.enabled} minLength={5} maxLength={180} value={value.poll.question}
        onChange={(event) => updatePoll({ question: event.target.value }, true)}/></label>
      <p className="muted">Changing the poll question or options starts a new poll so votes from an older version are never mixed with the new results.</p>
      {value.poll.options.map((option, index) => <div className="widget-option-editor" key={option.id}>
        <label>Option {index + 1}<input required={value.poll.enabled} maxLength={80} value={option.label}
          onChange={(event) => updatePoll({ options: value.poll.options.map((current) => current.id === option.id ? { ...current, label: event.target.value } : current) }, true)}/></label>
        <button type="button" className="button small" disabled={value.poll.options.length <= 2}
          onClick={() => updatePoll({ options: value.poll.options.filter((current) => current.id !== option.id) }, true)}>Remove</button>
      </div>)}
      <button type="button" className="button small" disabled={value.poll.options.length >= 6}
        onClick={() => updatePoll({ options: [...value.poll.options, { id: newId(), label: "" }] }, true)}>Add poll option</button>
      <label>Close poll at (optional)<input type="datetime-local" value={localDateTime(value.poll.closesAt)}
        onChange={(event) => updatePoll({ closesAt: event.target.value ? new Date(event.target.value).toISOString() : null })}/></label>
      <label className="check"><input type="checkbox" checked={value.poll.open}
        onChange={(event) => updatePoll({ open: event.target.checked })}/> Poll is open for voting</label>
      <label className="check"><input type="checkbox" checked={value.poll.showResultsBeforeVote}
        onChange={(event) => updatePoll({ showResultsBeforeVote: event.target.checked })}/> Show results before visitors vote</label>
      <p className="muted">Polls are for informal engagement, not secure ballots. Snoozer limits each browser token to one vote per poll, but cannot verify unique people.</p>
    </fieldset></section>

    <section id="studio-widget-panel-faq" role="tabpanel" aria-labelledby="studio-widget-tab-faq"
      hidden={activeWidget !== "faq"} tabIndex={activeWidget === "faq" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "faq"} className="widget-config-card stack studio-widget-config-panel">
      <div className="studio-widget-panel-heading"><div><p className="eyebrow">QUICK ANSWERS</p><h3>FAQ</h3></div>
        <span className="studio-widget-panel-state" data-widget-state={readiness("faq").state}>{readiness("faq").label}</span></div>
      <label>Presentation<select value={value.presentation.faq} onChange={(event) => updatePresentation({ faq: event.target.value as ProfileWidgets["presentation"]["faq"] })}><option value="accordion">Accordion</option><option value="compact">Compact questions</option></select></label>
      <label className="check"><input type="checkbox" checked={value.faq.enabled}
        onChange={(event) => updateFaq({ enabled: event.target.checked })}/> Enable FAQ</label>
      <label>Heading<input maxLength={80} value={value.faq.heading}
        onChange={(event) => updateFaq({ heading: event.target.value })}/></label>
      {value.faq.items.map((item, index) => <div className="widget-item-editor stack" key={item.id}>
        <h3>Question {index + 1}</h3>
        <label>Question<input required={value.faq.enabled} maxLength={120} value={item.question}
          onChange={(event) => updateFaq({ items: value.faq.items.map((current) => current.id === item.id ? { ...current, question: event.target.value } : current) })}/></label>
        <label>Answer<textarea required={value.faq.enabled} rows={3} maxLength={1000} value={item.answer}
          onChange={(event) => updateFaq({ items: value.faq.items.map((current) => current.id === item.id ? { ...current, answer: event.target.value } : current) })}/></label>
        <button type="button" className="button small" onClick={() => updateFaq({ items: value.faq.items.filter((current) => current.id !== item.id) })}>Remove question</button>
      </div>)}
      <button type="button" className="button small" disabled={value.faq.items.length >= 10}
        onClick={() => updateFaq({ items: [...value.faq.items, { id: newId(), question: "", answer: "" }] })}>Add FAQ question</button>
    </fieldset></section>


    <section id="studio-widget-panel-tabs" role="tabpanel" aria-labelledby="studio-widget-tab-tabs"
      hidden={activeWidget !== "tabs"} tabIndex={activeWidget === "tabs" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "tabs"} className="widget-config-card stack studio-widget-config-panel">
        <div className="studio-widget-panel-heading"><div><p className="eyebrow">ORGANISED CONTENT</p><h3>Tabbed Content</h3></div>
          <span className="studio-widget-panel-state" data-widget-state={readiness("tabs").state}>{readiness("tabs").label}</span></div>
        <label className="check"><input type="checkbox" checked={value.tabs.enabled} onChange={(event) => updateTabs({ enabled: event.target.checked })}/> Enable Tabbed Content</label>
        <label>Heading<input maxLength={80} value={value.tabs.heading} onChange={(event) => updateTabs({ heading: event.target.value })}/></label>
        <p className="muted">Add up to five switchable content panels. Tabs are displayed in the order below.</p>
        {value.tabs.items.map((item, index) => <div className="widget-item-editor stack" key={item.id}>
          <h3>Tab {index + 1}</h3>
          <label>Tab title<input required={value.tabs.enabled} maxLength={40} value={item.title} onChange={(event) => updateTabs({ items: value.tabs.items.map((current) => current.id === item.id ? { ...current, title: event.target.value } : current) })}/></label>
          <label>Content<textarea required={value.tabs.enabled} rows={3} maxLength={1000} value={item.body} onChange={(event) => updateTabs({ items: value.tabs.items.map((current) => current.id === item.id ? { ...current, body: event.target.value } : current) })}/></label>
          <label>Optional external URL<input type="url" maxLength={2048} value={item.url ?? ""} placeholder="https://" onChange={(event) => updateTabs({ items: value.tabs.items.map((current) => current.id === item.id ? { ...current, url: event.target.value || undefined } : current) })}/></label>
          <label>Button label<input maxLength={40} value={item.buttonLabel ?? ""} onChange={(event) => updateTabs({ items: value.tabs.items.map((current) => current.id === item.id ? { ...current, buttonLabel: event.target.value } : current) })}/></label>
          <div className="actions">
            <button type="button" className="button small" disabled={index === 0} onClick={() => moveTab(index,-1)}>Move up</button>
            <button type="button" className="button small" disabled={index === value.tabs.items.length-1} onClick={() => moveTab(index,1)}>Move down</button>
            <button type="button" className="button small" onClick={() => updateTabs({ items: value.tabs.items.filter((current) => current.id !== item.id) })}>Remove tab</button>
          </div>
        </div>)}
        <button type="button" className="button small" disabled={value.tabs.items.length >= 5}
          onClick={() => updateTabs({ items: [...value.tabs.items, { id: newId(), title: "New tab", body: "Add your content here." }] })}>Add tab</button>
      </fieldset>
    </section>

    <section id="studio-widget-panel-updates" role="tabpanel" aria-labelledby="studio-widget-tab-updates"
      hidden={activeWidget !== "updates"} tabIndex={activeWidget === "updates" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "updates"} className="widget-config-card stack studio-widget-config-panel">
        <div className="studio-widget-panel-heading"><div><p className="eyebrow">ANNOUNCEMENTS</p><h3>Creator Updates</h3></div>
          <span className="studio-widget-panel-state" data-widget-state={readiness("updates").state}>{readiness("updates").label}</span></div>
        <label className="check"><input type="checkbox" checked={value.updates.enabled} onChange={(event) => updateUpdates({ enabled: event.target.checked })}/> Enable Creator Updates</label>
        <label>Heading<input maxLength={80} value={value.updates.heading} onChange={(event) => updateUpdates({ heading: event.target.value })}/></label>
        <p className="muted">Visitors see the latest three updates first. Pin one important update; expand the list to view older items.</p>
        {value.updates.items.map((item, index) => <div className="widget-item-editor stack" key={item.id}>
          <h3>Update {index + 1}</h3>
          <label>Title<input required={value.updates.enabled} maxLength={80} value={item.title} onChange={(event) => updateUpdates({ items: value.updates.items.map((current) => current.id === item.id ? { ...current, title: event.target.value } : current) })}/></label>
          <label>Description<textarea required={value.updates.enabled} rows={3} maxLength={500} value={item.body} onChange={(event) => updateUpdates({ items: value.updates.items.map((current) => current.id === item.id ? { ...current, body: event.target.value } : current) })}/></label>
          <label>Optional external URL<input type="url" maxLength={2048} value={item.url ?? ""} placeholder="https://" onChange={(event) => updateUpdates({ items: value.updates.items.map((current) => current.id === item.id ? { ...current, url: event.target.value || undefined } : current) })}/></label>
          <label>Button label<input maxLength={40} value={item.buttonLabel ?? ""} onChange={(event) => updateUpdates({ items: value.updates.items.map((current) => current.id === item.id ? { ...current, buttonLabel: event.target.value } : current) })}/></label>
          <label className="check"><input type="checkbox" checked={item.pinned} onChange={(event) => updateUpdates({ items: value.updates.items.map((current) => current.id === item.id ? { ...current, pinned: event.target.checked } : event.target.checked ? { ...current, pinned: false } : current) })}/> Pin this update</label>
          <div className="actions">
            <button type="button" className="button small" disabled={index === 0} onClick={() => moveUpdate(index,-1)}>Move up</button>
            <button type="button" className="button small" disabled={index === value.updates.items.length-1} onClick={() => moveUpdate(index,1)}>Move down</button>
            <button type="button" className="button small" onClick={() => updateUpdates({ items: value.updates.items.filter((current) => current.id !== item.id) })}>Remove update</button>
          </div>
        </div>)}
        <button type="button" className="button small" disabled={value.updates.items.length >= 8}
          onClick={() => updateUpdates({ items: [...value.updates.items, { id: newId(), title: "New update", body: "Add your announcement here.", pinned: false }] })}>Add update</button>
      </fieldset>
    </section>

    <section id="studio-widget-panel-availability" role="tabpanel" aria-labelledby="studio-widget-tab-availability"
      hidden={activeWidget !== "availability"} tabIndex={activeWidget === "availability" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "availability"} className="widget-config-card stack studio-widget-config-panel">
        <div className="studio-widget-panel-heading"><div><p className="eyebrow">CURRENT STATUS</p><h3>Availability</h3></div>
          <span className="studio-widget-panel-state" data-widget-state={readiness("availability").state}>{readiness("availability").label}</span></div>
        <label className="check"><input type="checkbox" checked={value.availability.enabled} onChange={(event) => updateAvailability({ enabled: event.target.checked })}/> Show availability status</label>
        <label>Heading<input maxLength={80} value={value.availability.heading} onChange={(event) => updateAvailability({ heading: event.target.value })}/></label>
        <label>Status<select value={value.availability.status} onChange={(event) => updateAvailability({ status: event.target.value as ProfileWidgets["availability"]["status"] })}>
          <option value="available">Available</option><option value="limited">Limited availability</option><option value="unavailable">Unavailable</option>
        </select></label>
        <label>Status message<textarea rows={2} maxLength={160} value={value.availability.message} onChange={(event) => updateAvailability({ message: event.target.value })}/></label>
        <label>Next available date (optional)<input type="datetime-local" value={localDateTime(value.availability.nextAvailableAt)} onChange={(event) => updateAvailability({ nextAvailableAt: event.target.value ? new Date(event.target.value).toISOString() : null })}/></label>
        <label>Presentation<select value={value.availability.layout} onChange={(event) => updateAvailability({ layout: event.target.value as ProfileWidgets["availability"]["layout"] })}><option value="compact">Compact</option><option value="detailed">Detailed</option></select></label>
      </fieldset>
    </section>

    <section id="studio-widget-panel-reactions" role="tabpanel" aria-labelledby="studio-widget-tab-reactions"
      hidden={activeWidget !== "reactions"} tabIndex={activeWidget === "reactions" ? 0 : -1}>
      <fieldset disabled={activeWidget !== "reactions"} className="widget-config-card stack studio-widget-config-panel">
        <div className="studio-widget-panel-heading"><div><p className="eyebrow">AUDIENCE FEEDBACK</p><h3>Profile Reactions</h3></div>
          <span className="studio-widget-panel-state" data-widget-state={readiness("reactions").state}>{readiness("reactions").label}</span></div>
        <label className="check"><input type="checkbox" checked={value.reactions.enabled} onChange={(event) => updateReactions({ enabled: event.target.checked })}/> Enable Profile Reactions</label>
        <label>Heading<input maxLength={80} value={value.reactions.heading} onChange={(event) => updateReactions({ heading: event.target.value })}/></label>
        <label>Presentation<select value={value.reactions.style} onChange={(event) => updateReactions({ style: event.target.value as ProfileWidgets["reactions"]["style"] })}><option value="pills">Reaction pills</option><option value="compact">Compact reactions</option></select></label>
        <p className="muted">Visitors can select one reaction per browser on this profile, change it or remove it. Snoozer stores a hash of a random browser token, not a name or IP address. Browser tokens do not identify unique people.</p>
        <div className="profile-reaction-list" aria-label="Reaction preview">
          {["❤️","🔥","👏","✨","👀"].map((emoji) => <span key={emoji}>{emoji} <strong>0</strong></span>)}
        </div>
      </fieldset>
    </section>
  </div>;
}
