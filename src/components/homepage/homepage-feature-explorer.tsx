"use client";

import { useState } from "react";
import Link from "next/link";
import { SocialProviderIcon } from "@/components/social-provider-icon";
import type { SocialProviderId } from "@/lib/social-providers";
import type { HomepageFeatureKey, HomepageRedesignCopy } from "@/lib/homepage-redesign-copy";

const socialRows: { id: SocialProviderId; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "discord", label: "Discord" },
  { id: "github", label: "GitHub" },
  { id: "youtube", label: "YouTube" },
];

function FeatureVisual({ active }: { active: HomepageFeatureKey }) {
  if (active === "design") {
    return (
      <div className="homepage-feature-visual homepage-feature-visual-design">
        <div className="homepage-feature-mock-browser"><i /><i /><i /><span>snoozer.uk/yourname</span></div>
        <div className="homepage-feature-design-stage">
          <div className="homepage-feature-design-profile">
            <span className="homepage-feature-design-avatar">N</span>
            <strong>Nova</strong>
            <small>@nova</small>
            <span className="homepage-feature-design-bio">Making things. Sharing ideas.</span>
            <i /><i /><i />
          </div>
          <div className="homepage-feature-design-palette">
            <span style={{ background: "#d8fb86" }} />
            <span style={{ background: "#b5f4dc" }} />
            <span style={{ background: "#b69cff" }} />
            <span style={{ background: "#f0b88f" }} />
          </div>
        </div>
        <span className="homepage-feature-visual-caption">THEME · LAYOUT · DETAIL</span>
      </div>
    );
  }

  if (active === "connections") {
    return (
      <div className="homepage-feature-visual homepage-feature-visual-connections">
        <div className="homepage-feature-connections-heading"><span>YOUR CONNECTIONS</span><strong>Everything, together.</strong></div>
        <div className="homepage-feature-social-list">
          {socialRows.map((item, index) => (
            <div key={item.id}>
              <span className="homepage-feature-social-icon"><SocialProviderIcon providerId={item.id} /></span>
              <strong>{item.label}</strong>
              <span className="homepage-feature-social-value">{["@nova", "Online", "nova-dev", "Nova Studio"][index]}</span>
              <i />
            </div>
          ))}
        </div>
        <div className="homepage-feature-presence"><i /> Example Discord presence <span>PREVIEW</span></div>
      </div>
    );
  }

  if (active === "widgets") {
    return (
      <div className="homepage-feature-visual homepage-feature-visual-widgets">
        <div className="homepage-feature-widget-card">
          <span>GUESTBOOK</span>
          <strong>Leave a little note.</strong>
          <p>“Love the new portfolio. The colours are perfect.”</p>
          <small>— Alex, visitor</small>
        </div>
        <div className="homepage-feature-widget-row">
          <div><span>POLL</span><strong>Next project?</strong><i /><i /></div>
          <div><span>TESTIMONIAL</span><strong>“Brilliant to work with.”</strong><small>— Client feedback</small></div>
        </div>
      </div>
    );
  }

  return (
    <div className="homepage-feature-visual homepage-feature-visual-insights">
      <div className="homepage-feature-insights-top">
        <span>PROFILE ANALYTICS</span>
        <strong>Last 7 days</strong>
      </div>
      <div className="homepage-feature-insight-metrics">
        <div><span>Views</span><strong>1,284</strong></div>
        <div><span>Link clicks</span><strong>326</strong></div>
      </div>
      <svg viewBox="0 0 560 170" role="img" aria-label="Illustrative analytics trend">
        <path className="homepage-feature-insight-grid" d="M0 30H560M0 75H560M0 120H560" />
        <path className="homepage-feature-insight-area" d="M0 127 C45 123 55 105 95 110 S145 136 185 81 S235 91 275 98 S325 55 365 63 S415 92 455 50 S515 66 560 18 L560 170 L0 170Z" />
        <path className="homepage-feature-insight-line" d="M0 127 C45 123 55 105 95 110 S145 136 185 81 S235 91 275 98 S325 55 365 63 S415 92 455 50 S515 66 560 18" />
      </svg>
      <div className="homepage-feature-insight-foot"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
      <span className="homepage-feature-visual-caption">ILLUSTRATIVE DATA</span>
    </div>
  );
}

export function HomepageFeatureExplorer({ copy }: { copy: HomepageRedesignCopy }) {
  const [active, setActive] = useState<HomepageFeatureKey>("design");
  const selected = copy.featureGroups.find((group) => group.key === active) ?? copy.featureGroups[0];

  return (
    <section className="homepage-feature-explorer" id="features" aria-labelledby="homepage-feature-title">
      <header className="homepage-v2-section-heading">
        <p className="home-eyebrow">{copy.featureEyebrow}</p>
        <h2 id="homepage-feature-title">{copy.featureTitle}</h2>
        <p>{copy.featureDescription}</p>
      </header>

      <div className="homepage-feature-layout">
        <div
          className="homepage-feature-selector"
          role="tablist"
          aria-label="Explore Snoozer feature categories"
          aria-orientation="vertical"
          onKeyDown={(event) => {
            const current = copy.featureGroups.findIndex((group) => group.key === active);
            const nextIndex = event.key === "ArrowDown" || event.key === "ArrowRight"
              ? (current + 1) % copy.featureGroups.length
              : event.key === "ArrowUp" || event.key === "ArrowLeft"
                ? (current + copy.featureGroups.length - 1) % copy.featureGroups.length
                : event.key === "Home" ? 0 : event.key === "End" ? copy.featureGroups.length - 1 : -1;
            if (nextIndex < 0) return;
            event.preventDefault();
            const nextGroup = copy.featureGroups[nextIndex];
            setActive(nextGroup.key);
            event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
          }}
        >
          {copy.featureGroups.map((group, index) => (
            <button
              key={group.key}
              type="button"
              role="tab"
              aria-selected={active === group.key}
              aria-controls="homepage-feature-panel"
              id={"homepage-feature-tab-" + group.key}
              tabIndex={active === group.key ? 0 : -1}
              onClick={() => setActive(group.key)}
            >
              <span className="homepage-feature-selector-number">0{index + 1}</span>
              <span className="homepage-feature-selector-copy"><strong>{group.label}</strong><small>{group.title}</small></span>
              <span className="homepage-feature-selector-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>

        <div
          className="homepage-feature-detail"
          id="homepage-feature-panel"
          role="tabpanel"
          aria-labelledby={"homepage-feature-tab-" + active}
          tabIndex={0}
        >
          <div className="homepage-feature-detail-copy">
            <p className="homepage-feature-detail-label">{selected.label}</p>
            <h3>{selected.title}</h3>
            <p>{selected.description}</p>
            <ul>{selected.items.map((item) => <li key={item}><span aria-hidden="true">✓</span>{item}</li>)}</ul>
            <Link href="/help">{copy.featureLink} ↗</Link>
          </div>
          <FeatureVisual active={active} />
        </div>
      </div>
    </section>
  );
}
