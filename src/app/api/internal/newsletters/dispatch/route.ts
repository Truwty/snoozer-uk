import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storageAdmin } from "@/lib/supabase";
import { siteUrl } from "@/lib/env";
import {
  addContacts, createCampaign, createMailingList, sendCampaign,
  zohoCampaignsSendingEnabled,
} from "@/lib/newsletter/zoho-campaigns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorised(request: NextRequest) {
  const expected = process.env.NEWSLETTER_DISPATCH_TOKEN ?? "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return expected.length >= 32
    && expected.length === supplied.length
    && timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));
}

const jobsSchema = z.array(z.object({
  jobId: z.uuid(),
  campaignId: z.uuid(),
  profileId: z.uuid(),
  ownerId: z.uuid(),
  title: z.string(),
  subject: z.string(),
  preheader: z.string(),
  blocks: z.array(z.unknown()),
  revision: z.number(),
  recipientCount: z.number().int().nonnegative(),
  senderName: z.string(),
  senderEmail: z.string().nullable(),
  replyToEmail: z.string().nullable(),
  audienceName: z.string(),
})).max(10);

const audienceSchema = z.object({
  username: z.string(),
  name: z.string(),
  description: z.string(),
  listKey: z.string().nullable(),
  contacts: z.array(z.object({
    id: z.uuid(),
    email: z.email().max(254),
    providerSyncedAt: z.string().nullable(),
  })).max(5000),
});

async function finish(jobId: string, result: "submitted" | "failed" | "review", code: string) {
  const response = await storageAdmin().rpc("service_newsletter_finish_campaign_job", {
    p_job: jobId,
    p_result: result,
    p_error_code: code,
  });
  if (response.error) throw new Error("Newsletter queue state could not be updated.");
}

async function ensureProviderList(profileId: string) {
  const admin = storageAdmin();
  const response = await admin.rpc("service_newsletter_get_audience_sync", { p_profile: profileId });
  if (response.error) throw new Error("Newsletter audience could not be read.");
  const parsed = audienceSchema.safeParse(response.data);
  if (!parsed.success) throw new Error("Newsletter audience could not be validated.");

  let listKey = parsed.data.listKey;
  let unsynced = parsed.data.contacts.filter((contact) => !contact.providerSyncedAt);

  if (!listKey) {
    if (!unsynced.length) throw new Error("Newsletter audience is empty.");
    const first = unsynced.slice(0, 10);
    listKey = await createMailingList(
      "Snoozer " + parsed.data.username + " " + profileId.slice(0, 8),
      parsed.data.description || "Confirmed newsletter subscribers for @" + parsed.data.username,
      first.map((contact) => contact.email),
    );
    const saved = await admin.rpc("service_newsletter_set_provider_list_key", {
      p_profile: profileId,
      p_list_key: listKey,
    });
    if (saved.error || saved.data !== true) throw new Error("Newsletter provider list could not be linked.");

    for (const contact of first) {
      const marked = await admin.rpc("service_newsletter_mark_provider_synced", { p_subscriber: contact.id });
      if (marked.error || marked.data !== true) throw new Error("Newsletter provider contact sync failed.");
    }
    const firstIds = new Set(first.map((contact) => contact.id));
    unsynced = unsynced.filter((contact) => !firstIds.has(contact.id));
  }

  for (let offset = 0; offset < unsynced.length; offset += 10) {
    const batch = unsynced.slice(offset, offset + 10);
    await addContacts(listKey, batch.map((contact) => contact.email));
    for (const contact of batch) {
      const marked = await admin.rpc("service_newsletter_mark_provider_synced", { p_subscriber: contact.id });
      if (marked.error || marked.data !== true) throw new Error("Newsletter provider contact sync failed.");
    }
  }

  return listKey;
}

export async function POST(request: NextRequest) {
  if (!authorised(request)) return new NextResponse("Not found.", { status: 404 });
  if (!zohoCampaignsSendingEnabled()) {
    return NextResponse.json({ error: "Newsletter campaigns are disabled." }, { status: 503 });
  }

  const admin = storageAdmin();
  const runtimeResult = await admin.rpc("service_newsletter_get_runtime_status");
  const runtime = z.object({
    sendingEnabled: z.boolean(),
    monthlyRecipientLimit: z.number().int().positive(),
    recipientsReserved: z.number().int().nonnegative(),
    recipientsSubmitted: z.number().int().nonnegative(),
  }).safeParse(runtimeResult.data);

  if (runtimeResult.error || !runtime.success || !runtime.data.sendingEnabled) {
    return NextResponse.json({ error: "Database newsletter sending gate is disabled." }, { status: 503 });
  }

  const claimResult = await admin.rpc("service_newsletter_claim_campaign_jobs", { p_limit: 5 });
  if (claimResult.error) return NextResponse.json({ error: "Newsletter queue is unavailable." }, { status: 503 });
  const jobs = jobsSchema.safeParse(claimResult.data);
  if (!jobs.success) return NextResponse.json({ error: "Newsletter queue returned invalid jobs." }, { status: 503 });

  let submitted = 0;
  let failed = 0;
  let review = 0;

  for (const job of jobs.data) {
    if (!job.senderEmail || !z.email().safeParse(job.senderEmail).success) {
      await finish(job.jobId, "failed", "sender_not_configured");
      failed += 1;
      continue;
    }

    if (runtime.data.recipientsReserved + runtime.data.recipientsSubmitted > runtime.data.monthlyRecipientLimit
      || job.recipientCount > runtime.data.monthlyRecipientLimit) {
      await finish(job.jobId, "failed", "provider_quota_guard");
      failed += 1;
      continue;
    }

    try {
      const listKey = await ensureProviderList(job.profileId);
      const contentToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(contentToken).digest("hex");
      const registered = await admin.rpc("service_newsletter_register_content_token", {
        p_campaign: job.campaignId,
        p_token_hash: tokenHash,
      });
      if (registered.error || registered.data !== true) throw new Error("Content token could not be registered.");

      const contentUrl = new URL("/api/v1/newsletter/content", siteUrl());
      contentUrl.searchParams.set("campaign", job.campaignId);
      contentUrl.searchParams.set("token", contentToken);

      const providerCampaignKey = await createCampaign({
        name: job.title,
        subject: job.subject,
        fromEmail: job.senderEmail,
        fromName: job.senderName || job.audienceName,
        contentUrl: contentUrl.toString(),
        listKey,
        replyTo: job.replyToEmail,
      });

      const stored = await admin.rpc("service_newsletter_store_provider_campaign", {
        p_job: job.jobId,
        p_provider_key: providerCampaignKey,
      });
      if (stored.error || stored.data !== true) {
        await finish(job.jobId, "review", "provider_campaign_state_unknown");
        review += 1;
        continue;
      }

      try {
        await sendCampaign(providerCampaignKey);
        await finish(job.jobId, "submitted", "provider_accepted");
        submitted += 1;
      } catch {
        // The provider may have accepted a send before the connection failed.
        // Manual review avoids retrying an ambiguous send and duplicating mail.
        await finish(job.jobId, "review", "provider_send_outcome_unknown");
        review += 1;
      }
    } catch {
      // Campaign creation or contact sync may have succeeded remotely despite a timeout.
      await finish(job.jobId, "review", "provider_operation_outcome_unknown");
      review += 1;
    }
  }

  return NextResponse.json(
    { ok: true, claimed: jobs.data.length, submitted, failed, review },
    { headers: { "Cache-Control": "no-store" } },
  );
}
