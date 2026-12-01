import "./homepage-immersive.css";
import "./homepage-v2.css";
import Link from "next/link";
import { ClaimForm } from "@/components/claim-form";
import { DiscoveryProfileCard } from "@/components/discovery-profile-card";
import { HomeFaq } from "@/components/home-faq";
import { HomeScrollMotion } from "@/components/home-scroll-motion";
import { HomepageFeatureExplorer } from "@/components/homepage/homepage-feature-explorer";
import { HomepageShowcase } from "@/components/homepage/homepage-showcase";
import { readPublicAchievements, readPublished } from "@/lib/profiles-server";
import { PricingPlans } from "@/components/pricing-plans";
import { LaunchOfferBanner } from "@/components/launch-offer-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { discoveryCategories, discoveryCollections } from "@/lib/discovery";
import { discoveryRequestFingerprint, discoveryServerClient } from "@/lib/discovery-server";
import { getCurrentAccountLocale } from "@/lib/locale-server";
import { getHomepageStats } from "@/lib/homepage-stats";
import { homeContent } from "@/lib/home-translations";
import { homepageRedesignCopy } from "@/lib/homepage-redesign-copy";
import { premiumLiveOffers } from "@/lib/premium-live-service";
import { sessionClient } from "@/lib/supabase";

export const metadata = {
  title: "Snoozer — Your whole world. One link.",
  description: "Bring your socials, projects, media and personality together on one custom Snoozer profile. Create your page for free.",
};

async function getFeaturedCreatorProfiles() {
  try {
    const fingerprint = await discoveryRequestFingerprint();
    const client = await discoveryServerClient();
    const response = await client.rpc("get_public_discovery_collections", {
      p_limit: 6,
      p_request_fingerprint: fingerprint,
    });
    if (response.error) return [];
    const parsed = discoveryCollections.safeParse(response.data);
    if (!parsed.success) return [];

    const profiles = parsed.data
      .filter((collection) => collection.collection_type === "featured" || collection.collection_type === "spotlight")
      .flatMap((collection) => collection.profiles);
    const unique = new Map(profiles.map((profile) => [profile.username, profile]));
    return Array.from(unique.values()).slice(0, 3);
  } catch {
    // The homepage remains available if the optional public Discover feed is unavailable.
    return [];
  }
}

async function getCheckoutAvailability() {
  try {
    return (await premiumLiveOffers()).length === 6;
  } catch {
    return false;
  }
}

async function getHomepageShowcaseProfile() {
  try {
    const [profile, achievements] = await Promise.all([
      readPublished("TruSnooze"),
      readPublicAchievements("TruSnooze"),
    ]);
    return profile ? { profile, achievements } : null;
  } catch {
    // Keep the homepage available if the example profile cannot be loaded.
    return null;
  }
}

async function getSignedInState() {
  try {
    const client = await sessionClient();
    const { data, error } = await client.auth.getUser();
    return !error && Boolean(data.user?.email_confirmed_at);
  } catch {
    return false;
  }
}

