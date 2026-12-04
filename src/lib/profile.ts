import { domainName } from "./domains";
import { z } from "zod";
import { safeLink } from "./safe-link";
import { galleryItem, galleryLimit } from "./gallery";
import { linkAccents } from "./link-accent";
import { countdownTarget } from "./countdown";
import { profileEffects } from "./profile-effects";
import { defaultProfileWidgets, profileWidgets } from "./profile-widgets";
import { profilePageLayout } from "./profile-layout";
import { profileBlocks } from "./profile-blocks";

export const profileRevisionNumber = z.number().int().nonnegative().max(2147483646);
export const profileRevision = z.coerce.number().pipe(profileRevisionNumber);

export const themes = ["midnight", "daybreak", "lagoon"] as const;
export const profileDensities = ["compact", "balanced", "airy"] as const;
export const profileCorners = ["square", "soft", "round"] as const;
export const profileEntrances = ["none", "fade", "rise"] as const;
export const profileLayouts = ["centred", "editorial", "portfolio"] as const;
export const profileTemplateStyles = ["slate","mono","paper","sakura","oni","cel","noir","dusk","grain","terminal","matrix","synthwave","forest","ocean","desert","arcade","esports","pixel","studio","brutalist","gallery","vinyl","waveform","backstage","cloud","bloom","lilac","obsidian","goldline","velvet","monolith","signal-path","contour","prism-cut","solstice","atelier-grid"] as const;
export type ProfileTemplateStyle = typeof profileTemplateStyles[number];
const profileHexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hexadecimal colour.");
const profileCustomColours = z.strictObject({
  background: profileHexColour.optional(),
  text: profileHexColour.optional(),
  accent: profileHexColour.optional(),
  icon: profileHexColour.optional(),
  effect: profileHexColour.optional(),
  gradientStart: profileHexColour.optional(),
  gradientEnd: profileHexColour.optional(),
});
export const avatarFrameSettings = z.strictObject({
  style: z.enum(["none","minimal","double","neon","gradient","orbit","chrome","glass","pulse","holographic","royal","cyber","eclipse","laurel","prism-ring","signal","starlight","shard","halo"]),
  color: profileHexColour.optional(),
  secondaryColor: profileHexColour.optional(),
  width: z.number().int().min(1).max(16).optional(),
  glow: z.number().int().min(0).max(100).optional(),
  motion: z.enum(["none","pulse","rotate","shimmer"]).optional(),
});
export const backgroundAdjustmentSettings = z.strictObject({
  zoom: z.number().int().min(100).max(220).optional(),
  positionX: z.number().int().min(-100).max(100).optional(),
  positionY: z.number().int().min(-100).max(100).optional(),
  brightness: z.number().int().min(50).max(150).optional(),
  contrast: z.number().int().min(50).max(150).optional(),
  saturation: z.number().int().min(0).max(200).optional(),
  overlayColor: profileHexColour.optional(),
  overlayOpacity: z.number().int().min(0).max(80).optional(),
  blur: z.number().int().min(0).max(20).optional(),
  fit: z.enum(["cover","contain","fill"]).optional(),
});
export const profileLinkDesign = z.strictObject({
  url: z.string().trim().min(1).max(2048),
  style: z.enum(["solid","outline","minimal","glass","gradient","neon"]),
  shape: z.enum(["square","soft","pill"]).optional(),
  background: profileHexColour.optional(),
  foreground: profileHexColour.optional(),
  borderColor: profileHexColour.optional(),
  borderWidth: z.number().int().min(0).max(5).optional(),
  shadow: z.boolean().optional(),
  hover: z.enum(["none","lift","glow","scale","shine"]).optional(),
});
export const entranceAnimationSettings = z.strictObject({
  enabled: z.boolean(),
  duration: z.number().int().min(150).max(2400).optional(),
  delay: z.number().int().min(0).max(2000).optional(),
  stagger: z.number().int().min(0).max(1000).optional(),
  easing: z.enum(["ease","ease-in","ease-out","ease-in-out","spring"]).optional(),
  elements: z.strictObject({
    avatar: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap","float","wipe","pop","unfold","snap"]).optional(),
    username: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    bio: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    socials: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    links: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    sections: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    blocks: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
    widgets: z.enum(["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"]).optional(),
  }).optional(),
});
export const defaultAppearance = {
  density: "balanced", corners: "soft", layout: "centred", accent: "theme", entrance: "none",
  font: "system", gradientEnabled: false, opacity: 100, blur: 0,
  monochromeIcons: false, animatedTitle: false, usernameGlow: false, socialGlow: false, badgeGlow: false, swapBoxColors: false,
} as const;
export const profileAppearance = z.strictObject({
  density: z.enum(profileDensities),
  corners: z.enum(profileCorners),
  layout: z.enum(profileLayouts).default(defaultAppearance.layout),
  accent: z.enum(linkAccents).default(defaultAppearance.accent),
  entrance: z.enum(profileEntrances).default(defaultAppearance.entrance),
  backgroundImage: z.uuid().optional(),
  backgroundVideo: z.uuid().optional(),
  customCursorImage: z.uuid().optional(),
  templateStyle: z.enum(profileTemplateStyles).optional(),
  effects: profileEffects.optional(),
  colors: profileCustomColours.optional(),
  avatarFrame: avatarFrameSettings.optional(),
  backgroundAdjustments: backgroundAdjustmentSettings.optional(),
  linkDesign: z.array(profileLinkDesign).max(2000).optional(),
  entranceAnimations: entranceAnimationSettings.optional(),
  font: z.enum(["system", "sans", "serif", "mono"]).optional(),
  gradientEnabled: z.boolean().optional(),
  opacity: z.number().int().min(20).max(100).optional(),
  blur: z.number().int().min(0).max(80).optional(),
  monochromeIcons: z.boolean().optional(),
  animatedTitle: z.boolean().optional(),
  usernameGlow: z.boolean().optional(),
  socialGlow: z.boolean().optional(),
  badgeGlow: z.boolean().optional(),
  swapBoxColors: z.boolean().optional(),
  location: z.string().trim().max(80).refine((value) => !/[\u0000-\u001f\u007f]/.test(value), "Location contains unsupported control characters.").optional(),
  showLocation: z.boolean().optional(),
});
export const profileAppearanceWithBackgroundValidation = profileAppearance.superRefine((appearance, context) => {
  if (appearance.backgroundImage && appearance.backgroundVideo) {
    context.addIssue({ code: "custom", path: ["backgroundVideo"], message: "Choose either a background image or a background video, not both." });
  }
});
export const username = z.string().regex(/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/, "Use 3–30 letters, numbers or hyphens. Start with a letter and end with a letter or number.");

