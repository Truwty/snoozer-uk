import Link from "next/link";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { storageAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { title: "Owner · Access registry", robots: { index: false, follow: false } };

const registrySchema = z.array(z.object({
  owner_id: z.uuid(),
  granted_at: z.string(),
}));

export default async function OwnerRegistryPage() {
  const { user } = await requireOwner();
  const { data, error } = await storageAdmin().schema("snoozer")
    .from("platform_owners")
    .select("owner_id,granted_at")
    .order("granted_at", { ascending: true });
  const parsed = registrySchema.safeParse(data);
  const registry = parsed.success ? parsed.data : [];
  const current = registry.find((item) => item.owner_id === user.id);

  return <main className="owner-operations-page stack">
    <header className="owner-operations-hero">
      <div><p className="eyebrow">SECURITY / OWNER ACCESS</p><h1>Owner access registry</h1>
        <p className="muted">Read-only view of the private platform Owner registry. Membership is separate from Discord/Yapper staff roles and all Owner access is protected by the database.</p></div>
      <Link className="button" href="/owner/security">Owner MFA</Link>
    </header>

    <section className="owner-dashboard-metrics" aria-label="Owner registry summary">
      <article className="owner-dashboard-metric"><span>Registered Owners</span><strong>{error || !parsed.success ? "Unavailable" : registry.length.toLocaleString("en-GB")}</strong><small>Private database registry</small></article>
      <article className="owner-dashboard-metric"><span>Your registry status</span><strong>{current ? "Protected Owner" : "Unavailable"}</strong><small>Resolved from the authenticated account</small></article>
    </section>

    {error || !parsed.success
      ? <p role="alert">The Owner registry could not be loaded. No access changes have been made.</p>
      : <section className="panel stack">
          <div><p className="eyebrow">PROTECTED PRINCIPALS</p><h2>Registered platform Owners</h2></div>
          <div className="owner-profiles-list"><table>
            <thead><tr><th scope="col">Account identifier</th><th scope="col">Registry date</th><th scope="col">Protection</th></tr></thead>
            <tbody>{registry.map((item) => <tr key={item.owner_id}>
              <td><code>{item.owner_id}</code>{item.owner_id === user.id ? " · You" : ""}</td>
              <td>{new Date(item.granted_at).toLocaleString("en-GB", { timeZone: "Europe/London" })}</td>
              <td>{item.owner_id === user.id ? "Current session Owner" : "Owner-protected account"}</td>
            </tr>)}</tbody>
          </table></div>
        </section>}

    <section className="panel stack">
      <div><p className="eyebrow">LOCKOUT PREVENTION</p><h2>Registry change controls</h2></div>
      <p>Owner membership grants platform-wide administrative authority. It must never be granted through Discord roles, Yapper roles, a profile badge or user-editable metadata.</p>
      <p>This page is deliberately read-only until an atomic database operation is installed that checks AAL2, verifies the target account, records the audit event in the same transaction, prevents self-removal and refuses to remove the final Owner. No direct browser or service-role write is exposed here.</p>
      <p className="owner-dashboard-footnote">Use the existing protected Owner provisioning procedure for registry changes. The current view does not make or imply an access change.</p>
    </section>
  </main>;
}
