import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import {
  formatSeasonalRange,
  getSeasonalEventsForRange,
  londonDateKey,
} from "@/lib/seasonal/calendar";
import { saveSeasonalEventOverride, clearSeasonalEventOverride } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Seasonal Worlds", robots: { index: false, follow: false } };

const overrideSchema = z.array(z.strictObject({
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  seasonYear: z.number().int(),
  enabled: z.boolean(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  updatedAt: z.iso.datetime({ offset: true }),
})).max(36);

const messages: Record<string,string> = {
  saved: "Seasonal calendar override saved and recorded in the Owner audit log.",
  reset: "The event has returned to its source-controlled default dates.",
  invalid: "The event dates, event year or audit reason are invalid.",
  "mfa-required": "This change requires an Owner session with verified MFA (AAL2).",
  "save-failed": "The database rejected the change. No default values have been substituted.",
};

export default async function OwnerSeasonalWorldsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { client } = await requireOwner();
  const [snapshot, params] = await Promise.all([
    client.rpc("owner_seasonal_overrides_snapshot"),
    searchParams,
  ]);
  const parsed = overrideSchema.safeParse(snapshot.data);
  const overrides = parsed.success ? parsed.data : [];
  const today = londonDateKey();
  const currentYear = Number(today.slice(0,4));
  const defaults = getSeasonalEventsForRange(currentYear, currentYear + 2);
  const overrideMap = new Map(overrides.map((item) => [`${item.eventId}:${item.seasonYear}`, item]));
  const message = params.status ? messages[params.status] : null;

  return <main className="owner-operations-page owner-seasonal-page stack">
    <header className="owner-operations-hero">
      <div>
        <p className="eyebrow">PRODUCT CONTROLS / SEASONAL WORLDS 3.0</p>
        <h1>Seasonal Worlds</h1>
        <p className="muted">Control the annual event calendar. Default dates are calculated in Europe/London. Saved overrides affect the public calendar and activate or pause the corresponding event.</p>
      </div>
      <Link className="button" href="/owner/audit">View audit log</Link>
    </header>

    {message && <p className="owner-status-alert" role="status">{message}</p>}
    {snapshot.error || !parsed.success
      ? <section className="panel stack" role="alert">
          <h2>Seasonal calendar is unavailable</h2>
          <p>The protected Owner snapshot could not be read. The page will not show an editable default state.</p>
        </section>
      : <>
          <section className="owner-dashboard-metrics" aria-label="Seasonal calendar summary">
            <article className="owner-dashboard-metric">
              <span>Configured events</span><strong>6</strong><small>Annual event types</small>
            </article>
            <article className="owner-dashboard-metric">
              <span>Manual overrides</span><strong>{overrides.length.toLocaleString("en-GB")}</strong><small>Stored calendar changes</small>
            </article>
            <article className="owner-dashboard-metric">
              <span>Paused overrides</span><strong>{overrides.filter((item) => !item.enabled).length.toLocaleString("en-GB")}</strong><small>Events manually disabled</small>
            </article>
            <article className="owner-dashboard-metric">
              <span>Calendar timezone</span><strong>London</strong><small>Europe/London with BST handling</small>
            </article>
          </section>

          <section className="panel stack">
            <div>
              <p className="eyebrow">ANNUAL SCHEDULE</p>
              <h2>Event dates and activation</h2>
              <p className="muted">Saving an override replaces the defaults for that event and year only. Resetting it restores the calculated default.</p>
            </div>
            <div className="owner-seasonal-grid">
              {defaults.map((item) => {
                const key = `${item.id}:${item.seasonYear}`;
                const override = overrideMap.get(key);
                const effective = override
                  ? { ...item, enabled: override.enabled, startDate: override.startDate, endDate: override.endDate }
                  : item;
                return <article className="owner-seasonal-record" key={key}>
                  <header>
                    <div>
                      <span className="eyebrow">{item.seasonYear} / {item.id}</span>
                      <h3>{item.name}</h3>
                      <p>{item.description}</p>
                    </div>
                    <span className={effective.enabled ? "owner-seasonal-state is-enabled" : "owner-seasonal-state"}>
                      {override ? (override.enabled ? "Override active" : "Paused") : "Default schedule"}
                    </span>
                  </header>
                  <p className="owner-seasonal-effective">
                    Effective dates: <strong>{formatSeasonalRange(effective)}</strong>
                  </p>
                  <form action={saveSeasonalEventOverride} className="owner-seasonal-form">
                    <input type="hidden" name="event_id" value={item.id}/>
                    <input type="hidden" name="season_year" value={item.seasonYear}/>
                    <label>Event state
                      <select name="enabled" defaultValue={String(effective.enabled)}>
                        <option value="true">Enabled</option>
                        <option value="false">Paused</option>
                      </select>
                    </label>
                    <label>Start date
                      <input name="start_date" type="date" defaultValue={effective.startDate} required/>
                    </label>
                    <label>End date
                      <input name="end_date" type="date" defaultValue={effective.endDate} required/>
                    </label>
                    <label className="owner-seasonal-reason">Audit reason
                      <input name="reason" minLength={8} maxLength={500} placeholder="Why is this event changing?" required/>
                    </label>
                    <button className="button primary button-small" type="submit">Save override (MFA required)</button>
                  </form>
                  {override && <form action={clearSeasonalEventOverride} className="owner-seasonal-reset">
                    <input type="hidden" name="event_id" value={item.id}/>
                    <input type="hidden" name="season_year" value={item.seasonYear}/>
                    <label>Reset reason
                      <input name="reason" minLength={8} maxLength={500} placeholder="Why restore the default?" required/>
                    </label>
                    <button className="button button-small" type="submit">Restore default dates</button>
                    <small>Last changed {new Date(override.updatedAt).toLocaleString("en-GB",{timeZone:"Europe/London"})}</small>
                  </form>}
                </article>;
              })}
            </div>
          </section>

          <section className="panel stack">
            <h2>Safety and scheduling</h2>
            <ul>
              <li>The public website reads only the event ID, year, enabled state and effective dates.</li>
              <li>All updates require the existing Owner AAL2 security check and are recorded in the existing audit log.</li>
              <li>Creator-owned custom domains and Render-generated aliases are excluded from the global seasonal theme.</li>
              <li>Disabled events are removed from the active and upcoming calendar; re-enabling them does not change their dates unless you also edit them.</li>
              <li>Manual date changes are limited to 45 days and the selected seasonal year.</li>
              <li>If the override service becomes unavailable, the application falls back to the source-controlled dates.</li>
            </ul>
          </section>
        </>}
  </main>;
}
