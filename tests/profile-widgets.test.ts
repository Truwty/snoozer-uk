import { describe, expect, it } from "vitest";
import { defaultProfileWidgets, profileWidgets } from "../src/lib/profile-widgets";

const legacy = {
  version: 1 as const, order: ["faq", "guestbook", "poll", "testimonials"] as const,
  guestbook: { enabled: true, heading: "Say hello", description: "Leave a note.", maxEntries: 5, submissionsOpen: true },
  testimonials: { enabled: false, heading: "Kind words", items: [] },
  poll: { enabled: false, id: "00000000-0000-4000-8000-000000000011", question: "", options: [], open: true, closesAt: null, showResultsBeforeVote: false },
  faq: { enabled: true, heading: "Questions", items: [{ id: "00000000-0000-4000-8000-000000000012", question: "How?", answer: "Like this." }] },
};

describe("interactive profile widgets v3", () => {
  it("accepts the default disabled v3 configuration", () => {
    expect(defaultProfileWidgets.version).toBe(3);
    expect(defaultProfileWidgets.order).toHaveLength(12);
    expect(new Set(defaultProfileWidgets.order).size).toBe(12);
    expect(profileWidgets.parse(defaultProfileWidgets)).toEqual(defaultProfileWidgets);
  });
  it("normalises v1 data without losing old order or content", () => {
    const parsed = profileWidgets.parse(legacy);
    expect(parsed.version).toBe(3);
    expect(parsed.order.slice(0, 4)).toEqual(legacy.order);
    expect(parsed.order.slice(4)).toEqual(["tabs", "updates", "availability", "reactions", "events", "progress", "timeline", "team"]);
    expect(parsed.guestbook).toEqual(legacy.guestbook);
    expect(parsed.faq.items).toEqual(legacy.faq.items);
    expect(parsed.poll.id).toBe(legacy.poll.id);
    expect(parsed.tabs.enabled).toBe(false);
    expect(parsed.reactions.enabled).toBe(false);
  });
  it("requires twelve unique ordering positions", () => {
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, order: ["faq", "faq", ...defaultProfileWidgets.order.slice(2)] }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, order: defaultProfileWidgets.order.slice(1) }).success).toBe(false);
  });
  it("requires populated testimonials and FAQs before enabling them", () => {
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, testimonials: { ...defaultProfileWidgets.testimonials, enabled: true } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, faq: { ...defaultProfileWidgets.faq, enabled: true } }).success).toBe(false);
  });
  it("validates poll choices and rejects duplicate options", () => {
    const valid = { ...defaultProfileWidgets, poll: {
      ...defaultProfileWidgets.poll, enabled: true, question: "Which widget should we add next?",
      options: [
        { id: "00000000-0000-4000-8000-000000000002", label: "Guestbook" },
        { id: "00000000-0000-4000-8000-000000000003", label: "Polls" },
      ],
    } };
    expect(profileWidgets.safeParse(valid).success).toBe(true);
    expect(profileWidgets.safeParse({ ...valid, poll: { ...valid.poll, options: [
      ...valid.poll.options, { id: "00000000-0000-4000-8000-000000000004", label: " guestbook " },
    ] } }).success).toBe(false);
  });
  it("validates tabs and blocks unsafe link schemes", () => {
    const valid = { ...defaultProfileWidgets, tabs: { enabled: true, heading: "More", items: [
      { id: "00000000-0000-4000-8000-000000000021", title: "Work", body: "My work", url: "https://example.com", buttonLabel: "Open" },
    ] } };
    expect(profileWidgets.safeParse(valid).success).toBe(true);
    expect(profileWidgets.safeParse({ ...valid, tabs: { ...valid.tabs, items: [{ ...valid.tabs.items[0], url: "javascript:alert(1)" }] } }).success).toBe(false);
    const sixTabs = Array.from({ length: 6 }, (_, index) => ({
      id: "00000000-0000-4000-8000-00000000003" + String(index), title: "Tab", body: "Content",
    }));
    expect(profileWidgets.safeParse({ ...valid, tabs: { ...valid.tabs, items: sixTabs } }).success).toBe(false);
  });
  it("allows at most one pinned Creator Update", () => {
    const first = { id: "00000000-0000-4000-8000-000000000031", title: "Launch", body: "The update", pinned: true };
    const second = { id: "00000000-0000-4000-8000-000000000032", title: "Release", body: "Another update", pinned: false };
    const valid = { ...defaultProfileWidgets, updates: { enabled: true, heading: "Updates", items: [first, second] } };
    expect(profileWidgets.safeParse(valid).success).toBe(true);
    expect(profileWidgets.safeParse({ ...valid, updates: { ...valid.updates, items: [first, { ...second, pinned: true }] } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, updates: { ...defaultProfileWidgets.updates, enabled: true } }).success).toBe(false);
  });
  it("strictly validates Availability, Reactions and presentation presets", () => {
    const valid = {
      ...defaultProfileWidgets,
      availability: { enabled: true, heading: "Bookings", status: "limited" as const, message: "A few slots remain", nextAvailableAt: "2027-01-15T09:00:00.000Z", layout: "detailed" as const },
      reactions: { enabled: true, heading: "React", style: "compact" as const },
      presentation: { guestbook: "compact" as const, testimonials: "carousel" as const, poll: "grid" as const, faq: "compact" as const },
    };
    expect(profileWidgets.safeParse(valid).success).toBe(true);
    expect(profileWidgets.safeParse({ ...valid, availability: { ...valid.availability, status: "online" } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...valid, reactions: { ...valid.reactions, extra: true } }).success).toBe(false);
  });
  it("rejects overlong FAQ content and unknown keys", () => {
    const invalid = { ...defaultProfileWidgets, faq: { enabled: true, heading: "Questions", items: [{
      id: "00000000-0000-4000-8000-000000000005", question: "Q".repeat(121), answer: "A",
    }] } };
    expect(profileWidgets.safeParse(invalid).success).toBe(false);
    expect(profileWidgets.safeParse({ ...defaultProfileWidgets, executable: "javascript:alert(1)" }).success).toBe(false);
  });
});
describe("expanded profile widget configuration", () => {
  it("provides twelve widget kinds and five canvas presets", () => {
    expect(defaultProfileWidgets.order).toHaveLength(12);
    expect(Object.keys(defaultProfileWidgets.layout.widths)).toHaveLength(12);
    expect(defaultProfileWidgets.layout.preset).toBe("stacked");
  });
  it("validates all four new widget payloads and rejects unknown or invalid fields", () => {
    const valid = {
      ...defaultProfileWidgets,
      events: { enabled: true, heading: "Events", presentation: "cards", items: [{ id: "00000000-0000-4000-8000-000000000041", title: "Launch", description: "Public event", startsAt: "2027-01-01T18:00:00Z", timezone: "Europe/London", location: "Online", url: "https://example.com/event" }] },
      progress: { enabled: true, heading: "Progress", presentation: "bar", items: [{ id: "00000000-0000-4000-8000-000000000042", title: "Website", description: "Build progress", current: 40, target: 100, unit: "%" }] },
      timeline: { enabled: true, heading: "Milestones", presentation: "vertical", items: [{ id: "00000000-0000-4000-8000-000000000043", title: "Beta", description: "Test release", at: "2027-02-01T12:00:00Z", status: "upcoming" }] },
      team: { enabled: true, heading: "Credits", presentation: "grid", items: [{ id: "00000000-0000-4000-8000-000000000044", name: "Alex", role: "Design", url: "https://example.com/alex" }] },
      layout: { ...defaultProfileWidgets.layout, preset: "grid", widths: { ...defaultProfileWidgets.layout.widths, team: "half" } },
    };
    expect(profileWidgets.safeParse(valid).success).toBe(true);
    expect(profileWidgets.safeParse({ ...valid, team: { ...valid.team, extra: true } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...valid, events: { ...valid.events, items: [{ ...valid.events.items[0], timezone: "Not/A-Timezone" }] } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...valid, layout: { ...valid.layout, preset: "custom" } }).success).toBe(false);
    expect(profileWidgets.safeParse({ ...valid, progress: { ...valid.progress, items: [{ ...valid.progress.items[0], target: 0 }] } }).success).toBe(false);
  });
  it("upgrades V2 data without altering the original eight widgets or order", () => {
    const v2 = {
      version: 2 as const, order: ["guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions"] as const,
      guestbook: defaultProfileWidgets.guestbook, testimonials: defaultProfileWidgets.testimonials, poll: defaultProfileWidgets.poll, faq: defaultProfileWidgets.faq,
      tabs: defaultProfileWidgets.tabs, updates: defaultProfileWidgets.updates, availability: defaultProfileWidgets.availability, reactions: defaultProfileWidgets.reactions,
      presentation: defaultProfileWidgets.presentation,
    };
    const parsed = profileWidgets.parse(v2);
    expect(parsed.version).toBe(3);
    expect(parsed.order.slice(0, 8)).toEqual(v2.order);
    expect(parsed.events.enabled).toBe(false); expect(parsed.progress.enabled).toBe(false);
    expect(parsed.timeline.enabled).toBe(false); expect(parsed.team.enabled).toBe(false);
  });
});
