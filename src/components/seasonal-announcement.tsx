import Link from "next/link";
import type { SeasonalEvent } from "@/lib/seasonal/calendar";
import { daysRemainingInSeason, formatSeasonalDate } from "@/lib/seasonal/calendar";

export function SeasonalAnnouncement({ event }: { event: SeasonalEvent }) {
  const remaining = daysRemainingInSeason(event);
  return (
    <aside className="seasonal-announcement" aria-label={`${event.name} seasonal event`}>
      <span className="seasonal-announcement-mark" aria-hidden="true">✦</span>
      <p>
        <strong>{event.name} is live</strong>
        <span className="seasonal-announcement-detail">
          {" "}· Ends {formatSeasonalDate(event.endDate)} · {remaining} {remaining === 1 ? "day" : "days"} remaining
        </span>
      </p>
      <Link href="/events">Explore the event <span aria-hidden="true">↗</span></Link>
    </aside>
  );
}
