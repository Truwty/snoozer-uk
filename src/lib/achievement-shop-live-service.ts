import "server-only";

import Stripe from "stripe";
import { z } from "zod";
import { achievementShopLiveConfig } from "./achievement-shop-config";
import { siteUrl } from "./env";
import { storageAdmin } from "./supabase";
import { verifiedLiveStripeUrl } from "./premium-live-proof";
import { sendOwnerMail } from "./owner/mail-readiness";

const slugSchema = z.string().regex(/^[a-z][a-z0-9-]{1,63}$/);
const priceId = z.string().regex(/^price_[A-Za-z0-9]{1,128}$/);
const productId = z.string().regex(/^prod_[A-Za-z0-9]{1,128}$/);
const sessionId = z.string().regex(/^cs_live_[A-Za-z0-9]{1,128}$/);
const paymentIntentId = z.string().regex(/^pi_[A-Za-z0-9]{1,128}$/);

const offerSchema = z.object({
  achievement_slug: slugSchema,
  product_id: productId,
  price_id: priceId,
  currency: z.literal("gbp"),
  unit_amount: z.number().int().min(50).max(1_000_000),
  tax_behavior: z.enum(["inclusive", "exclusive"]),
  automatic_tax_enabled: z.boolean(),
});

const attemptSchema = z.object({
  id: z.uuid(),
  slug: slugSchema,
  priceId,
  productId,
  amount: z.number().int().min(50).max(1_000_000),
  currency: z.literal("gbp"),
  taxBehavior: z.enum(["inclusive", "exclusive"]),
  automaticTaxEnabled: z.boolean(),
  sessionId: sessionId.nullable(),
  expires: z.number().int().positive(),
  originalAmount: z.number().int().positive().optional(),
  discountAmount: z.number().int().nonnegative().optional(),
  seasonalPromotionId: z.string().uuid().nullable().optional(),
});

async function stripeForShop() {
  const config = achievementShopLiveConfig();
  if (!config) throw new Error("Cosmetic badge Checkout is not enabled.");
  const stripe = new Stripe(config.key, { timeout: 8000, maxNetworkRetries: 1 });
  const account = await stripe.accounts.retrieve(config.accountId);
  if (account.id !== config.accountId || !account.charges_enabled || !account.details_submitted) {
    throw new Error("The Snoozer Stripe account is not ready for cosmetic purchases.");
  }
  return { stripe, accountId: config.accountId };
}

export async function achievementShopCatalogueOffers() {
  if (!achievementShopLiveConfig()) return [];
  const { data, error } = await storageAdmin().rpc("list_achievement_shop_offers");
  if (error || !data) return [];
  const parsed = z.array(offerSchema).max(50).safeParse(data);
  return parsed.success ? parsed.data : [];
}

async function verifyShopPrice(
  stripe: Stripe,
  offer: {
    priceId: string;
    productId: string;
    slug: string;
    amount: number;
    currency: "gbp";
    taxBehavior: "inclusive" | "exclusive";
  },
  requireActive = true,
) {
  const price = await stripe.prices.retrieve(offer.priceId);
  const actualProduct = typeof price.product === "string" ? price.product : price.product.id;
  if (!price.livemode || (requireActive && !price.active) || price.type !== "one_time"
    || price.currency !== offer.currency || price.unit_amount !== offer.amount
    || price.tax_behavior !== offer.taxBehavior || actualProduct !== offer.productId) {
    throw new Error("Stripe Price does not match the Owner-approved cosmetic offer.");
  }

  const product = await stripe.products.retrieve(actualProduct);
  if (!product.livemode || (requireActive && !product.active)
    || (requireActive && (
      product.metadata.snoozer_badge_shop !== "true"
      || product.metadata.snoozer_achievement_slug !== offer.slug
    ))) {
    throw new Error("Stripe Product is not marked for this Snoozer cosmetic achievement.");
  }
  return { price, product };
}

