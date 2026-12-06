import { z } from "zod";
import { NewsletterConfirm } from "@/components/newsletter-confirm";
import "../newsletter.css";

export const metadata = {
  title: "Confirm newsletter subscription · Snoozer",
  robots: { index: false, follow: false },
};

export default async function NewsletterConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token ?? "";
  const token = z.string().regex(/^[0-9a-f]{64}$/).catch("").parse(rawToken);
  return <NewsletterConfirm token={token} />;
}
