import type { ProfileWidgets, ProfileWidgetKind } from "@/lib/profile-widgets";
import { GuestbookWidget } from "./guestbook-widget";
import { PollWidget } from "./poll-widget";
import {
  AvailabilityStatusWidget, CreatorUpdatesWidget, ProfileReactionsWidget, ProfileTabsWidget,
} from "./profile-widget-extras";

export function InteractiveProfileWidgets({ widgets, username, preview = false, reportBaseUrl, hideGuestbook = false }: {
  widgets: ProfileWidgets; username: string; preview?: boolean; reportBaseUrl?: string; hideGuestbook?: boolean;
}) {
  const active = widgets.order.filter((kind) => widgets[kind].enabled && !(hideGuestbook && kind === "guestbook"));
  if (active.length === 0) return null;
  return <div className="profile-widgets" aria-label="Interactive profile widgets">
    {active.map((kind: ProfileWidgetKind) => {
      if (kind === "guestbook") return preview
        ? <section className="profile-widget" key={kind}><h2>{widgets.guestbook.heading}</h2><p className="widget-preview-note">Visitor messages and moderation are available after publishing.</p></section>
        : <GuestbookWidget key={kind} username={username} heading={widgets.guestbook.heading}
            description={widgets.guestbook.description} maxEntries={widgets.guestbook.maxEntries}
            submissionsOpen={widgets.guestbook.submissionsOpen} reportBaseUrl={reportBaseUrl}
            presentation={widgets.presentation.guestbook} />;
      if (kind === "testimonials") return <section className="profile-widget profile-testimonials" key={kind}
        data-presentation={widgets.presentation.testimonials}>
        <h2>{widgets.testimonials.heading}</h2>
        <div className="testimonial-list">{widgets.testimonials.items.map((item) => <figure key={item.id}>
          <blockquote><p>{item.quote}</p></blockquote>
          <figcaption><strong>{item.author}</strong>{item.role && <span>{item.role}</span>}</figcaption>
        </figure>)}</div>
      </section>;
      if (kind === "poll") return preview
        ? <section className="profile-widget" key={kind}><h2>{widgets.poll.question || "Poll"}</h2><p className="widget-preview-note">Voting is available after publishing.</p></section>
        : <PollWidget key={widgets.poll.id} username={username} pollId={widgets.poll.id}
            question={widgets.poll.question} options={widgets.poll.options} open={widgets.poll.open}
            closesAt={widgets.poll.closesAt} showResultsBeforeVote={widgets.poll.showResultsBeforeVote}
            presentation={widgets.presentation.poll} />;
      if (kind === "faq") return <section className="profile-widget profile-faq" key={kind}
        data-presentation={widgets.presentation.faq}>
        <h2>{widgets.faq.heading}</h2>
        {widgets.faq.items.map((item) => <details key={item.id}>
          <summary>{item.question}</summary><div className="profile-faq-answer"><p>{item.answer}</p></div>
        </details>)}
      </section>;
      if (kind === "tabs") return <ProfileTabsWidget key={kind} heading={widgets.tabs.heading} items={widgets.tabs.items} />;
      if (kind === "updates") return <CreatorUpdatesWidget key={kind} heading={widgets.updates.heading} items={widgets.updates.items} />;
      if (kind === "availability") return <AvailabilityStatusWidget key={kind} heading={widgets.availability.heading}
        status={widgets.availability.status} message={widgets.availability.message}
        nextAvailableAt={widgets.availability.nextAvailableAt} layout={widgets.availability.layout} />;
      return <ProfileReactionsWidget key={kind} username={username} heading={widgets.reactions.heading}
        style={widgets.reactions.style} preview={preview} />;
    })}
  </div>;
}
