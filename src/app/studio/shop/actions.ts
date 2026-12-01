"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { accountContactEmail } from "@/lib/auth-contact";
import { requireAccount } from "@/lib/profiles-server";
import { openAchievementShopCheckout } from "@/lib/achievement-shop-live-service";

const slugSchema = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);

export async function startAchievementShopCheckout(form: FormData) {
  const slug = slugSchema.safeParse(form.get("slug"));
  if (!slug.success) redirect("/studio/shop?purchase=unavailable");
  if (form.get("digital_content_consent") !== "on") {
    redirect("/studio/shop?purchase=consent-required");
  }

  const { user } = await requireAccount();
  let checkoutUrl: string;
  try {
    checkoutUrl = await openAchievementShopCheckout(
      user.id,
      slug.data,
      accountContactEmail(user),
      true,
    );
  } catch {
    redirect("/studio/shop?purchase=unavailable");
  }
  redirect(checkoutUrl);
}
