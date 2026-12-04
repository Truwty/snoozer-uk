import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal Worlds event artwork", () => {
  it("provides separate licensed artwork and meaningful alt text for every event", async () => {
    const banner = await read("src/components/seasonal-world-banner.tsx");
    const ids = ["new-year", "valentines", "halloween", "thanksgiving", "anniversary", "christmas"];
    for (const id of ids) {
      expect(banner).toMatch(new RegExp('["]?' + id + '["]?\\s*:\\s*\\{'));
    }
    expect((banner.match(/\n    imageAlt:/g) ?? []).length).toBe(6);
    expect(banner.split('image: "https://').length - 1).toBe(6);
  });

  it("renders the banner from the canonical active seasonal event and keeps Pexels in the image policy", async () => {
    const layout = await read("src/app/layout.tsx");
    const proxy = await read("src/proxy.ts");
    expect(layout).toContain("<SeasonalWorldBanner event={seasonalEvent} />");
    expect(layout).toContain("seasonalHost && seasonalEvent");
    expect(proxy).toContain("https://images.unsplash.com");
    expect(proxy).toContain("https://images.pexels.com");
  });

  it("uses unique images for the archive cards and retains reduced-motion support", async () => {
    const styles = await read("src/app/events/seasonal-events.css");
    const globalStyles = await read("src/app/seasonal-theme.css");
    for (const id of ["new-year", "valentines", "halloween", "thanksgiving", "anniversary", "christmas"]) {
      expect(styles).toContain(".seasonal-event-card--" + id);
    }
    expect(styles).toContain("--event-image:url(");
    expect(globalStyles).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
