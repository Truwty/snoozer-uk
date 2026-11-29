import Link from "next/link";
import { getLaunchOfferStatus } from "@/lib/launch-offer";

export async function LaunchOfferBanner({ compact = false }: { compact?: boolean }) {
  const offer = await getLaunchOfferStatus();
  if (!offer?.active || offer.remaining < 1) return null;

  return (
    <aside
      className={compact ? "launch-offer-banner launch-offer-banner-compact" : "launch-offer-banner"}
      aria-label="Limited Studio launch offer"
      role="note"
    >
      <span className="launch-offer-banner-icon" aria-hidden="true">✦</span>
      <div className="launch-offer-banner-copy">
        <strong>ONLY {offer.remaining} {offer.remaining === 1 ? "PLACE" : "PLACES"} LEFT</strong>
        <span>Get one month of Snoozer Studio free. No card, checkout or payment details required.</span>
      </div>
      {!compact && (
        <Link className="button primary" href="/sign-up">
          Claim your free month <span aria-hidden="true">↗</span>
        </Link>
      )}
    </aside>
  );
}