export function canonicalUsername(value: string) {
  const trimmed = value.trim();
  return /^[A-Za-z0-9-]+$/.test(trimmed) ? trimmed.toLowerCase() : "";
}

export { safeLink } from "./safe-link";

const profileAudioMediaPath = /^\/media\/audio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:mp3|m4a|ogg|wav|aac|flac)$/i;

/** Allows public HTTPS links and only the exact same-origin route for uploaded profile audio. */
export function safeProfileLink(value: string) {
  const candidate = value.trim();
  return safeLink(candidate) || profileAudioMediaPath.test(candidate);
}

export const freeProfileLinkLimit = 20;
export const maximumProfileLinkLimit = 2000;

export const link = z.object({
  label: z.string().trim().min(1, "Give each link a label.").max(80),
  url: z.string().trim().max(2048).refine(safeProfileLink, "Enter an HTTP or HTTPS address with a public domain, or use a valid Snoozer audio upload."),
  hidden: z.boolean().optional(),
  mode: z.enum(["icon", "text"]).optional(),
  iconImage: z.uuid().optional(),
  audioCoverImage: z.uuid().optional(),
});

export const textSectionLimits = { count: 6, heading: 80, body: 800 };
export const sectionKinds = ["text", "callout", "quote", "countdown", "project"] as const;
export const sectionLabels: Record<typeof sectionKinds[number], string> = {
  text: "Text", callout: "Callout", quote: "Quote", countdown: "Countdown", project: "Project",
};
const textSection = z.object({
  kind: z.enum(sectionKinds).optional(),
  target: z.string().optional(),
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  heading: z.string().trim().min(1, "Give each text section a heading.").refine(
    (value) => Array.from(value).length <= textSectionLimits.heading, "Section headings can be up to 80 characters."),
  body: z.string().trim().min(1, "Enter text for each section.").refine(
    (value) => Array.from(value).length <= textSectionLimits.body, "Sections can be up to 800 characters."),
}).superRefine((section, context) => {
  if (section.kind === "countdown" && !countdownTarget(section.target ?? "")) {
    context.addIssue({ code: "custom", path: ["target"], message: "Enter a valid countdown date and time in UTC." });
  } else if (section.kind === "project" && (!section.target || section.target.length > 2048 || !safeLink(section.target))) {
    context.addIssue({ code: "custom", path: ["target"], message: "Enter a public HTTP or HTTPS project address." });
  } else if (section.kind !== "countdown" && section.kind !== "project" && section.target !== undefined) {
    context.addIssue({ code: "custom", path: ["target"], message: "Only countdown and project sections have a target." });
  }
});
export type TextSection = z.infer<typeof textSection>;
export const textSections = z.array(textSection).max(textSectionLimits.count);

export const profileSeo = z.strictObject({ title: z.string().trim().max(70), description: z.string().trim().max(160) });

export const profileContent = z.object({
  seo: profileSeo.default({ title: "", description: "" }),
  display_name: z.string().trim().min(1, "Enter a display name.").max(60),
  bio: z.string().trim().max(280),
  theme: z.enum(themes),
  appearance: profileAppearanceWithBackgroundValidation.default(defaultAppearance),
  indexable: z.boolean(),
  links: z.array(link).max(maximumProfileLinkLimit),
  sections: textSections.default([]),
  widgets: profileWidgets.default(defaultProfileWidgets),
  blocks: profileBlocks.default([]),
  pageLayout: profilePageLayout.default({ version: 1, items: [] }),
});

export const publishedProfile = profileContent.extend({
  custom_domain: domainName.optional(),
  domain_renewal: domainName.optional(),
  username,
  avatar: z.uuid().nullable(),
  gallery: z.array(galleryItem).max(galleryLimit).default([]),
});

export const draftProfile = publishedProfile.extend({
  profile_id: z.uuid(),
  revision: z.number().int().nonnegative(),
  published_revision: z.number().int().nonnegative().nullable(),
});

export type ProfileContent = z.infer<typeof profileContent>;
export type DraftProfile = z.infer<typeof draftProfile>;
export type PublishedProfile = z.infer<typeof publishedProfile>;

export function profileBackgroundImage(profile: Pick<PublishedProfile, "appearance" | "gallery">) {
  const id = profile.appearance.backgroundImage;
  return id ? profile.gallery.find((image) => image.id === id) ?? null : null;
}

export function profileBackgroundVideoId(profile: Pick<PublishedProfile, "appearance">) {
  return profile.appearance.backgroundVideo ?? null;
}
