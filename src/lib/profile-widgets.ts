import { z } from "zod";

export const legacyProfileWidgetKinds = ["guestbook", "testimonials", "poll", "faq"] as const;
export const profileWidgetKindsV2 = [
  "guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions",
] as const;
export const profileWidgetKinds = [
  ...profileWidgetKindsV2, "events", "progress", "timeline", "team",
] as const;
export type ProfileWidgetKind = typeof profileWidgetKinds[number];

const uuid = z.uuid();
const httpUrl = z.string().trim().max(2048).url().refine(
  (value) => /^https?:\/\//i.test(value),
  "Use a public HTTP or HTTPS address.",
);
const testimonial = z.strictObject({
  id: uuid, quote: z.string().trim().min(1).max(500), author: z.string().trim().min(1).max(80),
  role: z.string().trim().max(80),
});
const faqItem = z.strictObject({
  id: uuid, question: z.string().trim().min(1).max(120), answer: z.string().trim().min(1).max(1000),
});
const pollOption = z.strictObject({ id: uuid, label: z.string().trim().max(80) });

const legacyProfileWidgets = z.strictObject({
  version: z.literal(1),
  order: z.array(z.enum(legacyProfileWidgetKinds)).length(4).refine(
    (items) => new Set(items).size === legacyProfileWidgetKinds.length,
    "Each legacy widget must have one unique position.",
  ),
  guestbook: z.strictObject({
    enabled: z.boolean(), heading: z.string().trim().min(1).max(80),
    description: z.string().max(240), maxEntries: z.number().int().min(1).max(10),
    submissionsOpen: z.boolean(),
  }),
  testimonials: z.strictObject({
    enabled: z.boolean(), heading: z.string().trim().min(1).max(80), items: z.array(testimonial).max(6),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one testimonial before enabling this widget.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Testimonial identifiers must be unique.",
    });
  }),
  poll: z.strictObject({
    enabled: z.boolean(), id: uuid, question: z.string().trim().max(180), options: z.array(pollOption).max(6),
    open: z.boolean(), closesAt: z.iso.datetime({ offset: true }).nullable(), showResultsBeforeVote: z.boolean(),
  }).superRefine((value, context) => {
    if (value.enabled && value.question.length < 5) context.addIssue({
      code: "custom", path: ["question"], message: "Poll questions must contain at least five characters.",
    });
    if (value.enabled && (value.options.length < 2 || value.options.some((option) => !option.label))) context.addIssue({
      code: "custom", path: ["options"], message: "Add two to six non-empty voting options.",
    });
    if (new Set(value.options.map((option) => option.id)).size !== value.options.length) context.addIssue({
      code: "custom", path: ["options"], message: "Poll option identifiers must be unique.",
    });
  }),
  faq: z.strictObject({
    enabled: z.boolean(), heading: z.string().trim().min(1).max(80), items: z.array(faqItem).max(10),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one question before enabling the FAQ.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "FAQ identifiers must be unique.",
    });
  }),
}).superRefine((value, context) => {
  const labels = value.poll.options.map((option) => option.label.trim().toLocaleLowerCase("en-GB")).filter(Boolean);
  if (new Set(labels).size !== labels.length) context.addIssue({
    code: "custom", path: ["poll", "options"], message: "Poll options must be different.",
  });
});

const tabItem = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(40),
  body: z.string().trim().min(1).max(1000),
  url: httpUrl.optional(),
  buttonLabel: z.string().trim().max(40).optional(),
});
const updateItem = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(500),
  url: httpUrl.optional(),
  buttonLabel: z.string().trim().max(40).optional(),
  pinned: z.boolean(),
});