export async function openAchievementShopCheckout(
  ownerId: string,
  rawSlug: unknown,
  email: string | null,
  digitalContentConsent: boolean,
) {
  if (digitalContentConsent !== true) throw new Error("Digital content consent is required before Checkout.");
  const slug = slugSchema.parse(rawSlug);
  const { stripe } = await stripeForShop();
  const offers = await achievementShopCatalogueOffers();
  const offer = offers.find((item) => item.achievement_slug === slug);
  if (!offer) throw new Error("This cosmetic is not currently available for purchase.");

  const prepared = await storageAdmin().rpc("prepare_achievement_shop_checkout", {
    p_owner: ownerId,
    p_slug: slug,
  });
  if (prepared.error || !prepared.data) {
    throw new Error("This cosmetic cannot be purchased by this account.");
  }
  const attempt = attemptSchema.parse(prepared.data);
  const discountStateResult = await storageAdmin().rpc("get_achievement_shop_checkout_discount_data", {
    p_owner: ownerId,
    p_attempt: attempt.id,
  });
  if (discountStateResult.error || !discountStateResult.data) {
    throw new Error("The cosmetic checkout discount state could not be verified.");
  }
  const discountState = z.object({
    amount: z.number().int().positive(),
    originalAmount: z.number().int().positive(),
    discountAmount: z.number().int().nonnegative(),
    seasonalPromotionId: z.string().uuid().nullable(),
    couponId: z.string().nullable(),
    sessionId: z.string().nullable(),
  }).parse(discountStateResult.data);
  const originalAmount = discountState.originalAmount;
  let discountAmount = discountState.discountAmount;
  let seasonalPromotionId = discountState.seasonalPromotionId;
  let couponId = discountState.couponId;

  if (!attempt.sessionId && !seasonalPromotionId) {
    const reservationResult = await storageAdmin().rpc("reserve_seasonal_shop_promotion", {
      p_owner: ownerId,
      p_attempt: attempt.id,
      p_slug: slug,
      p_original_amount: originalAmount,
      p_product_id: offer.product_id,
    });
    if (reservationResult.error) {
      throw new Error("The seasonal cosmetic promotion could not be reserved.");
    }
    const reservation = z.object({
      available: z.boolean(),
      promotionId: z.string().uuid().optional(),
      couponId: z.string().optional(),
      discountAmount: z.number().int().nonnegative().optional(),
      originalAmount: z.number().int().positive().optional(),
    }).parse(reservationResult.data);
    if (reservation.available) {
      seasonalPromotionId = reservation.promotionId ?? null;
      couponId = reservation.couponId ?? null;
      discountAmount = reservation.discountAmount ?? 0;
      if (!seasonalPromotionId || !couponId || discountAmount < 1 ||
          reservation.originalAmount !== originalAmount || discountAmount > originalAmount - 50) {
        throw new Error("The seasonal promotion reservation did not match the approved cosmetic Price.");
      }
    }
  }

  const finalAmount = originalAmount - discountAmount;
  if (originalAmount !== attempt.amount && !attempt.sessionId) {
    throw new Error("The approved cosmetic Price changed during checkout preparation.");
  }
  if (!Number.isInteger(finalAmount) || finalAmount < 50
    || discountAmount > originalAmount - 50
    || (discountAmount === 0 && (seasonalPromotionId !== null || couponId !== null))
    || (discountAmount > 0 && (!seasonalPromotionId || !couponId))) {
    throw new Error("The seasonal promotion amount or reservation is invalid.");
  }

  if (attempt.slug !== slug || attempt.priceId !== offer.price_id
    || attempt.productId !== offer.product_id || originalAmount !== offer.unit_amount
    || attempt.currency !== offer.currency || attempt.taxBehavior !== offer.tax_behavior
    || attempt.automaticTaxEnabled !== offer.automatic_tax_enabled
    || (attempt.sessionId && attempt.amount !== finalAmount)) {
    throw new Error("The approved cosmetic offer changed. Refresh and try again.");
  }
  await verifyShopPrice(stripe, {
    priceId: offer.price_id, productId: offer.product_id, slug,
    amount: offer.unit_amount, currency: offer.currency, taxBehavior: offer.tax_behavior,
  });

  if (seasonalPromotionId && couponId && discountAmount > 0) {
    const coupon = await stripe.coupons.retrieve(couponId);
    if (!coupon.livemode || !coupon.valid || coupon.duration !== "once"
      || coupon.currency !== "gbp" || coupon.amount_off !== discountAmount
      || !coupon.applies_to?.products?.includes(offer.product_id)
      || coupon.metadata?.snoozer_seasonal_promotion_id !== seasonalPromotionId
      || coupon.metadata?.snoozer_original_price_pence !== String(originalAmount)
      || coupon.metadata?.snoozer_discount_pence !== String(discountAmount)
      || coupon.metadata?.snoozer_purpose !== "one_time_seasonal_cosmetic") {
      throw new Error("The seasonal Stripe Coupon no longer matches the approved offer.");
    }
  }

  const metadata = {
    snoozer_achievement_shop_purchase: attempt.id,
    snoozer_achievement_shop_owner: ownerId,
    snoozer_achievement_shop_slug: slug,
    ...(seasonalPromotionId ? { snoozer_seasonal_promotion_id: seasonalPromotionId } : {}),
    snoozer_digital_content_consent: "accepted",
    snoozer_digital_content_consent_version: "2026-12-01",
    snoozer_digital_content_consent_at: new Date().toISOString(),
  };
  let session: Stripe.Checkout.Session;
  if (attempt.sessionId) {
    session = await stripe.checkout.sessions.retrieve(attempt.sessionId);
  } else {
    const returnTo = new URL("/studio/shop", siteUrl());
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      client_reference_id: ownerId,
      ...(email ? { customer_email: email } : {}),
      customer_creation: "always",
      line_items: [{ price: attempt.priceId, quantity: 1 }],
    ...(couponId ? { discounts: [{ coupon: couponId }] } : {}),
      billing_address_collection: "required",
      ...(attempt.automaticTaxEnabled ? { automatic_tax: { enabled: true } } : {}),
      success_url: new URL("?purchase=processing", returnTo).href,
      cancel_url: new URL("?purchase=cancelled", returnTo).href,
      expires_at: attempt.expires,
      metadata,
      payment_intent_data: { metadata },
    }, { idempotencyKey: "snoozer-achievement-shop-" + attempt.id });
  }

  const checked = z.object({
    id: sessionId,
    livemode: z.literal(true),
    mode: z.literal("payment"),
    client_reference_id: z.literal(ownerId),
    status: z.enum(["open", "complete", "expired"]),
    payment_status: z.enum(["paid", "unpaid", "no_payment_required"]),
    currency: z.literal("gbp"),
    amount_total: z.number().int(),
    amount_subtotal: z.number().int(),
    total_details: z.object({
      amount_discount: z.number().int().nonnegative(),
    }).nullable(),
    url: z.string().nullable(),
    metadata: z.object({
      snoozer_achievement_shop_purchase: z.literal(attempt.id),
      snoozer_achievement_shop_owner: z.literal(ownerId),
      snoozer_achievement_shop_slug: z.literal(slug),
      snoozer_digital_content_consent: z.literal("accepted"),
      snoozer_digital_content_consent_version: z.literal("2026-12-01"),
      snoozer_digital_content_consent_at: z.string().datetime(),
    }),
  }).parse(session);

  if (checked.amount_subtotal !== originalAmount
    || checked.amount_total !== finalAmount
    || (checked.total_details?.amount_discount ?? 0) !== discountAmount
    || (seasonalPromotionId &&
      session.metadata?.snoozer_seasonal_promotion_id !== seasonalPromotionId)
    || (attempt.sessionId && checked.id !== attempt.sessionId)) {
    throw new Error("Stripe Checkout totals or seasonal discount do not match the verified purchase attempt.");
  }
  const bound = seasonalPromotionId && discountAmount > 0
    ? await storageAdmin().rpc("bind_achievement_shop_discount_session", {
        p_owner: ownerId,
        p_attempt: attempt.id,
        p_session: checked.id,
        p_promotion_id: seasonalPromotionId,
        p_original_amount: originalAmount,
        p_discount_amount: discountAmount,
        p_final_amount: finalAmount,
      })
    : await storageAdmin().rpc("bind_achievement_shop_session", {
        p_owner: ownerId,
        p_attempt: attempt.id,
        p_session: checked.id,
      });
  if (bound.error || bound.data !== true) {
    throw new Error("Cosmetic Checkout session could not be safely bound.");
  }
  if (checked.status !== "open" || !checked.url) {
    throw new Error("Cosmetic Checkout is not open.");
  }
  return verifiedLiveStripeUrl(checked.url, "checkout.stripe.com");
}

