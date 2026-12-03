import { describe, expect, it } from "vitest";
import {
  getActiveSeasonalEvent,
  getLondonDateKey,
  getSeasonalEventsForYear,
  getThanksgivingDateKey,
} from "../src/lib/seasonal-calendar";

describe("Snoozer seasonal calendar", () => {
  it("uses Europe/London rather than the UTC date around midnight", () => {
    expect(getLondonDateKey(new Date("2027-02-11T23:30:00.000Z"))).toBe("2027-02-11");
    expect(getLondonDateKey(new Date("2027-02-12T00:00:00.000Z"))).toBe("2027-02-12");
    expect(getActiveSeasonalEvent(new Date("2027-02-11T23:30:00.000Z"))).toBeNull();
    expect(getActiveSeasonalEvent(new Date("2027-02-12T00:00:00.000Z"))?.id).toBe("valentines");
  });

  it("keeps the New Year window inclusive across the calendar-year boundary", () => {
    const start = getActiveSeasonalEvent(new Date("2026-12-28T00:00:00.000Z"));
    const end = getActiveSeasonalEvent(new Date("2027-01-05T23:59:59.000Z"));
    expect(start).toMatchObject({ id: "new-year", year: 2027, startDate: "2026-12-28", endDate: "2027-01-05" });
    expect(end?.id).toBe("new-year");
    expect(getActiveSeasonalEvent(new Date("2027-01-06T00:00:00.000Z"))).toBeNull();
  });

  it("activates Valentine's Day from 12 to 16 February inclusive", () => {
    expect(getActiveSeasonalEvent(new Date("2027-02-12T12:00:00.000Z"))?.id).toBe("valentines");
    expect(getActiveSeasonalEvent(new Date("2027-02-16T12:00:00.000Z"))?.id).toBe("valentines");
    expect(getActiveSeasonalEvent(new Date("2027-02-17T00:00:00.000Z"))).toBeNull();
  });

  it("activates Halloween from 25 October through 1 November inclusive", () => {
    expect(getActiveSeasonalEvent(new Date("2027-10-25T12:00:00.000Z"))?.id).toBe("halloween");
    expect(getActiveSeasonalEvent(new Date("2027-11-01T12:00:00.000Z"))?.id).toBe("halloween");
    expect(getActiveSeasonalEvent(new Date("2027-11-02T00:00:00.000Z"))).toBeNull();
  });

  it("centres Thanksgiving on the fourth Thursday in November", () => {
    expect(getThanksgivingDateKey(2026)).toBe("2026-11-26");
    const events = getSeasonalEventsForYear(2026);
    const thanksgiving = events.find((candidate) => candidate.id === "thanksgiving");
    expect(thanksgiving).toMatchObject({ startDate: "2026-11-23", endDate: "2026-11-29" });
    expect(getActiveSeasonalEvent(new Date("2026-11-23T12:00:00.000Z"))?.id).toBe("thanksgiving");
    expect(getActiveSeasonalEvent(new Date("2026-11-29T12:00:00.000Z"))?.id).toBe("thanksgiving");
    expect(getActiveSeasonalEvent(new Date("2026-11-30T00:00:00.000Z"))).toBeNull();
  });

  it("centres Snoozer Anniversary on 12 November", () => {
    expect(getActiveSeasonalEvent(new Date("2027-11-09T12:00:00.000Z"))?.id).toBe("anniversary");
    expect(getActiveSeasonalEvent(new Date("2027-11-12T12:00:00.000Z"))?.id).toBe("anniversary");
    expect(getActiveSeasonalEvent(new Date("2027-11-15T12:00:00.000Z"))?.id).toBe("anniversary");
    expect(getActiveSeasonalEvent(new Date("2027-11-16T00:00:00.000Z"))).toBeNull();
  });

  it("activates Christmas from 5 to 27 December inclusive", () => {
    expect(getActiveSeasonalEvent(new Date("2027-12-05T12:00:00.000Z"))?.id).toBe("christmas");
    expect(getActiveSeasonalEvent(new Date("2027-12-27T12:00:00.000Z"))?.id).toBe("christmas");
    expect(getActiveSeasonalEvent(new Date("2027-12-28T00:00:00.000Z"))?.id).toBe("new-year");
  });

  it("does not overlap the anniversary and Thanksgiving windows", () => {
    const anniversary = getSeasonalEventsForYear(2026).find((candidate) => candidate.id === "anniversary");
    const thanksgiving = getSeasonalEventsForYear(2026).find((candidate) => candidate.id === "thanksgiving");
    expect(anniversary && thanksgiving).toBeDefined();
    expect(anniversary!.endDate < thanksgiving!.startDate).toBe(true);
  });
});
