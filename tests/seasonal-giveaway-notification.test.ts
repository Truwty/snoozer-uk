import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal giveaway winner notifications", () => {
  it("creates a generic private notice and uses the existing optional email queue", async () => {
    const [migration, base, delivery, inbox, terms] = await Promise.all([
      read("supabase/migrations/20261203203651_seasonal_giveaway_winner_notice.sql"),
      read("supabase/migrations/20261122065402_owner_privacy_notifications.sql"),
      read("supabase/migrations/20261122082150_owner_notification_delivery.sql"),
      read("src/app/account/notifications/page.tsx"),
      read("src/app/terms/page.tsx"),
    ]);
    expect(migration).toContain("'seasonal_giveaway_won'");
    expect(migration).toContain("new.action <> 'seasonal.giveaway_drawn'");
    expect(migration).toContain("new.details->>'winner_owner_id'");
    expect(migration).toContain("insert into snoozer.account_notifications");
    expect(migration).toContain("seasonal_giveaway_winner_notification");
    expect(base).toContain("public.my_account_notifications()");
    expect(delivery).toContain("queue_account_notice_email");
    expect(inbox).toContain("my_account_notifications");
    expect(terms).toContain("private in-app notification");
    expect(terms).toContain("verified, deliverable email address");
  });

  it("keeps winner identity out of the public giveaway read model", async () => {
    const migration = await read("supabase/migrations/20261203203649_seasonal_giveaway_scheduling.sql");
    const publicRead = migration.slice(
      migration.indexOf("create or replace function public.get_seasonal_giveaways"),
      migration.indexOf("create or replace function public.enter_seasonal_giveaway"),
    );
    expect(publicRead).not.toContain("'winner_owner_id'");
    expect(publicRead).not.toContain("'winnerOwnerId'");
    expect(publicRead).toContain("'entryCount'");
    expect(publicRead).toContain("'entered'");
  });
});
