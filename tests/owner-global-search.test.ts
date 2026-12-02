import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner global search", () => {
  it("reuses paginated Owner account and profile searches", async () => {
    const page = await read("src/app/owner/search/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_user_search_page"');
    expect(page).toContain('client.rpc("owner_profile_inventory_page"');
    expect(page).toContain("query.length >= 2");
  });

  it("searches support subject and identity references without indexing ticket bodies", async () => {
    const page = await read("src/app/owner/search/page.tsx");
    expect(page).toContain('ilike("subject", pattern)');
    expect(page).toContain('eq("owner_discord_id", query)');
    expect(page).toContain('eq("owner_id", query)');
    expect(page).toContain("Conversation bodies and private staff notes are not indexed");
  });
});
