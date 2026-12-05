import { createHash } from "node:crypto";
import { z } from "zod";
import { readPublished, readPublishedProfilePageById } from "@/lib/profiles-server";
import { username as usernameSchema } from "@/lib/profile";
import { publicDomainContext } from "@/lib/domain-context";
import { siteUrl } from "@/lib/env";
import { storageAdmin } from "@/lib/supabase";
import { boundedBody } from "@/lib/bounded-request";

export const dynamic = "force-dynamic";
const reactionKey = z.enum(["heart", "fire", "clap", "sparkles", "eyes"]);
const querySchema = z.object({ username: usernameSchema, pageId: z.uuid().optional(), visitorToken: z.uuid().optional() });
const bodySchema = z.strictObject({ username: usernameSchema, pageId: z.uuid().optional(), visitorToken: z.uuid(), reaction: reactionKey.nullable() });
const reactionResultSchema = z.strictObject({
  counts: z.strictObject({ heart: z.number().int().nonnegative(), fire: z.number().int().nonnegative(),
    clap: z.number().int().nonnegative(), sparkles: z.number().int().nonnegative(), eyes: z.number().int().nonnegative() }),
  total: z.number().int().nonnegative(),
  selected: reactionKey.nullable(),
});
const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});
function requestContext(request: Request) {
  const domain = publicDomainContext(request, siteUrl().origin);
  return { domain, origin: domain ? "https://" + domain.host : siteUrl().origin };
}
function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

async function enabledProfile(username: string, pageId?: string) {
  if (pageId) {
    const page = await readPublishedProfilePageById(username, pageId);
    return page?.content.widgets?.reactions.enabled ? page : null;
  }
  const profile = await readPublished(username);
  return profile?.widgets.reactions.enabled ? profile : null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    username: url.searchParams.get("username"),
    pageId: url.searchParams.get("pageId") ?? undefined,
    visitorToken: url.searchParams.get("visitorToken") ?? undefined,
  });
  if (!parsed.success) return reply({ error: "Invalid profile." }, 400);
  const { domain } = requestContext(request);
  if (domain && domain.username !== parsed.data.username) return reply({ error: "Reactions unavailable." }, 404);
  try {
    if (!await enabledProfile(parsed.data.username, parsed.data.pageId)) return reply({ error: "Reactions unavailable." }, 404);
    const { data, error } = parsed.data.pageId
      ? await storageAdmin().rpc("get_public_profile_page_reactions", {
          p_username: parsed.data.username, p_page: parsed.data.pageId,
          p_visitor_hash: parsed.data.visitorToken ? tokenHash(parsed.data.visitorToken + ":" + parsed.data.pageId) : null,
        })
      : await storageAdmin().rpc("get_public_profile_reactions", {
          p_username: parsed.data.username,
          p_visitor_hash: parsed.data.visitorToken ? tokenHash(parsed.data.visitorToken) : null,
        });
    if (error || !data) return reply({ error: "Reactions unavailable." }, 503);
    const parsedResult = reactionResultSchema.safeParse(data);
    if (!parsedResult.success) return reply({ error: "Reaction counts unavailable." }, 503);
    return reply(parsedResult.data);
  } catch { return reply({ error: "Reactions unavailable." }, 503); }
}

export async function POST(request: Request) {
  const { domain, origin } = requestContext(request);
  if (request.headers.get("origin") !== origin) return reply({ error: "Origin denied." }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply({ error: "JSON required." }, 415);
  let raw: unknown;
  try {
    const body = await boundedBody(request, 4096);
    if (!body) return reply({ error: "Request too large." }, 413);
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch { return reply({ error: "Invalid request." }, 400); }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return reply({ error: "Invalid reaction." }, 400);
  if (domain && domain.username !== parsed.data.username) return reply({ error: "Reactions unavailable." }, 404);

  try {
    if (!await enabledProfile(parsed.data.username, parsed.data.pageId)) return reply({ error: "Reactions unavailable." }, 404);
    const token = tokenHash(parsed.data.pageId ? parsed.data.visitorToken + ":" + parsed.data.pageId : parsed.data.visitorToken);
    const result = parsed.data.pageId
      ? await storageAdmin().rpc("set_public_profile_page_reaction", {
          p_username: parsed.data.username, p_page: parsed.data.pageId,
          p_visitor_hash: token, p_reaction: parsed.data.reaction,
        })
      : await storageAdmin().rpc("set_public_profile_reaction", {
          p_username: parsed.data.username,
          p_visitor_hash: token,
          p_reaction: parsed.data.reaction,
        });
    if (result.error?.code === "P2601")
      return reply({ error: "Please wait before changing this reaction again." }, 429);
    if (result.error?.code === "P2020") return reply({ error: "Reactions unavailable." }, 404);
    if (result.error) return reply({ error: "Reaction could not be saved." }, 503);
    const parsedResult = reactionResultSchema.safeParse(result.data);
    if (!parsedResult.success) return reply({ error: "Reaction could not be saved." }, 503);
    return reply(parsedResult.data);
  } catch { return reply({ error: "Reaction could not be saved." }, 503); }
}
