import { requireOwner } from "@/lib/owner/auth";
import { getStripeFinancialReport } from "@/lib/owner/stripe-financial-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"','""') + '"' : text;
}

export async function GET() {
  await requireOwner();
  const report = await getStripeFinancialReport();
  if (report.state !== "available") {
    return new Response("Stripe financial reporting is not available.", {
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
