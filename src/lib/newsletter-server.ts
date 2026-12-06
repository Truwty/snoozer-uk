import "server-only";

import { z } from "zod";
import { anonymousClient, storageAdmin } from "@/lib/supabase";
import { publicNewsletterAudience } from "@/lib/newsletter";
import {
  addContacts,
  createMailingList,
  zohoCampaignsApiConfigured,
} from "@/lib/newsletter/zoho-campaigns";

export async function readPublicNewsletterAudience(username: string) {
  try {
    const { data, error } = await anonymousClient().rpc(
      "get_public_newsletter_audience",
      { p_username: username },
    );
    if (error || data === null) return null;
    const result = publicNewsletterAudience.safeParse(data);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

const subscriberSchema = z.object({
  subscriberId: z.uuid(),
  profileId: z.uuid(),
  email: z.email().max(254),
  name: z.string(),
  description: z.string(),
  listKey: z.string().nullable(),
});

const audienceSchema = z.object({
  profileId: z.uuid(),
  audienceId: z.uuid(),
  ownerId: z.uuid(),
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

export async function syncConfirmedNewsletterSubscriber(subscriberId: string) {
  if (!zohoCampaignsApiConfigured()) return { synced: false };

  const admin = storageAdmin();
  const subscriberResult = await admin.rpc(
    "service_newsletter_get_subscriber_provider_data",
    { p_subscriber: subscriberId },
  );
  if (subscriberResult.error) throw new Error("Newsletter subscriber could not be read.");
  const subscriber = subscriberSchema.safeParse(subscriberResult.data);
  if (!subscriber.success) throw new Error("Newsletter subscriber could not be verified.");

  const audienceResult = await admin.rpc(
    "service_newsletter_get_audience_sync",
    { p_profile: subscriber.data.profileId },
  );
  if (audienceResult.error) throw new Error("Newsletter audience could not be read.");
  const audience = audienceSchema.safeParse(audienceResult.data);
  if (!audience.success) throw new Error("Newsletter audience could not be validated.");

  let listKey = audience.data.listKey;
  let pending = audience.data.contacts.filter((contact) => !contact.providerSyncedAt);

  if (!listKey) {
    if (!pending.length) return { synced: false };
    const firstBatch = pending.slice(0, 10);
    listKey = await createMailingList(
      "Snoozer " + audience.data.username + " " + audience.data.profileId.slice(0, 8),
      audience.data.description || "Confirmed newsletter subscribers for @" + audience.data.username,
      firstBatch.map((contact) => contact.email),
    );

    const linked = await admin.rpc("service_newsletter_set_provider_list_key", {
      p_profile: subscriber.data.profileId,
      p_list_key: listKey,
    });
    if (linked.error || linked.data !== true) {
      throw new Error("Newsletter provider list could not be linked.");
    }

    for (const contact of firstBatch) {
      const marked = await admin.rpc("service_newsletter_mark_provider_synced", {
        p_subscriber: contact.id,
      });
      if (marked.error || marked.data !== true) {
        throw new Error("Newsletter contact sync could not be recorded.");
      }
    }
    const firstIds = new Set(firstBatch.map((contact) => contact.id));
    pending = pending.filter((contact) => !firstIds.has(contact.id));
  }

  for (let offset = 0; offset < pending.length; offset += 10) {
    const batch = pending.slice(offset, offset + 10);
    await addContacts(listKey, batch.map((contact) => contact.email));
    for (const contact of batch) {
      const marked = await admin.rpc("service_newsletter_mark_provider_synced", {
        p_subscriber: contact.id,
      });
      if (marked.error || marked.data !== true) {
        throw new Error("Newsletter contact sync could not be recorded.");
      }
    }
  }

  return { synced: true };
}