const profileWidgetsV2 = z.strictObject({
  version: z.literal(2),
  order: z.array(z.enum(profileWidgetKindsV2)).length(8).refine(
    (items) => new Set(items).size === profileWidgetKindsV2.length,
    "Each widget must have one unique position.",
  ),
  guestbook: legacyProfileWidgets.shape.guestbook,
  testimonials: legacyProfileWidgets.shape.testimonials,
  poll: legacyProfileWidgets.shape.poll.superRefine((value, context) => {
    const labels = value.options.map((option) => option.label.trim().toLocaleLowerCase("en-GB")).filter(Boolean);
    if (new Set(labels).size !== labels.length) context.addIssue({
      code: "custom", path: ["options"], message: "Poll options must be different.",
    });
  }),
  faq: legacyProfileWidgets.shape.faq,
  tabs: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(tabItem).max(5),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one tab before enabling Tabbed Content.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Tab identifiers must be unique.",
    });
  }),
  updates: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(updateItem).max(8),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one update before enabling Creator Updates.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Update identifiers must be unique.",
    });
    if (value.items.filter((item) => item.pinned).length > 1) context.addIssue({
      code: "custom", path: ["items"], message: "Only one update can be pinned.",
    });
  }),
  availability: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    status: z.enum(["available", "limited", "unavailable"]),
    message: z.string().trim().max(160),
    nextAvailableAt: z.iso.datetime({ offset: true }).nullable(),
    layout: z.enum(["compact", "detailed"]),
  }),
  reactions: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    style: z.enum(["compact", "pills"]),
  }),
  presentation: z.strictObject({
    guestbook: z.enum(["list", "compact"]),
    testimonials: z.enum(["stacked", "carousel"]),
    poll: z.enum(["list", "grid"]),
    faq: z.enum(["accordion", "compact"]),
  }),
});


const dateTime = z.iso.datetime({ offset: true });
const timeZone = z.string().trim().min(1).max(80).refine((value) => {
  try {
    Intl.DateTimeFormat("en-GB", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}, "Use a valid IANA timezone.");
const eventItem = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
  startsAt: dateTime,
  timezone: timeZone,
  location: z.string().trim().max(120),
  url: httpUrl.optional(),
});
const progressItem = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(160),
  current: z.number().finite().min(0).max(1_000_000_000),
  target: z.number().finite().gt(0).max(1_000_000_000),
  unit: z.string().trim().max(20),
});
const milestoneItem = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
  at: dateTime,
  status: z.enum(["completed", "in_progress", "upcoming"]),
});
const teamItem = z.strictObject({
  id: uuid,
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(80),
  url: httpUrl.optional(),
});

const layoutWidth = z.enum(["full", "half", "third"]);
const layoutAlignment = z.enum(["left", "center", "right"]);
const widgetLayoutV3 = z.strictObject({
  preset: z.enum(["stacked", "split", "grid", "editorial", "compact"]),
  spacing: z.enum(["compact", "balanced", "spacious"]),
  widths: z.strictObject({
    guestbook: layoutWidth, testimonials: layoutWidth, poll: layoutWidth, faq: layoutWidth,
    tabs: layoutWidth, updates: layoutWidth, availability: layoutWidth, reactions: layoutWidth,
    events: layoutWidth, progress: layoutWidth, timeline: layoutWidth, team: layoutWidth,
  }),
  alignments: z.strictObject({
    guestbook: layoutAlignment, testimonials: layoutAlignment, poll: layoutAlignment, faq: layoutAlignment,
    tabs: layoutAlignment, updates: layoutAlignment, availability: layoutAlignment, reactions: layoutAlignment,
    events: layoutAlignment, progress: layoutAlignment, timeline: layoutAlignment, team: layoutAlignment,
  }),
});

