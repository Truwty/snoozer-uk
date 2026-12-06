import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";

export const dynamic = "force-dynamic";

function csvCell(value: unknown) {
  return '"' + String(value ?? "").replace(/"/g, '""') + '"';
}

export async function GET(request: NextRequest) {
  const profile = z.uuid().safeParse(request.nextUrl.searchParams.get("profile"));
  if (!profile.success) return new NextResponse("Invalid profile.", { status: 400 });

  try {
    const { client } = await requireAccount("/studio/newsletters");
    const { data, error } = await client.rpc("newsletter_get_export", { p_profile: profile.data });
    if (error) return new NextResponse("Export unavailable.", { status: 503 });

    const rows = z.array(z.object({
      email: z.email().max(254),
      status: z.string(),
      source: z.string(),
      subscribedAt: z.string().nullable(),
      updatedAt: z.string(),
    })).safeParse(data);
    if (!rows.success) return new NextResponse("Export unavailable.", { status: 503 });

    const lines = [
      ["email", "status", "source", "subscribed_at", "updated_at"].map(csvCell).join(","),
      ...rows.data.map((row) =>
        [row.email, row.status, row.source, row.subscribedAt, row.updatedAt].map(csvCell).join(",")
      ),
    ];
    return new NextResponse(lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="snoozer-newsletter-subscribers.csv"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Export unavailable.", { status: 503 });
  }
}
