import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";
import { getStripeFinancialReport } from "@/lib/owner/stripe-financial-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"','""') + '"' : text;
}

const cosmeticSalesSchema = z.array(z.object({
  slug: z.string(),
  name: z.string(),
  currency: z.string(),
  verified_purchases: z.number().int().nonnegative(),
  active_purchases: z.number().int().nonnegative(),
  active_gross_amount: z.number().int().nonnegative(),
  refunded_purchases: z.number().int().nonnegative(),
  disputed_purchases: z.number().int().nonnegative(),
  fraud_holds: z.number().int().nonnegative(),
  reinstated_purchases: z.number().int().nonnegative(),
}));

export async function GET() {
  const { client } = await requireOwner();
  const [report, snapshot] = await Promise.all([
    getStripeFinancialReport(),
    client.rpc("owner_revenue_snapshot"),
  ]);
  if (report.state !== "available") {
    return new Response("Stripe financial reporting is not available.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const cosmeticSales = cosmeticSalesSchema.safeParse(snapshot.data?.cosmetic_sales_by_item);
  if (snapshot.error || !cosmeticSales.success) {
    return new Response("Cosmetic sales reporting is not available.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const rows: Array<Array<string | number>> = [
    ["report_type","period_start","period_end","currency","metric","value_minor_units","completeness"],
    ["metadata",report.periodStart,report.periodEnd,"","active_subscriptions",report.activeSubscriptions,report.subscriptionsComplete?"complete":"partial"],
    ...report.mrrByCurrency.map(item=>[
      "mrr",report.periodStart,report.periodEnd,item.currency,"normalised_monthly_recurring_revenue_minor_units",
      item.amount,report.subscriptionsComplete&&report.unsupportedRecurringItems===0?"complete":"partial",
    ]),
    ...report.paidInvoicesByMonth.map(item=>[
      "paid_invoice",report.periodStart,report.periodEnd,item.currency,item.month+"_gross_paid_invoice_amount_minor_units",
      item.amount,report.invoicesComplete?"complete":"partial",
    ]),
    ...cosmeticSales.data.flatMap(item=>[
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_active_gross_amount_minor_units",item.active_gross_amount,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_verified_purchases",item.verified_purchases,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_active_purchases",item.active_purchases,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_refunded_purchases",item.refunded_purchases,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_disputed_purchases",item.disputed_purchases,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_fraud_holds",item.fraud_holds,"database-verified"],
      ["cosmetic_sale",report.periodStart,report.periodEnd,item.currency,item.slug+"_reinstated_purchases",item.reinstated_purchases,"database-verified"],
    ]),
  ];
  const body=rows.map(row=>row.map(csvCell).join(",")).join("\r\n");
  return new Response("\uFEFF"+body+"\r\n",{
    status:200,
    headers:{
      "Content-Type":"text/csv; charset=utf-8",
      "Content-Disposition":'attachment; filename="snoozer-financial-summary.csv"',
      "Cache-Control":"private, no-store, max-age=0",
      "X-Content-Type-Options":"nosniff",
    },
  });
}
