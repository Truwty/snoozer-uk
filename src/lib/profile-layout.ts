import { z } from "zod";
import { profileWidgetKinds, type ProfileWidgetKind } from "@/lib/profile-widgets";

const sectionItem = z.strictObject({
  type: z.literal("section"),
  index: z.number().int().min(0).max(5),
});
const blockItem = z.strictObject({ type: z.literal("block"), id: z.uuid() });
const widgetItem = z.strictObject({ type: z.literal("widget"), kind: z.enum(profileWidgetKinds) });
const layoutItem = z.discriminatedUnion("type", [
  sectionItem,
  blockItem,
  widgetItem,
  z.strictObject({ type: z.literal("links") }),
  z.strictObject({ type: z.literal("widgets") }),
  z.strictObject({ type: z.literal("gallery") }),
]);

export const profilePageLayout = z.strictObject({
  version: z.literal(1),
  items: z.array(layoutItem).max(53),
}).superRefine((value, context) => {
  const keys = value.items.map((item) => item.type === "section" ? `section:${item.index}`
    : item.type === "block" ? `block:${item.id}`
    : item.type === "widget" ? `widget:${item.kind}` : item.type);
  if (new Set(keys).size !== keys.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Page elements must have unique positions." });
  }
});

export type ProfilePageLayout = z.infer<typeof profilePageLayout>;
export type ProfilePageLayoutItem = ProfilePageLayout["items"][number];

export type ProfileLayoutContent = {
  sections: readonly unknown[];
  links: readonly unknown[];
  widgets: {
    guestbook: { enabled: boolean };
    testimonials: { enabled: boolean };
    poll: { enabled: boolean };
    faq: { enabled: boolean };
    tabs: { enabled: boolean };
    updates: { enabled: boolean };
    availability: { enabled: boolean };
    reactions: { enabled: boolean };
    events: { enabled: boolean };
    progress: { enabled: boolean };
    timeline: { enabled: boolean };
    team: { enabled: boolean };
    order?: readonly ProfileWidgetKind[];
  };
  gallery?: readonly unknown[];
  blocks?: readonly { id: string; hidden?: boolean }[];
};

function keyOf(item: ProfilePageLayoutItem): string {
  if (item.type === "section") return `section:${item.index}`;
  if (item.type === "block") return `block:${item.id}`;
  if (item.type === "widget") return `widget:${item.kind}`;
  return item.type;
}

function defaultItems(content: ProfileLayoutContent): ProfilePageLayoutItem[] {
  const items: ProfilePageLayoutItem[] = content.sections.map((_, index) => ({ type: "section", index }));
  for (const block of content.blocks ?? []) if (!block.hidden) items.push({ type: "block", id: block.id });
  if ((content.links as readonly { hidden?: boolean }[]).some((link) => link.hidden !== true)) items.push({ type: "links" });
  const hasWidgets = profileWidgetKinds.some((kind) => content.widgets[kind].enabled);
  if (hasWidgets) {
    // Keep the legacy marker required by the database save contract; each
    // enabled widget is now also a separately draggable canvas item.
    items.push({ type: "widgets" });
    const order = content.widgets.order ?? profileWidgetKinds;
    for (const kind of order) {
      if (content.widgets[kind].enabled) items.push({ type: "widget", kind });
    }
  }
  return items;
}

/** Normalise legacy, stale or partially edited layouts against live draft content. */
export function normalizeProfilePageLayout(
  value: unknown,
  content: ProfileLayoutContent,
): ProfilePageLayout {
  const parsed = profilePageLayout.safeParse(value);
  const candidates = parsed.success && parsed.data.items.length > 0 ? parsed.data.items : defaultItems(content);
  // New canvas layouts persist explicit widget placements. Only expand the
  // legacy grouped marker when the stored layout has no individual widget items.
  const hasExplicitWidgetItems = candidates.some((item) => item.type === "widget");
  const allowed = new Set(defaultItems(content).map(keyOf));
  const items: ProfilePageLayoutItem[] = [];
  const seen = new Set<string>();

  for (const item of candidates) {
    const key = keyOf(item);
    if (!allowed.has(key) || seen.has(key)) continue;
    if (item.type === "section" && item.index >= content.sections.length) continue;
    if (item.type === "block" && !(content.blocks ?? []).some((block) => block.id === item.id && !block.hidden)) continue;
    items.push(item);
    seen.add(key);
    // Expand an old grouped widget entry at its original position. New layouts
    // keep this invisible compatibility marker and persist each widget after it.
    if (item.type === "widgets" && !hasExplicitWidgetItems) {
      const order = content.widgets.order ?? profileWidgetKinds;
      for (const kind of order) {
        const widget = { type: "widget" as const, kind };
        const widgetKey = keyOf(widget);
        if (!content.widgets[kind].enabled || !allowed.has(widgetKey) || seen.has(widgetKey)) continue;
        items.push(widget);
        seen.add(widgetKey);
      }
    }
  }

  for (const item of defaultItems(content)) {
    const key = keyOf(item);
    if (!seen.has(key)) {
      items.push(item);
      seen.add(key);
    }
  }

  return { version: 1, items };
}

export function moveProfilePageElement(
  value: unknown,
  from: number,
  to: number,
  content: ProfileLayoutContent,
): ProfilePageLayout {
  const layout = normalizeProfilePageLayout(value, content);
  if (from < 0 || to < 0 || from >= layout.items.length || to >= layout.items.length || from === to) return layout;
  const items = [...layout.items];
  const [moved] = items.splice(from, 1);
  items.splice(to, 0, moved);
  return { version: 1, items };
}

/**
 * Preserve section references when existing section controls reorder or edit
 * their array. Object identity survives sorting; same-index fallback retains a
 * section when an in-place edit creates its replacement object.
 */
export function remapProfileSectionPositions(
  value: unknown,
  previous: readonly unknown[],
  next: readonly unknown[],
  content: ProfileLayoutContent,
): ProfilePageLayout {
  const layout = normalizeProfilePageLayout(value, { ...content, sections: previous });
  const items: ProfilePageLayoutItem[] = [];

  for (const item of layout.items) {
    if (item.type !== "section") {
      items.push(item);
      continue;
    }
    const prior = previous[item.index];
    let nextIndex = next.indexOf(prior);
    if (nextIndex < 0 && previous.length === next.length && item.index < next.length) nextIndex = item.index;
    if (nextIndex >= 0) items.push({ type: "section", index: nextIndex });
  }

  return normalizeProfilePageLayout({ version: 1, items }, { ...content, sections: next });
}
