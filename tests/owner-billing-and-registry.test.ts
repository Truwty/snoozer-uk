import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner billing and registry visibility", () => {
  it("keeps billing summaries separate from invoice revenue claims", async () => {
    const page = await read("src/app/owner/revenue/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_revenue_snapshot")');
    expect(page).toContain("does not calculate gross subscription revenue");
  });

  it("keeps Owner registry view protected and read-only", async () => {
    const page = await read("src/app/owner/security/registry/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_registry_list")');
    expect(page).toContain("read-only");
    expect(page).toContain("prevents self-removal");
    expect(page).not.toContain(".insert(");
    expect(page).not.toContain(".delete(");
  });
});
