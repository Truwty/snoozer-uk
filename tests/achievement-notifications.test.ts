import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Achievement account notifications", () => {
  it("extends the private account inbox with achievement award and revocation kinds", async () => {
    const migration = await read("supabase/migrations/20261201170000_achievement_notifications.sql");
    expect(migration).toContain("'achievement_awarded'");
    expect(migration).toContain("'achievement_revoked'");
    expect(migration).toContain("alter table snoozer.account_notifications");
    expect(migration).toContain("account_notifications_kind_check");
  });

  it("notifies automatic, Owner and event awards using the award ledger trigger", async () => {
    const [migration, phaseTwo] = await Promise.all([
      read("supabase/migrations/20261201170000_achievement_notifications.sql"),
      read("supabase/migrations/20261201110000_achievement_engine_and_catalogue.sql"),
    ]);
    expect(migration).toContain("after insert or update on snoozer.achievement_awards");
    expect(migration).toContain("new.owner_id");
    expect(migration).toContain("new.award_source = 'legacy'");
    expect(phaseTwo).toContain("insert into snoozer.achievement_awards");
    expect(phaseTwo).toContain("'automatic'");
    expect(phaseTwo).toContain("'owner'");
    expect(phaseTwo).toContain("'event'");
  });

  it("notifies on revocation and restoration without deleting award history", async () => {
    const [migration, phaseTwo] = await Promise.all([
      read("supabase/migrations/20261201170000_achievement_notifications.sql"),
      read("supabase/migrations/20261201110000_achievement_engine_and_catalogue.sql"),
    ]);
    expect(migration).toContain("old.revoked_at is null and new.revoked_at is not null");
    expect(migration).toContain("old.revoked_at is not null and new.revoked_at is null");
    expect(migration).toContain("new.awarded_at is distinct from old.awarded_at");
    expect(phaseTwo).toContain("revoked_at=now()");
    expect(phaseTwo).toContain("revocation_reason=btrim(p_reason)");
  });

  it("keeps award reasons and private award data out of the notification payload", async () => {
    const migration = await read("supabase/migrations/20261201170000_achievement_notifications.sql");
    expect(migration).toContain("generic account inbox notices");
    expect(migration).not.toContain("award_reason");
    expect(migration).not.toContain("revocation_reason");
    expect(migration).not.toContain("profile_id");
    expect(migration).not.toContain("actor_id");
  });

  it("uses the existing account notification email outbox without exposing credentials", async () => {
    const [notifications, outbox] = await Promise.all([
      read("supabase/migrations/20261201170000_achievement_notifications.sql"),
      read("supabase/migrations/20261122082150_owner_notification_delivery.sql"),
    ]);
    expect(notifications).toContain("insert into snoozer.account_notifications");
    expect(outbox).toContain("create trigger queue_account_notice_email after insert on snoozer.account_notifications");
    expect(outbox).toContain("to service_role");
    expect(notifications).not.toContain("Zoho");
    expect(notifications).not.toContain("SMTP");
  });

  it("provides an authenticated inbox path from achievement notices to the Studio collection", async () => {
    const page = await read("src/app/account/notifications/page.tsx");
    expect(page).toContain("if (!auth.user?.email_confirmed_at) redirect(\"/sign-in\")");
    expect(page).toContain('client.rpc("my_account_notifications")');
    expect(page).toContain('notice.kind === "achievement_awarded"');
    expect(page).toContain('notice.kind === "achievement_revoked"');
    expect(page).toContain('href="/studio/badges"');
    expect(page).toContain("action={readNotification}");
    expect(page).toContain("mark as read");
  });

  it("retains the existing Owner action and Guestbook notification kinds", async () => {
    const migration = await read("supabase/migrations/20261201170000_achievement_notifications.sql");
    for (const kind of [
      "restriction", "reinstatement", "premium_granted", "premium_revoked",
      "appeal_review", "guestbook_message",
    ]) expect(migration).toContain("'" + kind + "'");
  });
});
