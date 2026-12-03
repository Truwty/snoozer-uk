import { describe, expect, it } from "vitest";
import {
  daysRemainingInSeason,
  daysUntilSeasonStart,
  getSeasonalEventsForYear,
  getUpcomingSeasonalEvent,
  londonDateKey,
  resolveActiveSeason,
} from "./calendar";

describe("Snoozer seasonal calendar", () => {
  it("uses London local dates across UTC midnight and daylight-saving offsets", () => {
    expect(londonDateKey(new Date("2026-12-27T23:59:59.000Z"))).toBe("2026-12-27");
    expect(londonDateKey(new Date("2026-12-28T00:00:00.000Z"))).toBe("2026-12-28");
    expect(londonDateKey(new Date("2026-07-01T23:30:00.000Z"))).toBe("2026-07-02");
  });

  it("activates and expires New Year on inclusive London dates", () => {
    expect(resolveActiveSeason(new Date("2026-12-27T12:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2026-12-28T00:00:00Z"))?.id).toBe("new-year");
    expect(resolveActiveSeason(new Date("2027-01-05T23:59:59Z"))?.id).toBe("new-year");
    expect(resolveActiveSeason(new Date("2027-01-06T00:00:00Z"))).toBeNull();
  });

  it("uses the six approved date windows", () => {
    expect(resolveActiveSeason(new Date("2027-02-12T12:00:00Z"))?.id).toBe("valentines");
    expect(resolveActiveSeason(new Date("2027-02-16T23:00:00Z"))?.id).toBe("valentines");
    expect(resolveActiveSeason(new Date("2027-02-17T00:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2027-10-25T12:00:00Z"))?.id).toBe("halloween");
    expect(resolveActiveSeason(new Date("2027-11-01T23:00:00Z"))?.id).toBe("halloween");
    expect(resolveActiveSeason(new Date("2027-11-02T00:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2027-11-09T12:00:00Z"))?.id).toBe("anniversary");
    expect(resolveActiveSeason(new Date("2027-11-15T23:00:00Z"))?.id).toBe("anniversary");
    expect(resolveActiveSeason(new Date("2027-11-16T00:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2027-12-05T12:00:00Z"))?.id).toBe("christmas");
    expect(resolveActiveSeason(new Date("2027-12-27T23:00:00Z"))?.id).toBe("christmas");
    expect(resolveActiveSeason(new Date("2027-12-28T00:00:00Z"))?.id).toBe("new-year");
  });

  it("centres Thanksgiving on the fourth Thursday in a Monday–Sunday window", () => {
    const thanksgiving = getSeasonalEventsForYear(2026).find((item) => item.id === "thanksgiving");
    expect(thanksgiving).toMatchObject({ startDate: "2026-11-23", endDate: "2026-11-29" });
    expect(resolveActiveSeason(new Date("2026-11-22T12:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2026-11-23T12:00:00Z"))?.id).toBe("thanksgiving");
    expect(resolveActiveSeason(new Date("2026-11-26T12:00:00Z"))?.id).toBe("thanksgiving");
    expect(resolveActiveSeason(new Date("2026-11-29T23:00:00Z"))?.id).toBe("thanksgiving");
    expect(resolveActiveSeason(new Date("2026-11-30T00:00:00Z"))).toBeNull();
  });

  it("calculates the correct next event and remaining days", () => {
    const christmas = resolveActiveSeason(new Date("2026-12-10T12:00:00Z"));
    expect(christmas).not.toBeNull();
    expect(daysRemainingInSeason(christmas!, new Date("2026-12-10T12:00:00Z"))).toBe(18);
    const next = getUpcomingSeasonalEvent(new Date("2026-12-10T12:00:00Z"));
    expect(next.id).toBe("new-year");
    expect(daysUntilSeasonStart(next, new Date("2026-12-10T12:00:00Z"))).toBe(18);
  });

  it("handles leap years", () => {
    expect(resolveActiveSeason(new Date("2028-02-29T12:00:00Z"))).toBeNull();
    expect(resolveActiveSeason(new Date("2028-12-28T12:00:00Z"))?.id).toBe("new-year");
  });

  it("applies owner date overrides and can pause one event without affecting other seasons", () => {
    const overrides = [{
      eventId: "christmas" as const, seasonYear: 2026, enabled: false,
      startDate: "2026-12-01", endDate: "2026-12-20",
    }];
    expect(resolveActiveSeason(new Date("2026-12-10T12:00:00Z"), overrides)).toBeNull();
    const moved = [{
      eventId: "christmas" as const, seasonYear: 2026, enabled: true,
      startDate: "2026-12-01", endDate: "2026-12-20",
    }];
    expect(resolveActiveSeason(new Date("2026-12-10T12:00:00Z"), moved)?.startDate).toBe("2026-12-01");
    expect(getUpcomingSeasonalEvent(new Date("2026-11-01T12:00:00Z"), overrides).id).toBe("anniversary");
  });
});