export async function completeAchievementShopPurchase(
  stripe: Stripe,
  rawSessionId: string,
  rawEventId: string,
) {
  const id = sessionId.parse(rawSessionId);
  const eventId = z.string().regex(/^evt_[A-Za-z0-9]{1,128}$/).parse(rawEventId);
  const session = await stripe.checkout.sessions.retrieve(id);
  const metadata = z.object({
    snoozer_achievement_shop_purchase: z.uuid(),
    snoozer_achievement_shop_owner: z.uuid(),
    snoozer_achievement_shop_slug: slugSchema,
    snoozer_digital_content_consent: z.literal("accepted"),
    snoozer_digital_content_consent_version: z.literal("2026-12-01"),
    snoozer_digital_content_consent_at: z.string().datetime(),
  }).safeParse(session.metadata);
  if (!metadata.success) throw new Error("Cosmetic Checkout metadata is missing.");

  const { snoozer_achievement_shop_purchase: attempt, snoozer_achievement_shop_owner: owner,
    snoozer_achievement_shop_slug: slug } = metadata.data;
  const paymentIntent = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!paymentIntent) throw new Error("Cosmetic PaymentIntent is missing.");

  const [pi, lineItems] = await Promise.all([
    stripe.paymentIntents.retrieve(paymentIntent),
    stripe.checkout.sessions.listLineItems(id, { limit: 2 }),
  ]);
  if (!session.livemode || session.id !== id || session.mode !== "payment"
    || session.status !== "complete" || session.payment_status !== "paid"
    || session.client_reference_id !== owner || session.currency !== "gbp"
    || !session.amount_total || !pi.livemode || pi.status !== "succeeded"
    || pi.currency !== "gbp" || pi.amount !== session.amount_total
    || pi.metadata.snoozer_achievement_shop_purchase !== attempt
    || pi.metadata.snoozer_achievement_shop_owner !== owner
    || pi.metadata.snoozer_achievement_shop_slug !== slug
    || pi.metadata.snoozer_digital_content_consent !== "accepted"
    || pi.metadata.snoozer_digital_content_consent_version !== metadata.data.snoozer_digital_content_consent_version
    || pi.metadata.snoozer_digital_content_consent_at !== metadata.data.snoozer_digital_content_consent_at
    || lineItems.data.length !== 1 || lineItems.has_more
    || lineItems.data[0].quantity !== 1
    || lineItems.data[0].amount_total !== session.amount_total
    || lineItems.data[0].currency !== "gbp") {
    throw new Error("Cosmetic purchase payment proof is incomplete.");
  }

  const linePrice = typeof lineItems.data[0].price === "string"
    ? lineItems.data[0].price : lineItems.data[0].price?.id;
  if (!linePrice) throw new Error("Cosmetic Stripe Price identity is missing.");
  const attemptData = await storageAdmin().rpc("get_achievement_shop_checkout_attempt", {
    p_owner: owner,
    p_attempt: attempt,
  });
  const attemptRecord = z.object({
    id: z.uuid(),
    slug: slugSchema,
    priceId,
    productId,
    amount: z.number().int().min(50).max(1_000_000),
    originalAmount: z.number().int().min(50).max(1_000_000),
    discountAmount: z.number().int().nonnegative(),
    seasonalPromotionId: z.string().uuid().nullable(),
    sessionId: sessionId.nullable(),
    couponId: z.string().nullable(),
    currency: z.literal("gbp"),
    taxBehavior: z.enum(["inclusive", "exclusive"]),
    status: z.enum(["pending", "active", "refunded", "disputed", "fraud", "reinstated"]),
  }).safeParse(attemptData.data);
  if (attemptData.error || !attemptRecord.success
    || attemptRecord.data.id !== attempt
    || attemptRecord.data.sessionId !== id
    || attemptRecord.data.slug !== slug
    || attemptRecord.data.priceId !== linePrice
    || attemptRecord.data.amount !== session.amount_total
    || attemptRecord.data.originalAmount !== lineItems.data[0].amount_subtotal
    || attemptRecord.data.discountAmount !== attemptRecord.data.originalAmount - attemptRecord.data.amount
    || (session.total_details?.amount_discount ?? 0) !== attemptRecord.data.discountAmount
    || (attemptRecord.data.discountAmount === 0 &&
      (attemptRecord.data.seasonalPromotionId !== null || attemptRecord.data.couponId !== null))
    || (attemptRecord.data.discountAmount > 0 &&
      (!attemptRecord.data.seasonalPromotionId || !attemptRecord.data.couponId
        || session.metadata?.snoozer_seasonal_promotion_id !== attemptRecord.data.seasonalPromotionId
        || pi.metadata.snoozer_seasonal_promotion_id !== attemptRecord.data.seasonalPromotionId))) {
    throw new Error("The recorded cosmetic Checkout attempt does not match the Stripe payment.");
  }
  if (attemptRecord.data.discountAmount > 0) {
    const coupon = await stripe.coupons.retrieve(attemptRecord.data.couponId!);
    if (!coupon.livemode || coupon.duration !== "once"
      || coupon.currency !== "gbp" || coupon.amount_off !== attemptRecord.data.discountAmount
      || !coupon.applies_to?.products?.includes(attemptRecord.data.productId)
      || coupon.metadata?.snoozer_seasonal_promotion_id !== attemptRecord.data.seasonalPromotionId
      || coupon.metadata?.snoozer_original_price_pence !== String(attemptRecord.data.originalAmount)
      || coupon.metadata?.snoozer_discount_pence !== String(attemptRecord.data.discountAmount)
      || coupon.metadata?.snoozer_purpose !== "one_time_seasonal_cosmetic") {
      throw new Error("The Stripe Coupon does not match the recorded seasonal cosmetic payment.");
    }
  }
  if (session.customer_details?.address?.country !== "GB") {
    const refund = await stripe.refunds.create({
      payment_intent: paymentIntent,
      metadata: {
        snoozer_achievement_shop_country_restriction: "non_gb",
        snoozer_achievement_shop_purchase: attempt,
      },
    }, { idempotencyKey: "snoozer-achievement-shop-non-gb-" + attempt });
    if (refund.status !== "succeeded") {
      throw new Error("Non-UK cosmetic purchase refund has not completed; webhook must retry.");
    }
    const held = await storageAdmin().rpc("hold_achievement_shop_payment", {
      p_event: eventId,
      p_payment_intent: paymentIntent,
      p_reason: "refund",
      p_attempt: attempt,
      p_owner: owner,
    });
    if (held.error || held.data !== true) {
      throw new Error("Non-UK payment was refunded but its cosmetic fulfilment hold could not be recorded.");
    }
    return true;
  }

  // A refund/dispute/fraud event may be delivered before checkout.session.completed.
  // The signed PaymentIntent metadata already bound that risk event to this attempt.
  // Acknowledge completion without restoring an award or retrying the Stripe event.
  if (["refunded", "disputed", "fraud"].includes(attemptRecord.data.status)) return true;

  await verifyShopPrice(stripe, {
    priceId: attemptRecord.data.priceId,
    productId: attemptRecord.data.productId,
    slug: attemptRecord.data.slug,
    amount: attemptRecord.data.amount,
    currency: attemptRecord.data.currency,
    taxBehavior: attemptRecord.data.taxBehavior,
  }, false);

  if (!session.metadata?.snoozer_digital_content_confirmation_sent_at) {
    const recipient = z.email().max(254).safeParse(session.customer_details?.email);
    if (!recipient.success) throw new Error("A purchase-confirmation email address is missing.");
    const itemName = slug.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
    const acceptedAt = metadata.data.snoozer_digital_content_consent_at;
    const amount = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" })
      .format(session.amount_total / 100);
    const emailBody = [
      "Thank you for your Snoozer cosmetic purchase.",
      "",
      "Item: " + itemName,
      "Amount paid: " + amount,
      "Payment reference: " + session.id,
      "",
      "Digital delivery consent recorded:",
      "You expressly requested immediate digital delivery and acknowledged that you lose your 14-day right to cancel once supply begins.",
      "Consent accepted at: " + acceptedAt,
      "Consent terms version: " + metadata.data.snoozer_digital_content_consent_version,
      "",
      "The cosmetic is permanent and bound to the Snoozer account used for this order. It cannot be transferred, resold or redeemed for cash.",
      "Terms and Conditions: " + new URL("/terms", siteUrl()).href,
      "For purchase support, visit https://snoozer.uk/help/contact and open a private support ticket.",
    ].join("\n");
    const sent = await sendOwnerMail(recipient.data, "Snoozer cosmetic purchase confirmation", emailBody);
    if (!sent) throw new Error("The mandatory digital-content purchase confirmation email was not accepted by the mail provider.");
    const marked = await stripe.checkout.sessions.update(id, {
      metadata: { snoozer_digital_content_confirmation_sent_at: new Date().toISOString() },
    });
    if (!marked.livemode || marked.id !== id
      || !marked.metadata?.snoozer_digital_content_confirmation_sent_at) {
      throw new Error("Purchase confirmation was sent but its delivery marker could not be recorded.");
    }
  }

  const result = await storageAdmin().rpc("complete_achievement_shop_purchase", {
    p_owner: owner,
    p_attempt: attempt,
    p_session: id,
    p_payment_intent: paymentIntentId.parse(paymentIntent),
    p_slug: slug,
    p_price: linePrice,
    p_currency: "gbp",
    p_amount: session.amount_total,
    p_paid: true,
  });
  if (result.error || result.data !== true) {
    throw new Error("Verified cosmetic purchase could not be recorded.");
  }
  return true;
}

