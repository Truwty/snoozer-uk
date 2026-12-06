import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storageAdmin } from "@/lib/supabase";
import { newsletterBlocks } from "@/lib/newsletter";
import { renderNewsletterHtml } from "@/lib/newsletter-html";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const campaign = request.nextUrl.searchParams.get("campaign") ?? "";
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!z.uuid().safeParse(campaign).success || !/^[0-9a-f]{64}$/.test(token)) {
    return new NextResponse("Not found.", { status: 404 });
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await storageAdmin().rpc("service_newsletter_get_campaign_content", {
    p_campaign: campaign,
    p_token_hash: tokenHash,
  });
  if (error || !data) return new NextResponse("Not found.", { status: 404 });

  const content = z.object({
    title: z.string(),
    subject: z.string(),
    preheader: z.string(),
    blocks: newsletterBlocks,
    senderName: z.string(),
    username: z.string(),
  }).safeParse(data);
  if (!content.success) return new NextResponse("Not found.", { status: 404 });

  return new NextResponse(renderNewsletterHtml(content.data), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
