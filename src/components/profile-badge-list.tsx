import { BadgeArtwork } from "@/components/badge-artwork";
import type { PublishedProfile } from "@/lib/profile";

type ProfileBadge = PublishedProfile["badges"][number];

const MAX_VISIBLE_PROFILE_BADGES = 6;

/**
 * Compact public badge group shared by published profiles and Studio previews.
 * The caller passes profile data after it has been parsed by the profile schema.
 */
export function ProfileBadgeList({ badges }: { badges: ProfileBadge[] }) {
  if (badges.length === 0) return null;

  const visibleBadges = badges.slice(0, MAX_VISIBLE_PROFILE_BADGES);
  const hiddenCount = Math.max(0, badges.length - visibleBadges.length);

  return (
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
            {badge.image_id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/media/badges/${badge.image_id}`}
                alt=""
                width={22}
                height={22}
                loading="lazy"
                decoding="async"
              />
            ) : isCustom ? (
              <span className="profile-badge-symbol" aria-hidden="true">{badge.icon}</span>
            ) : (
              <BadgeArtwork slug={badge.slug} size={22} />
            )}
          </span>
        );
      })}
      {hiddenCount > 0 && (
        <span
          className="profile-badge-more"
          role="img"
          tabIndex={0}
          aria-label={`${hiddenCount} more badges`}
          title={`${hiddenCount} more badges`}
          data-tooltip={`${hiddenCount} more badges`}
        >
          +{hiddenCount}
        </span>
      )}
    </span>
  );
}
