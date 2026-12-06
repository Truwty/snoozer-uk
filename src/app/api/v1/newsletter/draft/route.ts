import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";
import { newsletterBlocks } from "@/lib/newsletter";

export const dynamic = "force-dynamic";

const schema = z.object({
  profile: z.uuid(),
  campaign: z.uuid().nullable(),
  revision: z.number().int().positive().nullable(),
  title: z.string().trim().min(1).max(100),
  subject: z.string().trim().min(1).max(120),
  preheader: z.string().max(180),
  blocks: newsletterBlocks,
});

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 100000) return NextResponse.json({ error: "Draft is too large." }, { status: 413 });

    let body: unknown;
    try { body = JSON.parse(raw); } catch {
      return NextResponse.json({ error: "Invalid draft." }, { status: 400 });
    }

    const input = schema.safeParse(body);
    if (!input.success) return NextResponse.json({ error: "Check the newsletter draft fields." }, { status: 400 });

    const { client } = await requireAccount("/studio/newsletters");
    const { data, error } = await client.rpc("newsletter_save_campaign", {
      p_profile: input.data.profile,
      p_campaign: input.data.campaign,
      p_expected_revision: input.data.revision,
      p_title: input.data.title,
      p_subject: input.data.subject,
      p_preheader: input.data.preheader,
      p_blocks: input.data.blocks,
    });

    const saved = z.object({ id: z.uuid(), revision: z.number().int().positive() }).safeParse(data);
    if (error || !saved.success) {
      return NextResponse.json({ error: "Draft could not be saved. Reload the editor before continuing." }, { status: 409 });
    }

    return NextResponse.json(saved.data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Draft could not be saved." }, { status: 503 });
  }
}
