export type StudioNavigationItem = {
  label: string;
  href: string;
  icon: string;
  keywords: string;
  description: string;
};

export type StudioNavigationGroup = {
  id: string;
  label: string;
  icon: string;
  items: readonly StudioNavigationItem[];
};

export const studioNavigationGroups = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "⌂",
    items: [
      {
        label: "Overview",
        href: "/studio",
        icon: "⌂",
        keywords: "home dashboard status profile completion quick actions",
        description: "Your profile status, account activity and shortcuts.",
      },
    ],
  },
  {
    id: "build",
    label: "Build",
    icon: "✦",
    items: [
      {
        label: "Page Builder",
        href: "/studio/builder",
        icon: "▧",
        keywords: "editor content page profile sections blocks layout builder",
        description: "Add, arrange and edit the content on your profile.",
      },
      {
        label: "Pages",
        href: "/studio/pages",
        icon: "▤",
        keywords: "multi-page pages manager about portfolio projects contact navigation slugs SEO publish",
        description: "Create and manage the additional pages on your profile.",
      },
      {
        label: "Appearance",
        href: "/studio/customize",
        icon: "✧",
        keywords: "design style theme colours background avatar effects font cursor glow blur opacity",
        description: "Shape the visual style and effects of your profile.",
      },
      {
        label: "Profile Cosmetics",
        href: "/studio/cosmetics",
        icon: "✦",
        keywords: "cosmetics collection equip unequip owned avatar border name glow background profile effects",
        description: "Equip cosmetic collectibles you own on each of your profiles.",
      },
      {
        label: "Links",
        href: "/studio/links",
        icon: "↗",
        keywords: "social providers urls buttons icons destinations reorder hide",
        description: "Manage social accounts and custom destinations.",
      },
      {
        label: "Widgets",
        href: "/studio/widgets",
        icon: "◫",
        keywords: "guestbook poll youtube twitch spotify embeds faq testimonials interactive",
        description: "Configure the interactive content shown to visitors.",
      },
      {
        label: "Templates",
        href: "/studio/templates",
        icon: "▤",
        keywords: "design library browse favourites recent community preview apply",
        description: "Browse, preview and apply profile designs.",
      },
    ],
  },
  {
    id: "grow",
    label: "Grow",
    icon: "↗",
    items: [
      {
        label: "Analytics",
        href: "/studio/analytics",
        icon: "◔",
        keywords: "views clicks visitors performance charts countries traffic devices export",
        description: "Understand recorded views, clicks and broad traffic trends.",
      },
      {
        label: "Newsletters",
        href: "/studio/newsletters",
        icon: "✉",
        keywords: "newsletter email subscribers audience campaigns signup growth mailing list",
        description: "Manage subscribers and create email campaigns for your profile.",
      },
      {
        label: "Achievements",
        href: "/studio/badges",
        icon: "✧",
        keywords: "badges achievements awards milestones collection earned progress rarity requirements",
        description: "Browse the achievement catalogue and track your progress.",
      },
      {
        label: "Cosmetic Shop",
        href: "/studio/shop",
        icon: "◇",
        keywords: "shop collectibles cosmetic badges one-time purchases",
        description: "Browse optional cosmetic achievement collectibles.",
      },
      {
        label: "Discover",
        href: "/studio/discovery",
        icon: "⌕",
        keywords: "directory recommendations categories tags public visibility",
        description: "Control how your profile appears in Snoozer discovery.",
      },
      {
        label: "Referrals",
        href: "/studio/growth",
        icon: "⤴",
        keywords: "growth invite share referral verified accounts",
        description: "Share your referral link and view aggregate results.",
      },
    ],
  },
  {
    id: "manage",
    label: "Manage",
    icon: "▤",
    items: [
      {
        label: "Media Library",
        href: "/studio/image-host",
        icon: "▧",
        keywords: "image host uploads assets gallery folders audio background video text pastes storage",
        description: "Organise profile media, folders and hosted assets.",
      },
      {
        label: "Publish History",
        href: "/studio/history",
        icon: "◷",
        keywords: "versions revisions snapshots restore previous publish scheduled publication",
        description: "Preview previous versions and restore a draft safely.",
      },
      {
        label: "Discord Presence",
        href: "/studio/discord",
        icon: "◉",
        keywords: "discord status activity connection worker service integration",
        description: "Control the optional Discord presence shown on your profile.",
      },
      {
        label: "Spotify Embeds",
        href: "/studio/spotify",
        icon: "♫",
        keywords: "spotify music player playlist album artist show episode embed",
        description: "Learn how to add official Spotify embeds to your profile.",
      },
      {
        label: "Profile Settings",
        href: "/studio/settings",
        icon: "⚙",
        keywords: "username aliases domains seo metadata search visibility delete profile",
        description: "Manage your profile identity, aliases, domains and SEO.",
      },
      {
        label: "Guestbook Moderation",
        href: "/studio/widgets/guestbook",
        icon: "✉",
        keywords: "guestbook comments messages visitor moderation reports remove",
        description: "Review and moderate messages submitted to your profile.",
      },
    ],
  },
  {
    id: "account",
    label: "Account",
    icon: "◉",
    items: [
      {
        label: "Plan & Usage",
        href: "/studio/plan",
        icon: "◇",
        keywords: "premium subscription billing usage limits quotas checkout gifts",
        description: "Review your plan, usage, billing and available features.",
      },
      {
        label: "Account Settings",
        href: "/studio/account",
        icon: "⚙",
        keywords: "email password security sessions google discord yapper mfa recovery language connections privacy",
        description: "Manage sign-in methods, security and account preferences.",
      },
    ],
  },
] as const satisfies readonly StudioNavigationGroup[];