export async function expireAchievementShopCheckout(stripe: Stripe, rawSessionId: string) {
  const id = sessionId.parse(rawSessionId);
  const session = await stripe.checkout.sessions.retrieve(id);
  const metadata = z.object({
    snoozer_achievement_shop_purchase: z.uuid(),
    snoozer_achievement_shop_owner: z.uuid(),
  }).safeParse(session.metadata);
  if (!metadata.success || !session.livemode || session.id !== id
    || session.mode !== "payment" || session.status !== "expired") {
    throw new Error("Cosmetic Checkout expiry could not be verified.");
  }
  const result = await storageAdmin().rpc("expire_achievement_shop_checkout", {
    p_owner: metadata.data.snoozer_achievement_shop_owner,
    p_attempt: metadata.data.snoozer_achievement_shop_purchase,
    p_session: id,
  });
  if (result.error) throw new Error("Cosmetic Checkout expiry could not be recorded.");
}

async function restoreWonCosmeticDispute(
  stripe: Stripe,
  event: Stripe.Event,
  disputeId: string,
  paymentIntent: string,
  owner: string,
  attempt: string,
): Promise<boolean> {
  // Re-read Stripe immediately before restoring. Webhook delivery order is not
  // guaranteed, so the event's original snapshot is never treated as final.
  const dispute = await stripe.disputes.retrieve(disputeId);
  if (!dispute.livemode || dispute.id !== disputeId || dispute.status !== "won") return false;

  const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
  if (!chargeId) return false;
  const charge = await stripe.charges.retrieve(chargeId);
  if (!charge.livemode || charge.id !== chargeId || charge.amount_refunded > 0) return false;

  const chargePaymentIntent = typeof charge.payment_intent === "string"
    ? charge.payment_intent : charge.payment_intent?.id ?? null;
  if (chargePaymentIntent !== paymentIntent) return false;

  const restored = await storageAdmin().rpc("restore_achievement_shop_payment", {
    p_event: event.id,
    p_payment_intent: paymentIntent,
    p_attempt: attempt,
    p_owner: owner,
  });
  if (restored.error) throw new Error("Won cosmetic dispute could not be reconciled.");
  return restored.data === true;
}

