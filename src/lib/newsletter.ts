import { z } from "zod";

const httpsUrl = z.url().refine((value) => {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}, "Use a secure HTTPS URL.");

const baseBlock = { id: z.uuid() };
export const newsletterBlock = z.discriminatedUnion("type", [
  z.strictObject({ ...baseBlock, type: z.literal("heading"), text: z.string().trim().min(1).max(180) }),
  z.strictObject({ ...baseBlock, type: z.literal("paragraph"), text: z.string().max(3000) }),
  z.strictObject({ ...baseBlock, type: z.literal("quote"), text: z.string().max(3000), attribution: z.string().max(120).optional() }),
  z.strictObject({ ...baseBlock, type: z.literal("image"), url: httpsUrl, alt: z.string().max(180).default("") }),
  z.strictObject({ ...baseBlock, type: z.literal("button"), url: httpsUrl, label: z.string().trim().min(1).max(80) }),
  z.strictObject({ ...baseBlock, type: z.literal("divider") }),
  z.strictObject({ ...baseBlock, type: z.literal("spacer"), size: z.enum(["small", "medium", "large"]).default("medium") }),
]);
export const newsletterBlocks = z.array(newsletterBlock).max(40);
export type NewsletterBlock = z.infer<typeof newsletterBlock>;

export const publicNewsletterAudience = z.strictObject({
  enabled: z.literal(true),
  profileUsername: z.string().regex(/^[a-z][a-z0-9-]{1,28}[a-z0-9]$/),
  title: z.string().min(1).max(90),
  description: z.string().max(240),
  button: z.string().min(1).max(32),
  theme: z.strictObject({
    style: z.enum(["minimal", "creator", "professional", "premium"]),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
});
export type PublicNewsletterAudience = z.infer<typeof publicNewsletterAudience>;

export const newsletterCampaign = z.strictObject({
  id: z.uuid(),
  title: z.string().min(1).max(100),
  subject: z.string().min(1).max(120),
  preheader: z.string().max(180),
  revision: z.number().int().positive(),
  status: z.enum(["draft", "scheduled", "queued", "processing", "submitted", "sent", "failed", "cancelled", "review"]),
  scheduledAt: z.string().nullable().optional(),
  submittedAt: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  recipientCount: z.number().int().nonnegative(),
  deliveredCount: z.number().int().nonnegative(),
  bounceCount: z.number().int().nonnegative(),
  unsubscribeCount: z.number().int().nonnegative(),
  complaintCount: z.number().int().nonnegative(),
  blocks: newsletterBlocks,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NewsletterCampaign = z.infer<typeof newsletterCampaign>;

export const newsletterSubscriber = z.strictObject({
  id: z.uuid(),
  email: z.email().max(254),
  status: z.enum(["pending", "active", "unsubscribed", "bounced", "complaint"]),
  sourcePage: z.string().max(64),
  joinedAt: z.string(),
  confirmedAt: z.string().nullable(),
  unsubscribedAt: z.string().nullable(),
});
export type NewsletterSubscriber = z.infer<typeof newsletterSubscriber>;

export function defaultNewsletterBlocks(): NewsletterBlock[] {
  return [
    { id: crypto.randomUUID(), type: "heading", text: "Your latest update" },
    { id: crypto.randomUUID(), type: "paragraph", text: "Write something your audience will find useful." },
    { id: crypto.randomUUID(), type: "divider" },
  ];
}
