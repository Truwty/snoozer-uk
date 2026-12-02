import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Attention inbox", robots: { index: false, follow: false } };

const itemSchema = z.array(z.object({
  id: z.string(), category: z.string(), title: z.string(), detail: z.string().nullable(),
  created_at: z.string(), href: z.string(), priority: z.enum(["urgent", "normal"]),
}));
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London",
}).format(new Date(value));

export default async function OwnerNotificationsPage() {
  const { client } = await requireOwner();
  const result = await client.rpc("owner_attention_inbox");
  const parsed = itemSchema.safeParse(result.data);
  const items = parsed.success ? parsed.data : [];
  const urgent = items.filter((item) => item.priority === "urgent").length;
  const categories = [...new Set(items.map((item) => item.category))];

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">PLATFORM OPERATIONS / ATTENTION</p><h1>Attention inbox</h1>
        <p className="muted">A cross-platform queue of records that may need Owner review. This is a live read model, not a source of provider delivery truth.</p></div>
      <div className="actions"><Link className="button" href="/owner">Overview</Link><Link className="button" href="/owner/audit">Audit log</Link></div>
    </header>

    {result.error || !parsed.success ? <section className="panel"><p role="alert">The protected attention inbox is unavailable. An empty queue cannot be confirmed.</p></section> : <>
      <section className="owner-dashboard-metrics" aria-label="Attention overview">
        <article className="owner-dashboard-metric"><span>Open attention items</span><strong>{items.length.toLocaleString("en-GB")}</strong><small>Latest 150 platform records</small></article>
        <article className="owner-dashboard-metric"><span>Urgent review items</span><strong>{urgent.toLocaleString("en-GB")}</strong><small>Reports, appeals, privacy and incidents</small></article>
        <article className="owner-dashboard-metric"><span>Sources unavailable</span><strong>0</strong><small>Combined protected read model succeeded</small></article>
        <article className="owner-dashboard-metric"><span>Queue categories</span><strong>{categories.length.toLocaleString("en-GB")}</strong><small>Categories with returned records</small></article>
      </section>

      <section className="panel stack">
        <div className="owner-section-heading">
          <div><p className="eyebrow">LATEST FIRST</p><h2>Items requiring review</h2></div>
          <span className="owner-section-note">{items.length} returned record(s)</span>
        </div>
        {items.length === 0
          ? <p className="muted">No outstanding items were returned by the Owner attention read model.</p>
          : <div className="owner-attention-list">
              {items.map((item) => <article className="owner-attention-item" key={item.category + "-" + item.id}>
                <div className="owner-attention-item-copy">
                  <div><span className={item.priority === "urgent" ? "owner-attention-priority is-urgent" : "owner-attention-priority"}>{item.priority}</span><small>{item.category}</small></div>
                  <strong>{item.title}</strong><p>{item.detail ?? "No further detail recorded"}</p><time dateTime={item.created_at}>{date(item.created_at)}</time>
                </div>
                <Link className="button button-small" href={item.href}>Review</Link>
              </article>)}
            </div>}
      </section>
    </>}
    <p className="owner-dashboard-footnote">The inbox does not automatically resolve, retry, or dismiss any item. Actions are completed only in the relevant management workflow and remain subject to its existing MFA, database and provider safeguards.</p>
  </main>;
}
