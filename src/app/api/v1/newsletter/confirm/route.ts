import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storageAdmin } from "@/lib/supabase";
import { syncConfirmedNewsletterSubscriber } from "@/lib/newsletter-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 2048) return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });

    let body: unknown;
    try { body = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });
    }

    const input = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }).safeParse(body);
    if (!input.success) return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });

    const tokenHash = createHash("sha256").update(input.data.token).digest("hex");
    const { data, error } = await storageAdmin().rpc(
      "service_newsletter_confirm_subscription",
      { p_token_hash: tokenHash },
    );
    if (error) return NextResponse.json({ error: "Confirmation is temporarily unavailable." }, { status: 503 });

    const result = z.object({ confirmed: z.boolean(), subscriberId: z.uuid() }).safeParse(data);
    if (!result.success || !result.data.confirmed) {
      return NextResponse.json({ error: "Invalid or expired link." }, { status: 400 });
    }

    try {
      await syncConfirmedNewsletterSubscriber(result.data.subscriberId);
    } catch {
      // Local consent remains valid. The dispatch worker reconciles unsynced confirmed contacts.
    }

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Confirmation is temporarily unavailable." }, { status: 503 });
  }
}
