import { createHash, createHmac, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storageAdmin } from "@/lib/supabase";
import { siteUrl } from "@/lib/env";
import { sendSnoozerEmail } from "@/lib/email/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  username: z.string().min(2).max(30).regex(/^[a-z0-9-]+$/i),
  email: z.email().max(254),
  pagePath: z.string().max(64).regex(/^\\/[a-z0-9/-]*$/i),
  consent: z.literal(true),
  website: z.string().max(0).optional(),
});

function visitorAddress(request: NextRequest) {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real && real.length <= 128) return real;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim()).filter(Boolean);
  const nearest = forwarded?.at(-1);
  return nearest && nearest.length <= 128 ? nearest : null;
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 4096) return NextResponse.json({ error: "Invalid request." }, { status: 413 });

    let body: unknown;
    try { body = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const input = schema.safeParse(body);
    if (!input.success) {
      return NextResponse.json({ error: "Enter a valid email address and accept newsletter consent." }, { status: 400 });
    }

    if (input.data.website) {
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (!origin || !host) return NextResponse.json({ error: "Signup is temporarily unavailable." }, { status: 403 });

    let originUrl: URL;
    try { originUrl = new URL(origin); } catch {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }
    if (!["https:", "http:"].includes(originUrl.protocol) || originUrl.host.toLowerCase() !== host.toLowerCase()) {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }

    const pepper = process.env.NEWSLETTER_RATE_LIMIT_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    const address = visitorAddress(request);
    if (pepper.length < 24 || !address) {
      return NextResponse.json({ error: "Signup is temporarily unavailable." }, { status: 503 });
    }
    const fingerprint = createHmac("sha256", pepper)
      .update(address + "|" + (request.headers.get("user-agent") ?? "").slice(0, 200))
      .digest("hex");

    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { data, error } = await storageAdmin().rpc("service_newsletter_request_subscription", {
      p_username: input.data.username,
      p_email: input.data.email.trim().toLowerCase(),
      p_token_hash: tokenHash,
      p_source_page: input.data.pagePath,
      p_fingerprint: fingerprint,
    });
    if (error) return NextResponse.json({ error: "Signup is temporarily unavailable." }, { status: 503 });

    const status = z.object({
      status: z.enum(["confirmation_requested", "already_active", "unavailable", "rate_limited"]),
    }).safeParse(data);
    if (!status.success) return NextResponse.json({ error: "Signup is temporarily unavailable." }, { status: 503 });

    if (status.data.status === "rate_limited") {
      return NextResponse.json({ error: "Too many signup attempts. Please try again later." }, { status: 429 });
    }

    if (status.data.status === "confirmation_requested") {
      const confirmationUrl = new URL("/newsletter/confirm", siteUrl());
      confirmationUrl.searchParams.set("token", token);
      const sent = await sendSnoozerEmail(
        input.data.email.trim().toLowerCase(),
        "Confirm your newsletter subscription",
        "You asked to receive newsletter updates from @" + input.data.username
          + ". Press the confirmation button on this page to opt in. The link expires in two hours.\\n\\n"
          + confirmationUrl.toString()
          + "\\n\\nIf you did not request this, ignore this email.",
        "newsletter-confirmation-" + tokenHash,
      );
      if (!sent) {
        return NextResponse.json({ error: "The confirmation email could not be sent. Please try again later." }, { status: 503 });
      }
    }

    return NextResponse.json({
      ok: true,
      message: "If this address can be subscribed, confirmation instructions have been sent.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Signup is temporarily unavailable." }, { status: 503 });
  }
}