export async function holdAchievementShopLifetimePayment(stripe: Stripe, event: Stripe.Event) {
  let paymentIntent: string | null = null;
  let reason: "refund" | "dispute" | "fraud";
  let disputeId: string | null = null;
  let restoreWonDispute = false;

  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    if (!charge.livemode || charge.amount_refunded <= 0) return false;
    paymentIntent = typeof charge.payment_intent === "string"
      ? charge.payment_intent : charge.payment_intent?.id ?? null;
    reason = "refund";
  } else if (event.type.startsWith("charge.dispute.")) {
    const currentDisputeId = (event.data.object as Stripe.Dispute).id;
    disputeId = currentDisputeId;
    const dispute = await stripe.disputes.retrieve(currentDisputeId);
    if (!dispute.livemode || dispute.id !== currentDisputeId) return false;
    const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
    if (!chargeId) return false;
    const charge = await stripe.charges.retrieve(chargeId);
    if (!charge.livemode) return false;
    // Stripe's current dispute state is authoritative. This also handles an
    // older created/updated event arriving after the final won event.
    restoreWonDispute = dispute.status === "won";
    if (restoreWonDispute && charge.amount_refunded > 0) return false;
    paymentIntent = typeof charge.payment_intent === "string"
      ? charge.payment_intent : charge.payment_intent?.id ?? null;
    reason = "dispute";
  } else if (event.type === "radar.early_fraud_warning.created") {
    const warningId = (event.data.object as Stripe.Radar.EarlyFraudWarning).id;
    const warning = await stripe.radar.earlyFraudWarnings.retrieve(warningId);
    if (!warning.livemode || warning.id !== warningId) return false;
    const chargeId = typeof warning.charge === "string" ? warning.charge : warning.charge?.id;
    if (!chargeId) return false;
    const charge = await stripe.charges.retrieve(chargeId);
    if (!charge.livemode) return false;
    paymentIntent = typeof charge.payment_intent === "string"
      ? charge.payment_intent : charge.payment_intent?.id ?? null;
    reason = "fraud";
  } else {
    return false;
  }

  if (!paymentIntent) return false;

  const payment = await stripe.paymentIntents.retrieve(paymentIntent);
  const metadata = z.object({
    snoozer_achievement_shop_purchase: z.uuid(),
    snoozer_achievement_shop_owner: z.uuid(),
    snoozer_achievement_shop_slug: slugSchema,
  }).safeParse(payment.metadata);
  if (!payment.livemode || payment.status !== "succeeded" || payment.currency !== "gbp"
    || !metadata.success) return false;

  if (restoreWonDispute && disputeId) {
    return restoreWonCosmeticDispute(
      stripe,event,disputeId,paymentIntent,
      metadata.data.snoozer_achievement_shop_owner,
      metadata.data.snoozer_achievement_shop_purchase,
    );
  }

  const result = await storageAdmin().rpc("hold_achievement_shop_payment", {
    p_event: event.id,
    p_payment_intent: paymentIntent,
    p_reason: reason,
    p_attempt: metadata.data.snoozer_achievement_shop_purchase,
    p_owner: metadata.data.snoozer_achievement_shop_owner,
  });
  if (result.error) throw new Error("Cosmetic purchase payment hold could not be recorded.");

  // Close the race where a created/updated event read the old dispute state,
  // then committed its hold after the closed/won event was already processed.
  // Re-read after the hold write so the later Stripe state wins over delivery order.
  if (reason === "dispute" && disputeId && result.data === true) {
    const restored = await restoreWonCosmeticDispute(
      stripe,event,disputeId,paymentIntent,
      metadata.data.snoozer_achievement_shop_owner,
      metadata.data.snoozer_achievement_shop_purchase,
    );
    if (restored) return true;
  }

  return result.data === true;
}


