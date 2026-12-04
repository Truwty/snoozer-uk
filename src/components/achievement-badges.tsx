import type { PublicAchievement } from "@/lib/achievement-badges";

export const ACHIEVEMENT_ICON_KEYS = ["arrow-left-right","award","badge-check","brush","bug","bug-off","cable","cake","calendar","calendar-check","calendar-clock","calendar-days","calendar-heart","calendar-range","calendar-star","chart-no-axes-combined","clover","code","coins","crown","door-open","eye","eye-off","file-pen-line","flag","flame","flask-conical","gem","ghost","gift","hand-heart","handshake","heart","heart-filled","heart-handshake","hourglass","images","layout-dashboard","lightbulb","link","list-checks","moon","moon-star","mouse-pointer-click","network","palette","rocket","shield","shield-check","sparkle","sparkles","sunrise","tags","ticket","trending-up","trophy","user-plus","users","users-round","zap"] as const;
type AchievementIconKey = typeof ACHIEVEMENT_ICON_KEYS[number];

const glyphPaths: Record<AchievementIconKey, string> = {
  "arrow-left-right": "M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4",
  "award": "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM8.5 14.2 7 22l5-2.8 5 2.8-1.5-7.8",
  "badge-check": "M12 2.8 14.7 4l3-.1 1.2 2.7 2.3 1.9-.8 2.9.8 2.9-2.3 1.9-1.2 2.7-3-.1-2.7 1.2-2.7-1.2-3 .1-1.2-2.7-2.3-1.9.8-2.9-.8-2.9 2.3-1.9 1.2-2.7 3 .1L12 2.8ZM8.5 12l2.2 2.2 4.8-5",
  "brush": "m14 6 4 4M3 21c2.5-4.5 6-4 8.8-6.8L20 6a2.8 2.8 0 0 0-4-4l-8.2 8.2C5 13 5.5 16.5 3 21ZM3 21c2-1.2 4-1.2 5.2 0",
  "bug": "M9 8 6 5m9 3 3-3M5 12H2m20 0h-3M5 17H2m20 0h-3M12 7v14M7 11h10v6a5 5 0 0 1-10 0v-6ZM9 7a3 3 0 0 1 6 0",
  "bug-off": "M4 4l16 16M9 8 6 5m9 3 3-3M5 12H2m20 0h-3M5 17H2m20 0h-3M12 7v3m0 4v7M7 11h4m2 0h4v6a5 5 0 0 1-5 5",
  "cable": "M7 3v5m4-5v5M5 8h8v3a4 4 0 0 1-4 4H8a4 4 0 0 0-4 4v2m9-8h4a4 4 0 0 0 4-4V8m-2-5v5m-4-5v5",
  "cake": "M4 13h16v8H4zM3 13a9 9 0 0 1 18 0M8 3v3m8-3v3M8 17v1m4-1v1m4-1v1",
  "calendar": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16",
  "calendar-check": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16m3 4-4 4-2-2",
  "calendar-clock": "M4 5h13v16H4zM8 3v4m5-4v4M4 9h13m3 4v4l3 2",
  "calendar-days": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16M8 13h.1M12 13h.1M16 13h.1M8 17h.1M12 17h.1M16 17h.1",
  "calendar-heart": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16m8 5c-2-3-6 0-4 2l4 3 4-3c2-2-2-5-4-2Z",
  "calendar-range": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16M7 13h4m-4 4h10",
  "calendar-star": "M4 5h16v16H4zM8 3v4m8-4v4M4 9h16m8 4 .8 2.1 2.2.2-1.7 1.4.5 2.1-1.8-1.2-1.8 1.2.5-2.1-1.7-1.4 2.2-.2Z",
  "chart-no-axes-combined": "M3 20h18M5 17l5-6 4 3 6-9M15 5h5v5",
  "clover": "M12 12C4 12 4 4 8 4c3 0 4 3 4 8Zm0 0c0-8 8-8 8-4 0 3-3 4-8 4Zm0 0c8 0 8 8 4 8-3 0-4-3-4-8Zm0 0c0 8-8 8-8 4 0-3 3-4 8-4Zm0 0 2 9",
  "code": "m8 7-5 5 5 5m8-10 5 5-5 5m-3-12-2 14",
  "coins": "M4 7c0-2 3-3 7-3s7 1 7 3-3 3-7 3-7-1-7-3Zm0 0v5c0 2 3 3 7 3m7-8v3M4 12v5c0 2 3 3 7 3h2m1-4c0-2 2-3 4-3s3 1 3 3-2 3-4 3-3-1-3-3Zm0 0v4c0 2 2 3 4 3s4-1 4-3v-4",
  "crown": "m3 7 5 4 4-7 4 7 5-4-2 13H5L3 7ZM5 17h14",
  "door-open": "M5 21V4a2 2 0 0 1 2-2h10v19M5 21h15M13 12h.1M17 2v19",
  "eye": "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  "eye-off": "m3 3 18 18M10.6 6.2A11 11 0 0 1 12 6c6.5 0 10 6 10 6a15 15 0 0 1-3 3.7M6.2 6.3C3.5 8 2 12 2 12s3.5 6 10 6c1.3 0 2.5-.3 3.5-.7M9.9 9.9a3 3 0 0 0 4.2 4.2",
  "file-pen-line": "M13 3H5v18h14v-9M13 3v5h5M8 13h5m-5 4h3m1-2 6-6 3 3-6 6-4 1Z",
  "flag": "M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0",
  "flame": "M12 22c5 0 8-3 8-8 0-4-3-7-6-10 0 4-2 5-3 6C10 7 9 5 9 3 7 7 4 10 4 14c0 5 3 8 8 8Zm0-3c-2 0-3-1-3-3 0-2 2-4 3-5 1 2 3 3 3 5 0 2-1 3-3 3Z",
  "flask-conical": "M9 3h6m-5 0v6l-6 10a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-10V3M7 15h10m-8 4h6",
  "gem": "m3 8 4-5h10l4 5-9 13L3 8Zm0 0h18M7 3l5 18 5-18M7 3l-1 5m11-5 1 5",
  "ghost": "M5 21v-9a7 7 0 1 1 14 0v9l-4-2-3 2-3-2-4 2ZM9 12h.1M15 12h.1",
  "gift": "M3 10h18v11H3zM2 6h20v4H2zM12 6v15M12 6H8a3 3 0 1 1 3-3l1 3Zm0 0h4a3 3 0 1 0-3-3l-1 3",
  "hand-heart": "M3 13h4l3 3h5l6-5a2 2 0 0 0-3-3l-4 3h-3m-8 2v7h15v-4M12 3c-3-3-7 1-4 4l4 4 4-4c3-3-1-7-4-4Z",
  "handshake": "m3 10 4-4 4 2 3-1 7 5-4 5-4-2-3 2-7-5m4-6-3 3m6-1-4 4m7 3 2 2",
  "heart": "M12 21S3 15 3 9a4.5 4.5 0 0 1 9-2 4.5 4.5 0 0 1 9 2c0 6-9 12-9 12Z",
  "heart-filled": "M12 21S3 15 3 9a4.5 4.5 0 0 1 9-2 4.5 4.5 0 0 1 9 2c0 6-9 12-9 12Z",
  "heart-handshake": "M12 20S4 15 4 10a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 3-2 6-8 10Zm-8-4-2 2 3 3 2-2m10-3 3 3",
  "hourglass": "M6 3h12M6 21h12M7 3c0 5 5 5 5 9s-5 4-5 9m10-18c0 5-5 5-5 9s5 4 5 9M9 18h6",
  "images": "M3 5h13v12H3zM7 3h14v12M5 14l3-4 3 3 2-2 3 3M7 8h.1",
  "layout-dashboard": "M3 4h8v7H3zM13 4h8v4h-8zM13 10h8v10h-8zM3 13h8v7H3z",
  "lightbulb": "M9 18h6m-5 3h4m-6-6a7 7 0 1 1 8 0c-1 1-1 2-1 3h-6c0-1 0-2-1-3Zm3-4v2m-8-2h2m12 0h2M6 5l1.5 1.5m9 0L18 5",
  "link": "M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-2 2m3 5a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l2-2",
  "list-checks": "M10 6h11M10 12h11M10 18h11M3 6l1 1 2-2m-3 7 1 1 2-2m-3 7 1 1 2-2",
  "moon": "M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z",
  "moon-star": "M19 15A8 8 0 0 1 9 4a8 8 0 1 0 10 11ZM17 3v5m-2.5-2.5h5M20 11v3m-1.5-1.5h3",
  "mouse-pointer-click": "m5 3 14 10-7 1-3 7-4-18Zm13 1v4m-2-2h4m-3 7 3 3m-1-5 3 1",
  "network": "M12 4a2 2 0 1 0 0 .1ZM5 18a2 2 0 1 0 0 .1Zm14 0a2 2 0 1 0 0 .1ZM12 6v5m-5 5 4-4m6 4-4-4M4 20h16",
  "palette": "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.7-3c-.6-1 0-2.5 1.3-2.5H19a2 2 0 0 0 2-2A9 9 0 0 0 12 3ZM7.5 11h.1m3-4h.1m5 2h.1",
  "rocket": "M5 15c-2 0-3 2-3 5 3 0 5-1 5-3m-2-2 6-9c2-3 6-4 10-4 0 4-1 8-4 10l-9 6-3-3Zm8-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  "shield": "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z",
  "shield-check": "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-4-10 3 3 5-6",
  "sparkle": "m12 3 1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7L12 3Zm7 12 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z",
  "sparkles": "m8 3 1.2 4.8L14 9l-4.8 1.2L8 15l-1.2-4.8L2 9l4.8-1.2L8 3Zm10 7 1.4 3.6L23 15l-3.6 1.4L18 20l-1.4-3.6L13 15l3.6-1.4L18 10Zm-3-8 .6 1.4L17 4l-1.4.6L15 6l-.6-1.4L13 4l1.4-.6L15 2Z",
  "sunrise": "M3 18h18M5 14a7 7 0 0 1 14 0M12 2v4m-8 1 3 2m13-2-3 2M3 22h18",
  "tags": "M20 12 12 20l-9-9V3h8l9 9ZM7 7h.1M13 7h6v6",
  "ticket": "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm6 0v2m0 3v2m0 3v2",
  "trending-up": "M3 17 9 11l4 4 8-9m-6 0h6v6",
  "trophy": "M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 0v6m-4 3h8m-8-3h8",
  "user-plus": "M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10-5v6m-3-3h6",
  "users": "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7-7a4 4 0 0 1 0 8m2 3a4 4 0 0 1 3 4",
  "users-round": "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-2a7 7 0 0 1 14 0v2Zm15-2a5 5 0 0 1 5-4",
  "zap": "m13 2-9 12h7l-1 8 10-13h-7l1-7Z"
};

