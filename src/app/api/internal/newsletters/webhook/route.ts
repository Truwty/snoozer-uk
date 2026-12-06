import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storageAdmin } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(request: NextRequest) {
  const expected = process.env.NEWSLETTER_PROVIDER_WEBHOOK_SECRET ?? "";
  const supplied = request.headers.get("x-snoozer-webhook-token") ?? "";
  return expected.length >= 32
    && expected.length === supplied.length
    && timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));
}

const eventSchema = z.object({
  eventId: z.string().min(1).max(200).optional(),
  listKey: z.string().regex(/^[A-Za-z0-9_-]{12,100}$/).optional(),
  campaignKey: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
  type: z.enum(["campaign_sent", "delivered", "bounce", "complaint", "unsubscribe"]),
  email: z.email().max(254).optional(),
});

export async function POST(request: NextRequest) {
  if (!authorised(request)) return new NextResponse("Not found.", { status: 404 });

  try {
    const raw = await request.text();
    if (raw.length > 8192) return NextResponse.json({ error: "Payload too large." }, { status: 413 });

    let body: unknown;
    try { body = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
    }

    const event = eventSchema.safeParse(body);
    if (!event.success) return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });

    const email = event.data.email?.trim().toLowerCase() ?? "";
    if (event.data.type !== "campaign_sent" && !email) {
      return NextResponse.json({ error: "An email address is required for this event." }, { status: 400 });
    }
    const eventKey = event.data.eventId ?? createHash("sha256").update(raw).digest("hex");
    const emailHash = createHash("sha256").update(email).digest("hex");
    const { data, error } = await storageAdmin().rpc("service_newsletter_apply_provider_event", {
      p_event_key: eventKey,
      p_list_key: event.data.listKey ?? "",
      p_campaign_key: event.data.campaignKey,
      p_event_type: event.data.type,
      p_email: email,
      p_email_hash: emailHash,
    });
    if (error || data !== true) return NextResponse.json({ error: "Event could not be applied." }, { status: 503 });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }
}