/**
 * Routes intentionally omitted from the primary navigation because they are
 * contextual, conditional, compatibility redirects or staff-restricted.
 * Keep them explicit so a navigation redesign cannot accidentally orphan
 * or promote them into ordinary creator navigation.
 */
export const studioUtilityRoutes = [
  {
    path: "/studio/history/[revision]",
    label: "Publication version preview",
    visibility: "contextual",
    parentHref: "/studio/history",
    reason: "Opened from an item in the publication history list.",
  },
  {
    path: "/studio/templates/preview",
    label: "Template preview",
    visibility: "contextual",
    parentHref: "/studio/templates",
    reason: "Opened from a built-in or community template card.",
  },
  {
    path: "/studio/plan/gifts",
    label: "Plan gifts",
    visibility: "conditional",
    parentHref: "/studio/plan",
    reason: "The route keeps its existing environment and payment configuration gates.",
  },
  {
    path: "/studio/billing-diagnostics",
    label: "Billing diagnostics",
    visibility: "restricted",
    parentHref: "/studio/plan",
    reason: "Staff-only diagnostics; never expose as ordinary creator navigation.",
  },
  {
    path: "/studio/gallery",
    label: "Legacy gallery route",
    visibility: "redirect",
    parentHref: "/studio/customize",
    reason: "Compatibility route that redirects to the existing editor entry point.",
  },
  {
    path: "/studio/gallery/folders",
    label: "Legacy gallery folders route",
    visibility: "redirect",
    parentHref: "/studio/customize",
    reason: "Compatibility route that redirects to the existing editor entry point.",
  },
] as const;

export type StudioNavigationMatch = {
  group: (typeof studioNavigationGroups)[number];
  item: (typeof studioNavigationGroups)[number]["items"][number];
};

export function matchStudioNavigation(pathname: string): StudioNavigationMatch | null {
  const matches: StudioNavigationMatch[] = [];
  for (const group of studioNavigationGroups) {
    for (const item of group.items) {
      const matchesPath = item.href === "/studio"
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(item.href + "/");
      if (matchesPath) matches.push({ group, item });
    }
  }
  // Nested destinations such as Guestbook Moderation must win over their
  // broader parent route such as Widgets.
  matches.sort((a, b) => b.item.href.length - a.item.href.length);
  return matches[0] ?? null;
}

export function withStudioProfile(href: string, profileId?: string | null) {
  if (!profileId || !(href === "/studio" || href.startsWith("/studio/"))) return href;

  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const queryIndex = withoutHash.indexOf("?");
  const pathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const query = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : "";
  const params = new URLSearchParams(query);
  params.set("profile", profileId);

  return pathname + "?" + params.toString() + hash;
}

export function filterStudioNavigation(query: string) {
  const needles = query.trim().toLocaleLowerCase("en-GB").split(/\s+/).filter(Boolean);
  if (needles.length === 0) return studioNavigationGroups;

  return studioNavigationGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const haystack = (group.label + " " + item.label + " " + item.href + " "
        + item.keywords + " " + item.description).toLocaleLowerCase("en-GB");
      return needles.every((needle) => haystack.includes(needle));
    }),
  })).filter((group) => group.items.length > 0);
}