export default async function Home() {
  const [locale, stats, creatorProfiles, checkoutAvailable, signedIn, exampleProfile] = await Promise.all([
    getCurrentAccountLocale(),
    getHomepageStats(),
    getFeaturedCreatorProfiles(),
    getCheckoutAvailability(),
    getSignedInState(),
    getHomepageShowcaseProfile(),
  ]);
  const content = homeContent(locale);
  const copy = homepageRedesignCopy(locale);
  const statValues = stats
    ? [stats.members, stats.profiles, stats.views, stats.uploads]
    : [];

  return (
    <main className="shell home home-immersive snoozer-home-v2">
      <SiteHeader locale={locale} showFeatures />
      <HomeScrollMotion />

      <div className="homepage-v2-announcement">
        <LaunchOfferBanner />
      </div>

      <section className="homepage-v2-hero" aria-labelledby="homepage-v2-title">
        <div className="homepage-v2-hero-orbit homepage-v2-hero-orbit-one" aria-hidden="true" />
        <div className="homepage-v2-hero-orbit homepage-v2-hero-orbit-two" aria-hidden="true" />
        <div className="homepage-v2-hero-copy" data-reveal="up">
          <p className="homepage-v2-kicker"><span aria-hidden="true">✦</span>{copy.heroEyebrow}</p>
          <h1 id="homepage-v2-title">
            <span>{copy.heroFirstLine}</span>
            <em>{copy.heroSecondLine}</em>
          </h1>
          <p className="homepage-v2-hero-lead">{content.hero.lead}</p>

          {signedIn ? (
            <div className="homepage-v2-hero-actions">
              <Link className="button primary" href="/studio">{copy.openStudioButton} <span aria-hidden="true">↗</span></Link>
              <Link className="button homepage-v2-secondary-button" href="/pricing">{copy.pricingButton}</Link>
            </div>
          ) : (
            <div className="homepage-v2-claim-panel">
              <p>{copy.heroNote}</p>
              <ClaimForm hero locale={locale} />
            </div>
          )}
          <p className="homepage-v2-hero-footnote"><span aria-hidden="true">✓</span>{content.hero.note}</p>
        </div>
        <div className="homepage-v2-hero-side" aria-hidden="true">
          <span className="homepage-v2-orbit-word homepage-v2-orbit-word-one">CREATE</span>
          <span className="homepage-v2-orbit-word homepage-v2-orbit-word-two">SHARE</span>
          <span className="homepage-v2-orbit-mark">☾</span>
        </div>
      </section>

      <section className="homepage-v2-showcase-section" aria-labelledby="homepage-showcase-title" data-reveal="up">
        <header className="homepage-v2-section-heading">
          <p className="home-eyebrow">{copy.showcaseEyebrow}</p>
          <h2 id="homepage-showcase-title">{copy.showcaseTitle}</h2>
          <p>{copy.showcaseDescription}</p>
        </header>
        <HomepageShowcase copy={copy} profileData={exampleProfile} />
      </section>

      {stats && (
        <section className="homepage-v2-stats" aria-label={content.proof.title} data-reveal="up">
          <div className="homepage-v2-stats-heading">
            <p className="home-eyebrow">{content.proof.eyebrow}</p>
            <h2>{content.proof.title}</h2>
            <p>{content.proof.description}</p>
          </div>
          <div className="homepage-v2-stat-grid">
            {content.features.map((feature, index) => (
              <article className="homepage-v2-stat-card" key={feature.title}>
                <strong>{new Intl.NumberFormat(locale).format(statValues[index])}</strong>
                <div><h3>{feature.title}</h3><p>{feature.description}</p></div>
              </article>
            ))}
          </div>
        </section>
      )}

      <HomepageFeatureExplorer copy={copy} />

      <section className="homepage-v2-community" aria-labelledby="homepage-community-title" data-reveal="up">
        <header className="homepage-v2-community-heading">
          <div>
            <p className="home-eyebrow">{copy.communityEyebrow}</p>
            <h2 id="homepage-community-title">{copy.communityTitle}</h2>
            <p>{copy.communityDescription}</p>
          </div>
          <Link className="homepage-v2-text-link" href="/discover">{copy.communityButton} <span aria-hidden="true">↗</span></Link>
        </header>

        {creatorProfiles.length > 0 ? (
          <div className="homepage-v2-creator-grid">
            {creatorProfiles.map((profile) => <DiscoveryProfileCard key={profile.username} profile={profile} />)}
          </div>
        ) : (
          <div className="homepage-v2-community-empty">
            <span aria-hidden="true">✦</span>
            <p>{copy.communityEmpty}</p>
            <div className="homepage-v2-category-list">
              {discoveryCategories.slice(0, 6).map((category) => (
                <Link key={category.value} href={"/discover/category/" + category.value}>{category.label}</Link>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="homepage-v2-pricing" id="pricing" aria-labelledby="homepage-pricing-title">
        <header className="homepage-v2-section-heading">
          <p className="home-eyebrow">{content.plans.eyebrow}</p>
          <h2 id="homepage-pricing-title">{content.plans.title} <em>{content.plans.emphasis}</em></h2>
          <p>{content.plans.description}</p>
        </header>
        <div className="homepage-v2-pricing-content">
          <div className="homepage-v2-pricing-plans">
            <PricingPlans
              checkoutAvailable={checkoutAvailable}
              freePlan={{
                kicker: content.plans.freeKicker,
                description: content.plans.freeDescription,
                features: content.plans.freeFeatures,
                button: content.plans.freeButton,
              }}
            />
          </div>
          <p className="homepage-v2-pricing-note">{content.plans.pricesNote} <Link href="/pricing">{content.plans.compareLink}</Link></p>
        </div>
      </section>

      <section className="homepage-v2-faq" aria-labelledby="homepage-faq-title">
        <header className="homepage-v2-section-heading">
          <p className="home-eyebrow">{content.faq.eyebrow}</p>
          <h2 id="homepage-faq-title">{content.faq.title}</h2>
        </header>
        <HomeFaq locale={locale} />
      </section>

      <section className="homepage-v2-final-cta" data-reveal="up" aria-labelledby="homepage-final-title">
        <div className="homepage-v2-final-decoration" aria-hidden="true"><span>☾</span><i>✳</i><i>✦</i></div>
        <div>
          <p className="home-eyebrow">{content.finalCta.eyebrow}</p>
          <h2 id="homepage-final-title">{copy.finalTitle}</h2>
          <p>{copy.finalDescription}</p>
        </div>
        <div className="homepage-v2-final-actions">
          <Link className="button primary" href={signedIn ? "/studio" : "/sign-up"}>
            {signedIn ? copy.openStudioButton : copy.createPageButton} <span aria-hidden="true">↗</span>
          </Link>
          <Link className="button homepage-v2-secondary-button" href="/pricing">{copy.pricingButton}</Link>
        </div>
      </section>

      <SiteFooter locale={locale} />
    </main>
  );
}
