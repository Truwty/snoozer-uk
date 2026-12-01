"use server";

import Stripe from "stripe";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { premiumLiveReadConfig } from "@/lib/premium-live-config";

const slugSchema = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);
const priceIdSchema = z.string().regex(/^price_[A-Za-z0-9]{1,128}$/);
const reasonSchema = z.string().trim().min(8).max(500);

function returnToShop(status: string): never {
  redirect("/owner/achievements/shop?status=" + encodeURIComponent(status));
}

async function ownerAal2(client: Awaited<ReturnType<typeof requireOwner>>["client"]) {
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2";
}

export async function configureCosmeticShopPrice(form: FormData) {
  const slug = slugSchema.safeParse(form.get("slug"));
  const priceId = priceIdSchema.safeParse(form.get("price"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!slug.success || !priceId.success || !reason.success) returnToShop("invalid");

  const { client } = await requireOwner();
  if (!await ownerAal2(client)) returnToShop("mfa-required");

  const config = premiumLiveReadConfig();
  if (!config) returnToShop("stripe-unavailable");

  let account: Stripe.Account;
  let price: Stripe.Price;
  let product: Stripe.Product;
  let productId: string;
  try {
    const stripe = new Stripe(config.key, { timeout: 8000, maxNetworkRetries: 1 });
    [account, price] = await Promise.all([
      stripe.accounts.retrieve(config.accountId),
      stripe.prices.retrieve(priceId.data),
    ]);
    productId = typeof price.product === "string" ? price.product : price.product.id;
    product = await stripe.products.retrieve(productId);
  } catch {
    returnToShop("stripe-unavailable");
  }

  if (account.id !== config.accountId || !account.charges_enabled || !account.details_submitted
    || !price.livemode || !price.active || price.type !== "one_time"
    || price.currency !== "gbp" || !price.unit_amount || price.unit_amount < 50
    || price.unit_amount > 1_000_000
    || !price.tax_behavior || price.tax_behavior === "unspecified") {
    returnToShop("price-not-approved");
  }
  if (!product.livemode || !product.active
    || product.metadata.snoozer_badge_shop !== "true"
    || product.metadata.snoozer_achievement_slug !== slug.data) {
    returnToShop("product-metadata-mismatch");
  }

  const taxBehavior = price.tax_behavior;
  if (taxBehavior !== "inclusive" && taxBehavior !== "exclusive") {
    returnToShop("price-not-approved");
  }
  const { error, data } = await client.rpc("owner_set_achievement_shop_price", {
    p_slug: slug.data,
    p_product: productId,
    p_price: price.id,
    p_amount: price.unit_amount,
    p_tax_behavior: taxBehavior,
    p_reason: reason.data,
  });
  if (error || data !== true) returnToShop(error?.code === "42501" ? "mfa-required" : "save-failed");
  returnToShop("price-saved");
}

export async function setCosmeticShopItem(form: FormData) {
  const slug = slugSchema.safeParse(form.get("slug"));
  const enabled = z.enum(["true", "false"]).safeParse(form.get("enabled"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!slug.success || !enabled.success || !reason.success) returnToShop("invalid");

  const { client } = await requireOwner();
  if (!await ownerAal2(client)) returnToShop("mfa-required");
  const { data, error } = await client.rpc("owner_set_achievement_shop_item", {
    p_slug: slug.data,
    p_enabled: enabled.data === "true",
    p_reason: reason.data,
  });
  if (error || data !== true) returnToShop(error?.code === "42501" ? "mfa-required" : "save-failed");
  returnToShop("item-saved");
}

export async function setCosmeticShopPolicy(form: FormData) {
  const checkout = z.enum(["true", "false"]).safeParse(form.get("checkout"));
  const tax = z.enum(["true", "false"]).safeParse(form.get("tax"));
  const legal = z.enum(["true", "false"]).safeParse(form.get("legal"));
  const automaticTax = z.enum(["true", "false"]).safeParse(form.get("automatic_tax"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!checkout.success || !tax.success || !legal.success || !automaticTax.success || !reason.success) {
    returnToShop("invalid");
  }
  if (checkout.data === "true" && (tax.data !== "true" || legal.data !== "true")) {
    returnToShop("review-required");
  }

  const { client } = await requireOwner();
  if (!await ownerAal2(client)) returnToShop("mfa-required");
  const { data, error } = await client.rpc("owner_set_achievement_shop_policy", {
    p_checkout_enabled: checkout.data === "true",
    p_tax_reviewed: tax.data === "true",
    p_legal_reviewed: legal.data === "true",
    p_automatic_tax_enabled: automaticTax.data === "true",
    p_reason: reason.data,
  });
  if (error || data !== true) returnToShop(error?.code === "42501" ? "mfa-required" : "save-failed");
  returnToShop("policy-saved");
}
