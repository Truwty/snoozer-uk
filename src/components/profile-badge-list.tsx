"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BadgeArtwork } from "@/components/badge-artwork";
import type { PublishedProfile } from "@/lib/profile";

type ProfileBadge = PublishedProfile["badges"][number];

const MAX_VISIBLE_PROFILE_BADGES = 6;

function BadgeIcon({ badge, size }: { badge: ProfileBadge; size: number }) {
  const isCustom = badge.category === "custom" || badge.slug.startsWith("custom-");
  if (badge.image_id) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/media/badges/${badge.image_id}`} alt="" width={size} height={size} loading="lazy" decoding="async" />;
  }
  if (isCustom) return <span className="profile-badge-symbol" aria-hidden="true">{badge.icon}</span>;
  return <BadgeArtwork slug={badge.slug} size={size} />;
}

/**
 * Compact public badge group shared by published profiles and Studio previews.
 * The caller passes profile data after it has been parsed by the profile schema.
 */
export function ProfileBadgeList({ badges }: { badges: ProfileBadge[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const headingId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  if (badges.length === 0) return null;

  const visibleBadges = badges.slice(0, MAX_VISIBLE_PROFILE_BADGES);
  const hiddenCount = Math.max(0, badges.length - visibleBadges.length);

  return (
    <>
      <span className="profile-badge-group" role="group" aria-label={`${badges.length} profile badges`}>
        {visibleBadges.map((badge) => {
          const isCustom = badge.category === "custom" || badge.slug.startsWith("custom-");
          const tooltip = badge.description ? `${badge.name} — ${badge.description}` : badge.name;

          return (
            <span
              className={`profile-badge-chip rarity-${badge.rarity}${isCustom ? " is-custom" : ""}`}
              key={badge.slug}
              role="img"
              tabIndex={0}
              aria-label={tooltip}
              title={tooltip}
              data-tooltip={badge.name}
              style={badge.color ? { color: badge.color } : undefined}
            >
              <BadgeIcon badge={badge} size={22}/>
            </span>
          );
        })}
        {hiddenCount > 0 && (
          <button
            type="button"
            className="profile-badge-more"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-label={`Show all ${badges.length} badges`}
            title={`Show all ${badges.length} badges`}
            data-tooltip={`Show all ${badges.length} badges`}
            onClick={() => setIsOpen(true)}
          >
            +{hiddenCount}
          </button>
        )}
      </span>
      {isOpen && typeof document !== "undefined" && createPortal(
        <div className="profile-badge-dialog-backdrop" onClick={() => setIsOpen(false)}>
          <section
            className="profile-badge-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="profile-badge-dialog-heading">
              <div>
                <p>PROFILE COLLECTION</p>
                <h2 id={headingId}>Profile badges</h2>
                <small>{badges.length} public badges</small>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="profile-badge-dialog-close"
                aria-label="Close badge collection"
                onClick={() => setIsOpen(false)}
              >
                ×
              </button>
            </header>
            <ul className="profile-badge-dialog-list">
              {badges.map((badge) => (
                <li className="profile-badge-dialog-item" key={badge.slug}>
                  <span className="profile-badge-dialog-icon" style={badge.color ? { color: badge.color } : undefined}>
                    <BadgeIcon badge={badge} size={30}/>
                  </span>
                  <span className="profile-badge-dialog-copy">
                    <strong>{badge.name}</strong>
                    {badge.description && <p>{badge.description}</p>}
                    <small>{badge.rarity}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
