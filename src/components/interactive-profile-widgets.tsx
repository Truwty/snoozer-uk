import type { ProfileWidgets, ProfileWidgetKind } from "@/lib/profile-widgets";
import { GuestbookWidget } from "./guestbook-widget";
import { PollWidget } from "./poll-widget";
import { AvailabilityStatusWidget, CreatorUpdatesWidget, ProfileReactionsWidget, ProfileTabsWidget } from "./profile-widget-extras";
import { EventsScheduleWidget, MilestoneTimelineWidget, ProjectProgressWidget, TeamCreditsWidget } from "./expanded-profile-widgets";

export function InteractiveProfileWidgets({ widgets, username, pageId, preview = false, reportBaseUrl, hideGuestbook = false, onlyKind }: { widgets: ProfileWidgets; username: string; pageId?: string; preview?: boolean; reportBaseUrl?: string; hideGuestbook?: boolean; onlyKind?: ProfileWidgetKind }) {
  const active = widgets.order.filter((kind) => widgets[kind].enabled && (!onlyKind || kind === onlyKind) && !(hideGuestbook && kind === "guestbook"));
  if (!active.length) return null;
  function renderWidget(kind: ProfileWidgetKind) {
    if (kind === "guestbook") return preview ? <section className="profile-widget" key={kind}><h2>{widgets.guestbook.heading}</h2><p className="widget-preview-note">Visitor messages and moderation are available after publishing.</p></section> : <GuestbookWidget key={kind} username={username} pageId={pageId} heading={widgets.guestbook.heading} description={widgets.guestbook.description} maxEntries={widgets.guestbook.maxEntries} submissionsOpen={widgets.guestbook.submissionsOpen} reportBaseUrl={reportBaseUrl} presentation={widgets.presentation.guestbook}/>;
    if (kind === "testimonials") return <section className="profile-widget profile-testimonials" key={kind} data-presentation={widgets.presentation.testimonials}><h2>{widgets.testimonials.heading}</h2><div className="testimonial-list">{widgets.testimonials.items.map((item) => <figure key={item.id}><blockquote><p>{item.quote}</p></blockquote><figcaption><strong>{item.author}</strong>{item.role && <span>{item.role}</span>}</figcaption></figure>)}</div></section>;
    if (kind === "poll") return preview ? <section className="profile-widget" key={kind}><h2>{widgets.poll.question || "Poll"}</h2><p className="widget-preview-note">Voting is available after publishing.</p></section> : <PollWidget key={widgets.poll.id + (pageId ?? "home")} username={username} pageId={pageId} pollId={widgets.poll.id} question={widgets.poll.question} options={widgets.poll.options} open={widgets.poll.open} closesAt={widgets.poll.closesAt} showResultsBeforeVote={widgets.poll.showResultsBeforeVote} presentation={widgets.presentation.poll}/>;
    if (kind === "faq") return <section className="profile-widget profile-faq" key={kind} data-presentation={widgets.presentation.faq}><h2>{widgets.faq.heading}</h2>{widgets.faq.items.map((item) => <details key={item.id}><summary>{item.question}</summary><div className="profile-faq-answer"><p>{item.answer}</p></div></details>)}</section>;
    if (kind === "tabs") return <ProfileTabsWidget key={kind} heading={widgets.tabs.heading} items={widgets.tabs.items}/>;
    if (kind === "updates") return <CreatorUpdatesWidget key={kind} heading={widgets.updates.heading} items={widgets.updates.items}/>;
    if (kind === "availability") return <AvailabilityStatusWidget key={kind} heading={widgets.availability.heading} status={widgets.availability.status} message={widgets.availability.message} nextAvailableAt={widgets.availability.nextAvailableAt} layout={widgets.availability.layout}/>;
    if (kind === "reactions") return <ProfileReactionsWidget key={kind} username={username} pageId={pageId} heading={widgets.reactions.heading} style={widgets.reactions.style} preview={preview}/>;
    if (kind === "events") return <EventsScheduleWidget key={kind} heading={widgets.events.heading} items={widgets.events.items} presentation={widgets.events.presentation}/>;
    if (kind === "progress") return <ProjectProgressWidget key={kind} heading={widgets.progress.heading} items={widgets.progress.items} presentation={widgets.progress.presentation}/>;
    if (kind === "timeline") return <MilestoneTimelineWidget key={kind} heading={widgets.timeline.heading} items={widgets.timeline.items} presentation={widgets.timeline.presentation}/>;
    return <TeamCreditsWidget key={kind} heading={widgets.team.heading} items={widgets.team.items} presentation={widgets.team.presentation}/>;
  }
  return <div className="profile-widgets profile-widgets-v3" aria-label="Interactive profile widgets" data-layout-preset={widgets.layout.preset} data-layout-spacing={widgets.layout.spacing}>
    {active.map((kind) => <div className="profile-widget-slot" key={kind} data-widget-kind={kind} data-widget-width={widgets.layout.widths[kind]} data-widget-align={widgets.layout.alignments[kind]}>{renderWidget(kind)}</div>)}
  </div>;
}