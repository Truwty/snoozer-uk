"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ProfileCard } from "@/components/profile-card";
import type { PublishedProfile } from "@/lib/profile";
import type { PublicAchievement } from "@/lib/achievement-badges";
import type { HomepageRedesignCopy } from "@/lib/homepage-redesign-copy";

type DemoTheme = "midnight" | "lagoon" | "daybreak";
type DemoTab = "profile" | "studio" | "analytics";

const themes: { id: DemoTheme; label: string; accent: string; background: string }[] = [
  { id: "midnight", label: "Midnight", accent: "#d8fb86", background: "#11151a" },
  { id: "lagoon", label: "Lagoon", accent: "#b5f4dc", background: "#14201f" },
  { id: "daybreak", label: "Daybreak", accent: "#b69cff", background: "#1c1928" },
];

export function HomepageShowcase({ copy, profileData }: { copy: HomepageRedesignCopy; profileData: { profile: PublishedProfile; achievements: PublicAchievement[] } | null }) {
  const [activeTab, setActiveTab] = useState<DemoTab>("profile");
  const profile = profileData?.profile ?? null;
  const displayName = profile?.display_name ?? "TruSnooze";
  const username = profile?.username ?? "trusnooze";
  const avatarSrc = profile?.avatar ? `/media/avatar/${profile.username}/${profile.avatar}` : undefined;
  const [activeTheme, setActiveTheme] = useState<DemoTheme>(profile?.theme ?? "lagoon");
  const id = useId().replace(/:/g, "");

  const tabs: { id: DemoTab; label: string }[] = [
    { id: "profile", label: copy.profileTab },
    { id: "studio", label: copy.studioTab },
    { id: "analytics", label: copy.analyticsTab },
  ];

  return (
    <div className="homepage-showcase">
      <div className="homepage-showcase-toolbar">
        <div className="homepage-showcase-browser" aria-hidden="true">
          <i /><i /><i />
        </div>
        <Link className="homepage-showcase-address" href="/TruSnooze">snoozer.uk/TruSnooze</Link>
        <span className="homepage-showcase-live"><i /> INTERACTIVE PREVIEW</span>
      </div>

      <div
        className="homepage-showcase-tabs"
        role="tablist"
        aria-label="Homepage product demonstration"
        onKeyDown={(event) => {
          const current = tabs.findIndex((tab) => tab.id === activeTab);
          const nextIndex = event.key === "ArrowRight" || event.key === "ArrowDown"
            ? (current + 1) % tabs.length
            : event.key === "ArrowLeft" || event.key === "ArrowUp"
              ? (current + tabs.length - 1) % tabs.length
              : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
          if (nextIndex < 0) return;
          event.preventDefault();
          const nextTab = tabs[nextIndex];
          setActiveTab(nextTab.id);
          document.getElementById(id + "-" + nextTab.id)?.focus();
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={id + "-" + tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={id + "-panel"}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        <span className="homepage-showcase-tab-caption">{activeTab === "profile" ? copy.profilePreviewLabel : activeTab === "studio" ? copy.studioPreviewLabel : copy.analyticsPreviewLabel}</span>
      </div>

      <div
        className="homepage-showcase-panel"
        id={id + "-panel"}
        role="tabpanel"
        aria-labelledby={id + "-" + activeTab}
        tabIndex={0}
      >
        {activeTab === "profile" && (
          <div className="homepage-showcase-profile" role="group" aria-label={copy.profilePreviewLabel} data-example-username="trusnooze">
            <div className="homepage-showcase-profile-backdrop" aria-hidden="true" />
            {profile ? (
              <div className="homepage-showcase-profile-viewport" inert>
                <ProfileCard
                  profile={profile}
                  avatarSrc={avatarSrc}
                  galleryBase={"/media/gallery/" + profile.username}
                  preview
                  previewLabel={copy.profilePreviewLabel}
                  achievements={profileData?.achievements ?? []}
                />
              </div>
            ) : (
              <div className="homepage-showcase-profile-fallback">
                <p>Your published profile will appear here.</p>
                <Link href="/TruSnooze">Open @TruSnooze ↗</Link>
              </div>
            )}
          </div>
        )}

        {activeTab === "studio" && (
          <div className="homepage-showcase-studio">
            <aside className="homepage-showcase-studio-sidebar">
              <div className="homepage-showcase-studio-brand"><span>☾</span> snoozer<span>.</span></div>
              <p>YOUR SPACE</p>
              <span className="is-active">◉ &nbsp; Overview</span>
              <span>✎ &nbsp; Appearance</span>
              <span>↗ &nbsp; Links</span>
              <span>▦ &nbsp; Widgets</span>
              <span>✳ &nbsp; Premium</span>
            </aside>
            <div className="homepage-showcase-studio-main">
              <div className="homepage-showcase-studio-heading">
                <div><span>YOUR PROFILE</span><h3>Make it yours.</h3></div>
                <span className="homepage-showcase-demo-pill">PREVIEW MODE</span>
              </div>
              <div className="homepage-showcase-theme-panel">
                <div><strong>Choose a look</strong><span>Switch the example profile theme.</span></div>
                <div className="homepage-showcase-theme-options">
                  {themes.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      className={activeTheme === theme.id ? "is-selected" : ""}
                      aria-pressed={activeTheme === theme.id}
                      onClick={() => setActiveTheme(theme.id)}
                    >
                      <i style={{ background: theme.accent }} />
                      {theme.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="homepage-showcase-studio-preview">
                <div className="homepage-showcase-studio-preview-card" style={{ background: themes.find((item) => item.id === activeTheme)?.background }}>
                  <span className="homepage-showcase-preview-avatar" style={avatarSrc ? { backgroundImage: `url("${avatarSrc}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>{avatarSrc ? "" : (Array.from(displayName)[0] ?? "T")}</span>
                  <strong>{displayName}</strong>
                  <small>@{username}</small>
                  <div className="homepage-showcase-preview-links"><i /><i /><i /></div>
                </div>
                <div className="homepage-showcase-studio-sidecopy">
                  <span>PROFILE BUILDER</span>
                  <strong>Every detail, under your control.</strong>
                  <p>Preview your changes before publishing your profile.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "analytics" && (
          <div className="homepage-showcase-analytics">
            <div className="homepage-showcase-analytics-heading">
              <div><span>PROFILE PERFORMANCE</span><h3>Understand your reach.</h3></div>
              <span className="homepage-showcase-demo-pill">{copy.demoDataLabel}</span>
            </div>
            <div className="homepage-showcase-analytics-metrics">
              <article><span>Profile views</span><strong>4,807</strong><small>Last 30 days</small></article>
              <article><span>Link clicks</span><strong>1,204</strong><small>Last 30 days</small></article>
              <article><span>Click-through</span><strong>25.0%</strong><small>Example rate</small></article>
            </div>
            <div className="homepage-showcase-chart-panel">
              <div><strong>Views over time</strong><span>Illustrative seven-day chart</span></div>
              <svg viewBox="0 0 720 190" role="img" aria-label="Illustrative profile views chart">
                <defs>
                  <linearGradient id={id + "-chart-fill"} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#d8fb86" stopOpacity=".30" />
                    <stop offset="100%" stopColor="#d8fb86" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path className="homepage-showcase-chart-grid" d="M0 30H720M0 75H720M0 120H720M0 165H720" />
                <path d="M0 143 C40 132 66 135 98 116 S152 83 184 96 S230 139 264 84 S318 94 350 108 S399 129 430 77 S482 50 512 88 S564 126 596 74 S662 93 720 28 L720 190 L0 190Z" fill={"url(#" + id + "-chart-fill)"} />
                <path className="homepage-showcase-chart-line" d="M0 143 C40 132 66 135 98 116 S152 83 184 96 S230 139 264 84 S318 94 350 108 S399 129 430 77 S482 50 512 88 S564 126 596 74 S662 93 720 28" />
              </svg>
              <div className="homepage-showcase-chart-labels"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
