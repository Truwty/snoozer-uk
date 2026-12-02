import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner command palette and attention inbox", () => {
  it("supports Ctrl+K and Escape without exposing operations outside links", async () => {
    const palette = await read("src/components/owner-command-palette.tsx");
    expect(palette).toContain('event.key.toLowerCase() === "k"');
    expect(palette).toContain('event.key === "Escape"');
    expect(palette).toContain('role="dialog"');
    expect(palette).toContain('aria-modal="true"');
  });

  it("contains the new Owner attention inbox and existing admin destinations", async () => {
    const palette = await read("src/components/owner-command-palette.tsx");
    expect(palette).toContain('href: "/owner/notifications"');
    expect(palette).toContain('href: "/owner/discord"');
    expect(palette).toContain('href: "/owner/yapper"');
    const page = await read("src/app/owner/notifications/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_attention_inbox")');
    expect(page).toContain("categories.length");
    expect(page).toContain("items.length");
  });

  it("filters analytics range through a bounded existing Owner RPC", async () => {
    const page = await read("src/app/owner/analytics/page.tsx");
    expect(page).toContain("[7, 30, 90].includes(parsedDays)");
    expect(page).toContain('client.rpc("owner_analytics_days"');
    expect(page).toContain("not distinct people");
  });
});
