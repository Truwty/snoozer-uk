import Link from "next/link";
import { Brand } from "@/components/shell";
import { FooterLanguagePicker } from "@/components/footer-language-picker";
import type { AccountLocale } from "@/lib/account-locale";
import { getCurrentAccountLocale } from "@/lib/locale-server";
import { homeContent } from "@/lib/home-translations";

export async function SiteFooter({ locale: suppliedLocale }: { locale?: AccountLocale } = {}) {
  const locale = suppliedLocale ?? await getCurrentAccountLocale();
  const copy = homeContent(locale);

  return (
    <footer className="home-footer home-footer-redesign snoozer-site-footer">
      <div className="home-footer-main">
        <div className="home-footer-brand">
          <Brand />
          <p>{copy.footer.description}</p>
          <a className="home-footer-email" href="mailto:snoozersupport@snoozer.uk">snoozersupport@snoozer.uk</a>
          <FooterLanguagePicker />
        </div>
        <div className="home-footer-column">
          <h2>{copy.footer.general}</h2>
          <nav aria-label="General links">
            <Link href="/sign-in">{copy.footer.login}</Link>
            <Link href="/sign-up">{copy.footer.signup}</Link>
            <Link href="/pricing">{copy.footer.pricing}</Link>
            <Link href="/leaderboard">{copy.footer.leaderboard}</Link>
          </nav>
        </div>
        <div className="home-footer-column">
          <h2>{copy.footer.resources}</h2>
          <nav aria-label="Resource links">
            <Link href="/help">{copy.footer.help}</Link>
            <Link href="/templates">{copy.footer.templates}</Link>
            <Link href="/discover">{copy.footer.discover}</Link>
            <Link href="/events">Seasonal events</Link>
            <a href="https://status.snoozer.uk/" target="_blank" rel="noopener noreferrer">Status</a>
          </nav>
        </div>
        <div className="home-footer-column">
          <h2>{copy.footer.contact}</h2>
          <nav aria-label="Contact links">
            <Link href="/help">{copy.footer.support}</Link>
            <a href="mailto:snoozersupport@snoozer.uk">{copy.footer.supportEmail}</a>
          </nav>
        </div>
        <div className="home-footer-column">
          <h2>{copy.footer.legal}</h2>
          <nav aria-label="Legal links">
            <Link href="/terms">{copy.footer.terms}</Link>
            <Link href="/privacy">{copy.footer.privacy}</Link>
            <Link href="/legal">{copy.footer.legalInfo}</Link>
          </nav>
        </div>
      </div>
      <div className="home-footer-bottom">
        <span>{copy.footer.copyright}</span>
        <span>{copy.footer.tagline}</span>
      </div>
    </footer>
  );
}
