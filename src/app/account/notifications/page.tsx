import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { sessionClient } from "@/lib/supabase";
import { readNotification } from "../privacy-actions";
import { UtilityPageFrame } from "@/components/utility-page-frame";

export const metadata = { title: "Account notices · Snoozer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const schema = z.array(z.object({
  id: z.uuid(),
  kind: z.string(),
  title: z.string(),
  body: z.string(),
  created_at: z.string(),
  read_at: z.string().nullable(),
}));

export default async function AccountNotifications() {
  const client = await sessionClient();
  const { data: auth } = await client.auth.getUser();
  if (!auth.user?.email_confirmed_at) redirect("/sign-in");

  const { data, error } = await client.rpc("my_account_notifications");
  const records = schema.safeParse(data);

  return <UtilityPageFrame>
    <main className="utility-main stack">
      <p className="eyebrow">SNOOZER / ACCOUNT</p>
      <h1>Account notifications</h1>
      <p className="muted">
        Account, moderation and achievement updates appear here. Private award reasons and moderation details are not included in notification messages.
      </p>
      {error || !records.success
        ? <p role="alert">Notifications are unavailable.</p>
        : records.data.length === 0
          ? <p>No notifications yet.</p>
          : records.data.map((notice) => {
              const achievementNotice = notice.kind === "achievement_awarded" || notice.kind === "achievement_revoked";
              return <article className="panel stack" key={notice.id} data-notification-kind={notice.kind}>
                <h2>{notice.title}{!notice.read_at ? " · New" : ""}</h2>
                <p>{notice.body}</p>
                <time className="muted" dateTime={notice.created_at}>
                  {new Date(notice.created_at).toLocaleString("en-GB")}
                </time>
                {achievementNotice && <p><Link className="button small" href="/studio/badges">View achievements</Link></p>}
                {!notice.read_at && <form action={readNotification}>
                  <input type="hidden" name="id" value={notice.id}/>
                  <button className="button small" type="submit">Mark as read</button>
                </form>}
              </article>;
            })}
      <div className="actions">
        <Link href="/account/data">Your data requests</Link>
        <Link href="/studio">Studio</Link>
      </div>
    </main>
  </UtilityPageFrame>;
}
