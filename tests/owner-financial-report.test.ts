import { describe, expect, it } from "vitest";
import { aggregatePaidInvoiceTotals, calculateMonthlyRecurringTotals } from "../src/lib/owner/financial-report-math";

describe("Owner Stripe financial reporting calculations", () => {
  it("normalises monthly and annual subscriptions without combining currencies", () => {
    const result = calculateMonthlyRecurringTotals([
      {items:{data:[{quantity:2,price:{currency:"gbp",unit_amount:1200,recurring:{interval:"month",interval_count:1}}}]}},
      {items:{data:[{quantity:1,price:{currency:"gbp",unit_amount:12000,recurring:{interval:"year",interval_count:1}}}]}},
      {items:{data:[{quantity:1,price:{currency:"usd",unit_amount:500,recurring:{interval:"month",interval_count:1}}}]}},
    ]);
    expect(result.totals).toEqual([
      {currency:"gbp",amount:3000},
      {currency:"usd",amount:500},
    ]);
    expect(result.unsupportedItems).toBe(0);
  });

  it("marks unsupported recurring price intervals instead of inventing a monthly value", () => {
    const result = calculateMonthlyRecurringTotals([
      {items:{data:[{quantity:1,price:{currency:"gbp",unit_amount:100,recurring:{interval:"week",interval_count:1}}}]}},
      {items:{data:[{quantity:1,price:{currency:"gbp",unit_amount:null,recurring:{interval:"month",interval_count:1}}}]}},
    ]);
    expect(result.totals).toEqual([]);
    expect(result.unsupportedItems).toBe(2);
  });

  it("aggregates paid invoices by paid month and currency", () => {
    const result = aggregatePaidInvoiceTotals([
      {amount_paid:1200,currency:"gbp",status_transitions:{paid_at:Date.UTC(2026,0,15)/1000}},
      {amount_paid:800,currency:"gbp",status_transitions:{paid_at:Date.UTC(2026,0,22)/1000}},
      {amount_paid:500,currency:"usd",created:Date.UTC(2026,1,3)/1000},
    ]);
    expect(result).toEqual([
      {month:"2026-01",currency:"gbp",amount:2000},
      {month:"2026-02",currency:"usd",amount:500},
    ]);
  });
});