export function AchievementBadgeGlyph({ iconKey, label }: { iconKey: string; label?: string }) {
  if (!Object.prototype.hasOwnProperty.call(glyphPaths, iconKey)) return null;
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
    <path d={glyphPaths[iconKey as AchievementIconKey]} fill={iconKey === "heart-filled" ? "currentColor" : "none"} />
  </svg>;
}

function AchievementItem({ achievement }: { achievement: PublicAchievement }) {
  const label = achievement.name + ". " + achievement.description;
  return <li className="profile-achievement-item" data-category={achievement.category}
    data-rarity={achievement.rarity}>
    <span className="profile-achievement-icon" title={label} tabIndex={0} aria-label={label}>
      <AchievementBadgeGlyph iconKey={achievement.iconKey} label={label} />
      <span className="profile-achievement-tooltip" role="tooltip">
        <strong>{achievement.name}</strong>
        <span>{achievement.description}</span>
      </span>
    </span>
  </li>;
}

export function AchievementBadgeList({ achievements }: { achievements: PublicAchievement[] }) {
  if (!achievements.length) return null;
  const visible = achievements.slice(0, 12);
  const overflow = achievements.slice(12);
  return <div className="profile-achievement-strip">
    <ul className="profile-achievement-list" aria-label="Earned achievements">
      {visible.map((achievement) => <AchievementItem key={achievement.slug} achievement={achievement} />)}
    </ul>
    {overflow.length > 0 && <details className="profile-achievement-overflow">
      <summary aria-label={"Show " + overflow.length + " more achievements"} title="Show more achievements">
        +{overflow.length}
      </summary>
      <ul className="profile-achievement-list profile-achievement-list--overflow" aria-label="More earned achievements">
        {overflow.map((achievement) => <AchievementItem key={achievement.slug} achievement={achievement} />)}
      </ul>
    </details>}
  </div>;
}
