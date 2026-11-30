import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readStudioDraft, studioHref, type StudioProfileQuery, requireAccount } from "@/lib/profiles-server";
import { moderateGuestbookEntry, deleteGuestbookEntry } from "./actions";

export const metadata = { title: "Guestbook moderation · Studio", robots: { index: false, follow: false } };
const queueSchema = z.array(z.strictObject({
  id: z.uuid(), displayName: z.string(), message: z.string(),
  status: z.enum(["pending","approved","rejected"]), createdAt: z.iso.datetime({ offset: true }),
}));

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function GuestbookModeration({ searchParams }: {
  searchParams: Promise<StudioProfileQuery & { status?: string | string[]; filter?: string | string[]; q?: string | string[] }>;
}) {
  const { client } = await requireAccount();
  const params = await searchParams;
  const draft = await readStudioDraft(params.profile);
  if (!draft) redirect("/studio");

  const notice = one(params.status);
  const requestedFilter = one(params.filter);
  const filter = ["pending", "approved", "rejected"].includes(requestedFilter) ? requestedFilter : "all";
  const query = one(params.q).trim().slice(0, 80);
  const { data, error } = await client.rpc("owner_guestbook_queue", { p_profile: draft.profile_id, p_limit: 100 });
  const entries = queueSchema.safeParse(data);
  const queue = entries.success && !error ? entries.data : [];
  const counts = {
    all: queue.length,
    pending: queue.filter((entry) => entry.status === "pending").length,
    approved: queue.filter((entry) => entry.status === "approved").length,
    rejected: queue.filter((entry) => entry.status === "rejected").length,
  };
  const needle = query.toLocaleLowerCase("en-GB");
  const visibleEntries = queue.filter((entry) => {
    const statusMatches = filter === "all" || entry.status === filter;
    const searchMatches = !needle || (entry.displayName + " " + entry.message).toLocaleLowerCase("en-GB").includes(needle);
    return statusMatches && searchMatches;
  });

  return <main className="shell studio-shell studio-guestbook-page">
    <header className="studio-page-heading studio-guestbook-heading">
      <div>
        <p className="eyebrow">STUDIO / WIDGETS / MODERATION</p>
        <h1>Guestbook moderation</h1>
        <p className="muted">Review messages for <strong>@{draft.username}</strong>. Pending messages stay private until you approve them.</p>
      </div>
      <div className="studio-guestbook-heading-actions">
        <Link className="button small" href={studioHref("/studio/widgets", draft.profile_id)}>Widget settings</Link>
        <Link className="button small" href={studioHref("/studio/builder", draft.profile_id)}>Page Builder</Link>
      </div>
    </header>

    <div className="studio-guestbook-notice" role="note">
      <strong>Moderation scope</strong>
      <p>The Guestbook is hidden while the public profile is at its click-to-enter screen. When the profile layout contains its Widgets section, an enabled Guestbook is available for submissions after the visitor enters. This queue lets you review, approve, reject or delete those messages; approval does not bypass moderation or publication state.</p>
    </div>

    {notice === "approved" && <p className="message" role="status">Message approved and moved to the approved queue.</p>}
    {notice === "rejected" && <p className="message" role="status">Message rejected.</p>}
    {notice === "deleted" && <p className="message" role="status">Message deleted.</p>}
    {notice === "error" && <p className="message error" role="alert">The moderation action could not be completed. Reload and try again.</p>}

    {error || !entries.success ? <p className="message error" role="alert">The Guestbook queue is unavailable. Reload to try again.</p> : <>
      <section className="studio-guestbook-stats" aria-label="Latest queue summary">
        {(["pending", "approved", "rejected", "all"] as const).map((key) => <article key={key}>
          <span>{key === "all" ? "Loaded" : key[0].toUpperCase() + key.slice(1)}</span>
          <strong>{counts[key].toLocaleString("en-GB")}</strong>
          <small>{key === "all" ? "Latest 100 maximum" : "In the latest 100 loaded"}</small>
        </article>)}
      </section>

      <section className="studio-guestbook-queue-panel" aria-labelledby="studio-guestbook-queue-title">
        <div className="studio-guestbook-queue-heading">
          <div><p className="eyebrow">INBOX</p><h2 id="studio-guestbook-queue-title">Message queue</h2></div>
          <span>{visibleEntries.length} shown · {queue.length} loaded</span>
        </div>
        <form className="studio-guestbook-filters" action="/studio/widgets/guestbook" method="get">
          <input type="hidden" name="profile" value={draft.profile_id}/>
          <label htmlFor="guestbook-status-filter">Status</label>
          <select id="guestbook-status-filter" aria-label="Status" name="filter" defaultValue={filter}>
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
          <label>Search sender or message
            <input type="search" name="q" maxLength={80} defaultValue={query} placeholder="Name or message text"/>
          </label>
          <button className="button small" type="submit">Apply filters</button>
          {(filter !== "all" || query) && <Link className="studio-guestbook-clear" href={studioHref("/studio/widgets/guestbook", draft.profile_id)}>Clear</Link>}
        </form>

        {queue.length === 0
          ? <div className="studio-guestbook-empty"><strong>No Guestbook messages yet</strong><p>New submissions will appear here when they are received.</p></div>
          : visibleEntries.length === 0
            ? <div className="studio-guestbook-empty"><strong>No messages match these filters</strong><p>Change the status or search term to see more of the latest queue.</p></div>
            : <div className="guestbook-moderation-list">{visibleEntries.map((entry) => <article className="panel stack studio-guestbook-entry" key={entry.id}>
              <header className="studio-guestbook-entry-heading">
                <div><strong>{entry.displayName}</strong><time className="muted" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString("en-GB")}</time></div>
                <span className="widget-status" data-status={entry.status}>{entry.status}</span>
              </header>
              <p className="studio-guestbook-entry-message">{entry.message}</p>
              <div className="studio-guestbook-entry-actions">
                {entry.status === "pending" && <>
                  <form action={moderateGuestbookEntry}>
                    <input type="hidden" name="profile" value={draft.profile_id}/>
                    <input type="hidden" name="entry" value={entry.id}/>
                    <input type="hidden" name="status" value="approved"/>
                    <button className="button small primary">Approve</button>
                  </form>
                  <form action={moderateGuestbookEntry}>
                    <input type="hidden" name="profile" value={draft.profile_id}/>
                    <input type="hidden" name="entry" value={entry.id}/>
                    <input type="hidden" name="status" value="rejected"/>
                    <button className="button small">Reject</button>
                  </form>
                </>}
                <form action={deleteGuestbookEntry}>
                  <input type="hidden" name="profile" value={draft.profile_id}/>
                  <input type="hidden" name="entry" value={entry.id}/>
                  <button className="button small">Delete</button>
                </form>
              </div>
            </article>)}</div>}
      </section>
    </>}
  </main>;
}
