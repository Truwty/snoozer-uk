import { describe, expect, it } from "vitest";
import { isSeasonalSiteHost } from "./host";

describe("seasonal host boundary", () => {
  it("applies Snoozer's event design to its canonical domain and www alias", () => {
    expect(isSeasonalSiteHost("snoozer.uk", "snoozer.uk")).toBe(true);
    expect(isSeasonalSiteHost("www.snoozer.uk", "snoozer.uk")).toBe(true);
    expect(isSeasonalSiteHost("SNOOZER.UK.", "snoozer.uk")).toBe(true);
  });

  it("does not overwrite creator custom-domain themes or Render preview hosts", () => {
    expect(isSeasonalSiteHost("creator.example", "snoozer.uk")).toBe(false);
    expect(isSeasonalSiteHost("snoozer-uk-staging.onrender.com", "snoozer.uk")).toBe(false);
    expect(isSeasonalSiteHost("creator.snoozer.uk", "snoozer.uk")).toBe(false);
  });

  it("only permits localhost for development", () => {
    expect(isSeasonalSiteHost("localhost:3000", "snoozer.uk", true)).toBe(true);
    expect(isSeasonalSiteHost("127.0.0.1:3000", "snoozer.uk", false)).toBe(false);
    expect(isSeasonalSiteHost("localhost", "snoozer.uk", false)).toBe(false);
  });
});
