export type CurrencyTotal = { currency: string; amount: number };
export type MonthlyInvoiceTotal = { month: string; currency: string; amount: number };

type SubscriptionLike = {
  items?: { data?: Array<{
    quantity?: number | null;
    price?: {
      currency?: string;
      unit_amount?: number | null;
      unit_amount_decimal?: unknown;
      recurring?: { interval?: string; interval_count?: number; usage_type?: string } | null;
    };
  }> };
};

export function calculateMonthlyRecurringTotals(subscriptions: SubscriptionLike[]) {
  const totals = new Map<string, number>();
  let unsupportedItems = 0;
  for (const subscription of subscriptions) {
    for (const item of subscription.items?.data ?? []) {
      const price = item.price;
      const recurring = price?.recurring;
      const currency = price?.currency?.toLowerCase();
      const amount = price?.unit_amount_decimal != null
        ? Number(price.unit_amount_decimal)
        : price?.unit_amount;
      const quantity = item.quantity ?? 1;
      const intervalCount = recurring?.interval_count ?? 1;
      if (!currency || amount == null || !Number.isFinite(Number(amount)) || !recurring || recurring.usage_type === "metered" || quantity < 0
        || !Number.isInteger(intervalCount) || intervalCount < 1
        || !["month", "year"].includes(recurring.interval ?? "")) {
        unsupportedItems += 1;
        continue;
      }
      const monthlyAmount = recurring.interval === "month"
        ? Number(amount) * quantity / intervalCount
        : Number(amount) * quantity / (12 * intervalCount);
      totals.set(currency, (totals.get(currency) ?? 0) + monthlyAmount);
    }
  }
  return {
    totals: [...totals.entries()].map(([currency, amount]) => ({ currency, amount: Math.round(amount) })),
    unsupportedItems,
  };
}

export function aggregatePaidInvoiceTotals(invoices: Array<{
  amount_paid?: number;
  currency?: string;
  status_transitions?: { paid_at?: number | null };
  created?: number;
}>): MonthlyInvoiceTotal[] {
  const monthly = new Map<string, number>();
  for (const invoice of invoices) {
    const currency = invoice.currency?.toLowerCase();
    const timestamp = invoice.status_transitions?.paid_at ?? invoice.created;
    if (!currency || !timestamp || !Number.isFinite(invoice.amount_paid)) continue;
    const date = new Date(timestamp * 1000);
    const month = date.getUTCFullYear() + "-" + String(date.getUTCMonth() + 1).padStart(2, "0");
    const key = month + ":" + currency;
    monthly.set(key, (monthly.get(key) ?? 0) + (invoice.amount_paid ?? 0));
  }

  return [...monthly.entries()]
    .map(([key, amount]) => {
      const [month, currency] = key.split(":");
      return { month, currency, amount };
    })
    .sort((a, b) => a.month.localeCompare(b.month) || a.currency.localeCompare(b.currency));
}
