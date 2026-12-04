import { describe, expect, it } from "vitest";
import {
  moveProfilePageElement,
  normalizeProfilePageLayout,
  profilePageLayout,
  remapProfileSectionPositions,
  type ProfileLayoutContent,
} from "../src/lib/profile-layout";

function content(overrides: Partial<ProfileLayoutContent> = {}): ProfileLayoutContent {
  return {
    sections: [{ id: "one" }, { id: "two" }],
    links: [{ label: "Website" }],
    widgets: {
      guestbook: { enabled: false },
      testimonials: { enabled: false },
      poll: { enabled: true },
      faq: { enabled: true },
      tabs: { enabled: false },
      updates: { enabled: false },
      availability: { enabled: false },
      reactions: { enabled: false },
      events: { enabled: false },
      progress: { enabled: false },
      timeline: { enabled: false },
      team: { enabled: false },
    },
    gallery: [{ id: "image-one" }],
    ...overrides,
  };
}

describe("profile page layout", () => {
  it("converts an empty legacy layout into the existing profile's full default order", () => {
    expect(normalizeProfilePageLayout({ version: 1, items: [] }, content()).items).toEqual([
      { type: "section", index: 0 },
      { type: "section", index: 1 },
      { type: "links" },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
    ]);
  });

  it("moves sections, links and individual widgets across category boundaries", () => {
    const current = normalizeProfilePageLayout(undefined, content());
    const pollPosition = current.items.findIndex((item) => item.type === "widget" && item.kind === "poll");
    const moved = moveProfilePageElement(current, pollPosition, 0, content());
    expect(moved.items).toEqual([
      { type: "widget", kind: "poll" },
      { type: "section", index: 0 },
      { type: "section", index: 1 },
      { type: "links" },
      { type: "widgets" },
      { type: "widget", kind: "faq" },
    ]);
  });

  it("keeps section identities mapped correctly when the section editor reorders them", () => {
    const first = { id: "first" };
    const second = { id: "second" };
    const previous = [first, second];
    const initial = normalizeProfilePageLayout(undefined, content({ sections: previous }));
    const reordered = remapProfileSectionPositions(initial, previous, [second, first], content({ sections: [second, first] }));
    expect(reordered.items.slice(0, 2)).toEqual([
      { type: "section", index: 1 },
      { type: "section", index: 0 },
    ]);
  });

  it("removes deleted sections but preserves the other element positions", () => {
    const first = { id: "first" };
    const second = { id: "second" };
    const previous = [first, second];
    const initial = normalizeProfilePageLayout(undefined, content({ sections: previous }));
    const trimmed = remapProfileSectionPositions(initial, previous, [second], content({ sections: [second] }));
    expect(trimmed.items).toEqual([
      { type: "section", index: 0 },
      { type: "links" },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
    ]);
  });

  it("removes the legacy Gallery block from saved layouts", () => {
    const legacy = normalizeProfilePageLayout({
      version: 1,
      items: [
        { type: "section", index: 0 },
        { type: "gallery" },
        { type: "links" },
      ],
    }, content());
    expect(legacy.items).toEqual([
      { type: "section", index: 0 },
      { type: "links" },
      { type: "section", index: 1 },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
    ]);
  });

  it("expands a legacy widget group into individually movable widgets at the same page position", () => {
    const migrated = normalizeProfilePageLayout({
      version: 1,
      items: [
        { type: "section", index: 0 },
        { type: "widgets" },
        { type: "links" },
      ],
    }, content());
    expect(migrated.items).toEqual([
      { type: "section", index: 0 },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
      { type: "links" },
      { type: "section", index: 1 },
    ]);
    expect(profilePageLayout.safeParse(migrated).success).toBe(true);
  });

  it("preserves widget positions interleaved with content after a save and reload", () => {
    const savedOrder = [
      { type: "section" as const, index: 0 },
      { type: "widgets" as const },
      { type: "widget" as const, kind: "faq" as const },
      { type: "links" as const },
      { type: "widget" as const, kind: "poll" as const },
      { type: "section" as const, index: 1 },
    ];
    const reloaded = normalizeProfilePageLayout({ version: 1, items: savedOrder }, content());
    expect(reloaded.items).toEqual(savedOrder);
  });

  it("validates independent widget identifiers and rejects duplicate widget placements", () => {
    expect(profilePageLayout.safeParse({
      version: 1,
      items: [{ type: "widget", kind: "poll" }, { type: "widget", kind: "faq" }],
    }).success).toBe(true);
    expect(profilePageLayout.safeParse({
      version: 1,
      items: [{ type: "widget", kind: "poll" }, { type: "widget", kind: "poll" }],
    }).success).toBe(false);
    expect(profilePageLayout.safeParse({
      version: 1,
      items: [{ type: "widget", kind: "custom-html" }],
    }).success).toBe(false);
  });

  it("keeps new hidden example blocks out of the live layout until made visible", () => {
    const id = "00000000-0000-4000-8000-000000000024";
    const hidden = normalizeProfilePageLayout({ version: 1, items: [] }, content({
      sections: [], links: [], blocks: [{ id, hidden: true }],
      widgets: {
        guestbook: { enabled: false }, testimonials: { enabled: false },
        poll: { enabled: false }, faq: { enabled: false },
        tabs: { enabled: false }, updates: { enabled: false },
        availability: { enabled: false }, reactions: { enabled: false }, events: { enabled: false }, progress: { enabled: false }, timeline: { enabled: false }, team: { enabled: false },
      },
    }));
    expect(hidden.items).toEqual([]);

    const visible = normalizeProfilePageLayout({ version: 1, items: [] }, content({
      sections: [], links: [], blocks: [{ id, hidden: false }],
      widgets: {
        guestbook: { enabled: false }, testimonials: { enabled: false },
        poll: { enabled: false }, faq: { enabled: false },
        tabs: { enabled: false }, updates: { enabled: false },
        availability: { enabled: false }, reactions: { enabled: false }, events: { enabled: false }, progress: { enabled: false }, timeline: { enabled: false }, team: { enabled: false },
      },
    }));
    expect(visible.items).toEqual([{ type: "block", id }]);
  });

  it("preserves multiple distinct custom block references and ignores hidden blocks", () => {
    const first = "00000000-0000-4000-8000-000000000021";
    const second = "00000000-0000-4000-8000-000000000022";
    const blocks = [{ id: first }, { id: second }, { id: "00000000-0000-4000-8000-000000000023", hidden: true }];
    const normalized = normalizeProfilePageLayout({ version: 1, items: [] }, content({ blocks }));
    expect(normalized.items).toEqual([
      { type: "section", index: 0 },
      { type: "section", index: 1 },
      { type: "block", id: first },
      { type: "block", id: second },
      { type: "links" },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
    ]);
    expect(profilePageLayout.safeParse(normalized).success).toBe(true);
    expect(profilePageLayout.safeParse({
      version: 1, items: [{ type: "block", id: first }, { type: "block", id: first }],
    }).success).toBe(false);
  });

  it("rejects duplicate, unknown and out-of-range layout references", () => {
    expect(profilePageLayout.safeParse({
      version: 1,
      items: [{ type: "links" }, { type: "links" }],
    }).success).toBe(false);
    expect(profilePageLayout.safeParse({
      version: 1,
      items: [{ type: "iframe", url: "javascript:alert(1)" }],
    }).success).toBe(false);
    const withStaleIndex = normalizeProfilePageLayout({
      version: 1,
      items: [{ type: "section", index: 5 }, { type: "links" }],
    }, content({ sections: [{ id: "only" }] }));
    expect(withStaleIndex.items).toEqual([
      { type: "links" },
      { type: "section", index: 0 },
      { type: "widgets" },
      { type: "widget", kind: "poll" },
      { type: "widget", kind: "faq" },
    ]);
  });
});