const profileWidgetsV3 = profileWidgetsV2.extend({
  version: z.literal(3),
  order: z.array(z.enum(profileWidgetKinds)).length(12).refine(
    (items) => new Set(items).size === profileWidgetKinds.length,
    "Each widget must have one unique position.",
  ),
  events: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(eventItem).max(8),
    presentation: z.enum(["list", "cards"]),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one event before enabling this widget.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Event identifiers must be unique.",
    });
  }),
  progress: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(progressItem).max(4),
    presentation: z.enum(["bar", "ring", "number"]),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one project before enabling this widget.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Project identifiers must be unique.",
    });
  }),
  timeline: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(milestoneItem).max(12),
    presentation: z.enum(["vertical", "horizontal"]),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one milestone before enabling this widget.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Milestone identifiers must be unique.",
    });
  }),
  team: z.strictObject({
    enabled: z.boolean(),
    heading: z.string().trim().min(1).max(80),
    items: z.array(teamItem).max(6),
    presentation: z.enum(["grid", "list", "compact"]),
  }).superRefine((value, context) => {
    if (value.enabled && value.items.length === 0) context.addIssue({
      code: "custom", path: ["items"], message: "Add at least one collaborator before enabling this widget.",
    });
    if (new Set(value.items.map((item) => item.id)).size !== value.items.length) context.addIssue({
      code: "custom", path: ["items"], message: "Team member identifiers must be unique.",
    });
  }),
  layout: widgetLayoutV3,
});

const defaultWidgetLayoutV3: z.infer<typeof widgetLayoutV3> = {
  preset: "stacked",
  spacing: "balanced",
  widths: {
    guestbook: "third", testimonials: "third", poll: "third", faq: "third",
    tabs: "third", updates: "third", availability: "third", reactions: "third",
    events: "third", progress: "third", timeline: "third", team: "third",
  },
  alignments: {
    guestbook: "left", testimonials: "left", poll: "left", faq: "left",
    tabs: "left", updates: "left", availability: "left", reactions: "left",
    events: "left", progress: "left", timeline: "left", team: "left",
  },
};

export const defaultProfileWidgets: z.infer<typeof profileWidgetsV3> = {
  version: 3,
  order: [...profileWidgetKinds],
  guestbook: { enabled: false, heading: "Guestbook", description: "Leave a message.", maxEntries: 10, submissionsOpen: true },
  testimonials: { enabled: false, heading: "Testimonials", items: [] },
  poll: { enabled: false, id: "00000000-0000-4000-8000-000000000001", question: "", options: [], open: true, closesAt: null, showResultsBeforeVote: false },
  faq: { enabled: false, heading: "Frequently asked questions", items: [] },
  tabs: { enabled: false, heading: "More about me", items: [] },
  updates: { enabled: false, heading: "Latest updates", items: [] },
  availability: { enabled: false, heading: "Availability", status: "available", message: "", nextAvailableAt: null, layout: "compact" },
  reactions: { enabled: false, heading: "Leave a reaction", style: "pills" },
  events: { enabled: false, heading: "Upcoming events", items: [], presentation: "cards" },
  progress: { enabled: false, heading: "Projects in progress", items: [], presentation: "bar" },
  timeline: { enabled: false, heading: "Milestones", items: [], presentation: "vertical" },
  team: { enabled: false, heading: "Team & credits", items: [], presentation: "grid" },
  presentation: { guestbook: "list", testimonials: "stacked", poll: "list", faq: "accordion" },
  layout: defaultWidgetLayoutV3,
};

export const profileWidgets = z.union([profileWidgetsV3, profileWidgetsV2, legacyProfileWidgets]).transform((value) => {
  if (value.version === 3) return value;
  return {
    ...defaultProfileWidgets,
    ...value,
    version: 3 as const,
    order: [...value.order, ...profileWidgetKinds.filter((kind) => !value.order.includes(kind as never))],
    events: defaultProfileWidgets.events,
    progress: defaultProfileWidgets.progress,
    timeline: defaultProfileWidgets.timeline,
    team: defaultProfileWidgets.team,
    layout: defaultWidgetLayoutV3,
  } as z.infer<typeof profileWidgetsV3>;
});
export type ProfileWidgets = z.output<typeof profileWidgets>;