/**
 * Creates the one-time GBP Coupon for a reviewed seasonal cosmetic offer.
 * This is called only from the AAL2 Owner activation action after the
 * server has re-read the approved Price mapping. It never creates a Price,
 * subscription discount, Checkout Session or customer entitlement.
 */
export async function createSeasonalCosmeticCoupon(input: {
  promotionId: string;
  name: string;
  productId: string;
  originalPricePence: number;
  discountPence: number;
  startsAt: string;
  endsAt: string;
  maxRedemptions: number | null;
}) {
  if (!/^prod_[A-Za-z0-9]{1,128}$/.test(input.productId)
    || !Number.isInteger(input.originalPricePence)
    || !Number.isInteger(input.discountPence)
    || input.originalPricePence < 50
    || input.discountPence < 1
    || input.discountPence > input.originalPricePence - 50) {
    throw new Error("Invalid seasonal cosmetic promotion price.");
  }

  const { stripe } = await stripeForShop();
  const redeemBy = Math.floor(Date.parse(input.endsAt) / 1000);
  if (!Number.isFinite(redeemBy) || redeemBy <= Math.floor(Date.now() / 1000)) {
    throw new Error("Seasonal promotion has already expired.");
  }

  const coupon = await stripe.coupons.create({
    name: input.name.slice(0, 40),
    duration: "once",
    amount_off: input.discountPence,
    currency: "gbp",
    redeem_by: redeemBy,
    ...(input.maxRedemptions ? { max_redemptions: input.maxRedemptions } : {}),
    applies_to: { products: [input.productId] },
    metadata: {
      snoozer_seasonal_promotion_id: input.promotionId,
      snoozer_original_price_pence: String(input.originalPricePence),
      snoozer_discount_pence: String(input.discountPence),
      snoozer_purpose: "one_time_seasonal_cosmetic",
    },
  }, {
    idempotencyKey: "snoozer-seasonal-promo-" + input.promotionId,
  });

  if (!coupon.livemode || !coupon.valid || coupon.currency !== "gbp"
    || coupon.amount_off !== input.discountPence
    || !coupon.applies_to?.products?.includes(input.productId)
    || coupon.metadata?.snoozer_seasonal_promotion_id !== input.promotionId) {
    throw new Error("Stripe returned a Coupon that does not match the approved seasonal offer.");
  }

  return {
    couponId: coupon.id,
    livemode: coupon.livemode,
    discountPence: coupon.amount_off,
    productId: input.productId,
    redeemBy: coupon.redeem_by,
  };
}
