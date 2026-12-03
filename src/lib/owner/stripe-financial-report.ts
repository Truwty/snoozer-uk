import "server-only";

import Stripe from "stripe";
import { premiumLiveReadConfig } from "@/lib/premium-live-config";
import { aggregatePaidInvoiceTotals, calculateMonthlyRecurringTotals } from "./financial-report-math";
export { aggregatePaidInvoiceTotals, calculateMonthlyRecurringTotals } from "./financial-report-math";

export type StripeFinancialReport =
  | { state: "not_configured"; checkedAt: string }
  | { state: "unavailable"; checkedAt: string; reason: string }
  | {
      state: "available";
      checkedAt: string;
      periodStart: string;
      periodEnd: string;
      activeSubscriptions: number;
      subscriptionsComplete: boolean;
      invoicesRead: number;
      invoicesComplete: boolean;
      mrrByCurrency: Array<{currency:string;amount:number}>;
      paidInvoicesByMonth: Array<{month:string;currency:string;amount:number}>;
      unsupportedRecurringItems: number;
    };

export async function getStripeFinancialReport(): Promise<StripeFinancialReport> {
  const checkedAt = new Date().toISOString();
  const config = premiumLiveReadConfig();
  if (!config) return { state: "not_configured", checkedAt };

  try {
    const stripe = new Stripe(config.key, { timeout: 8000, maxNetworkRetries: 0 });
    const account = await stripe.accounts.retrieve(config.accountId);
    if (account.id !== config.accountId) {
      return { state: "unavailable", checkedAt, reason: "The configured Stripe account could not be verified." };
    }

    const periodEnd = new Date();
    const periodStart = new Date(periodEnd);
    periodStart.setUTCFullYear(periodStart.getUTCFullYear() - 1);
    const cutoff = Math.floor(periodStart.getTime() / 1000);

    const subscriptions: Stripe.Subscription[] = [];
    let subscriptionCursor: string | undefined;
    let subscriptionsComplete = false;
    for (let page = 0; page < 5; page += 1) {
      const result = await stripe.subscriptions.list({
        status: "active",
        limit: 100,
        ...(subscriptionCursor ? { starting_after: subscriptionCursor } : {}),
      });
      subscriptions.push(...result.data);
      if (!result.has_more || result.data.length === 0) {
        subscriptionsComplete = true;
        break;
      }
      subscriptionCursor = result.data[result.data.length - 1]?.id;
      if (!subscriptionCursor) break;
    }

    const invoices: Stripe.Invoice[] = [];
    let invoiceCursor: string | undefined;
    let invoicesComplete = false;
    for (let page = 0; page < 5; page += 1) {
      const result = await stripe.invoices.list({
        status: "paid",
        created: { gte: cutoff },
        limit: 100,
        ...(invoiceCursor ? { starting_after: invoiceCursor } : {}),
      });
      invoices.push(...result.data);
      if (!result.has_more || result.data.length === 0) {
        invoicesComplete = true;
        break;
      }
      invoiceCursor = result.data[result.data.length - 1]?.id;
      if (!invoiceCursor) break;
    }

    const mrr = calculateMonthlyRecurringTotals(subscriptions);
    return {
      state: "available",
      checkedAt,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      activeSubscriptions: subscriptions.length,
      subscriptionsComplete,
      invoicesRead: invoices.length,
      invoicesComplete,
      mrrByCurrency: mrr.totals,
      paidInvoicesByMonth: aggregatePaidInvoiceTotals(invoices),
      unsupportedRecurringItems: mrr.unsupportedItems,
    };
  } catch {
    return { state: "unavailable", checkedAt, reason: "Stripe reporting could not be retrieved. No financial values have been inferred." };
  }
}
