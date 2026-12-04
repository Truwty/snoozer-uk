import type { ProfileContent } from "./profile";
import type { EffectTier } from "./profile-effects";

const rank: Record<EffectTier, number> = { free: 0, plus: 1, pro: 2, studio: 3 };
const required = (tier: EffectTier, current: EffectTier) => rank[tier] <= rank[current];

const frameTiers: Record<string, EffectTier> = {
  none: "free", minimal: "free", double: "plus", glass: "plus",
  neon: "pro", gradient: "pro", pulse: "pro",
  orbit: "studio", chrome: "studio", holographic: "studio", royal: "studio", cyber: "studio", eclipse: "studio",
  laurel: "plus", "prism-ring": "plus", signal: "pro", starlight: "pro", shard: "studio", halo: "studio",
};
const animationTiers: Record<string, EffectTier> = {
  none: "free", fade: "free", rise: "plus", "slide-left": "plus", "slide-right": "plus", zoom: "plus",
  blur: "pro", flip: "pro", bounce: "pro", glitch: "studio",
  float: "plus", wipe: "plus", pop: "pro", unfold: "pro", snap: "studio",
};
const linkStyleTiers: Record<string, EffectTier> = {
  solid: "free", outline: "plus", minimal: "plus", glass: "pro", gradient: "pro", neon: "studio",
};

/** Match presentation settings to the exact URL form stored by normalizeProfileLinks. */
export function canonicalProfileLinkDesignKey(value: string) {
  const trimmed = value.trim();
  try {
    return new URL(trimmed).href;
  } catch {
    return trimmed;
  }
}

export function profileDesignerThemeLimit(tier: EffectTier) {
  return ({ free: 1, plus: 5, pro: 20, studio: 50 } as const)[tier];
}

/** Fail closed when a profile contains a visual setting beyond its verified subscription tier. */
export function profileDesignerFeaturesAllowed(
  appearance: ProfileContent["appearance"],
  tier: EffectTier,
): boolean {
  const frame = appearance.avatarFrame;
  if (frame) {
    if (!required(frameTiers[frame.style] ?? "studio", tier)) return false;
    const motionTier = ({ none: "free", pulse: "plus", rotate: "pro", shimmer: "studio" } as const)[frame.motion ?? "none"];
    if (!required(motionTier, tier)) return false;
    if ((frame.glow ?? 0) > 35 && !required("pro", tier)) return false;
  }

  const background = appearance.backgroundAdjustments;
  if (background) {
    const colourTuning = (background.brightness ?? 100) !== 100
      || (background.contrast ?? 100) !== 100 || (background.saturation ?? 100) !== 100;
    if (colourTuning && !required("plus", tier)) return false;
    const advanced = Boolean(background.overlayColor) || (background.overlayOpacity ?? 0) > 0 || (background.blur ?? 0) > 0;
    if (advanced && !required("pro", tier)) return false;
    if ((background.zoom ?? 100) > 160 && !required("studio", tier)) return false;
  }

  for (const link of appearance.linkDesign ?? []) {
    if (!required(linkStyleTiers[link.style] ?? "studio", tier)) return false;
    if (link.hover === "glow" && !required("pro", tier)) return false;
    if ((link.hover === "lift" || link.hover === "scale" || link.hover === "shine") && !required("plus", tier)) return false;
    if ((link.borderWidth ?? 0) > 2 && !required("pro", tier)) return false;
  }

  const entrance = appearance.entranceAnimations;
  if (entrance?.enabled) {
    for (const animation of Object.values(entrance.elements ?? {})) {
      if (!required(animationTiers[animation ?? "none"] ?? "studio", tier)) return false;
    }
    if (((entrance.duration ?? 700) !== 700 || (entrance.delay ?? 0) > 0 || (entrance.easing ?? "ease-out") !== "ease-out")
      && !required("plus", tier)) return false;
    if ((entrance.stagger ?? 0) > 0 && !required("pro", tier)) return false;
  }

  return true;
}

/** Remove or downgrade only the designer values no longer available on the verified plan. */
export function resetLockedProfileDesignerOptions(
  appearance: ProfileContent["appearance"],
  tier: EffectTier,
): ProfileContent["appearance"] {
  const next = { ...appearance };
  const fallbackFrame: Record<EffectTier, NonNullable<ProfileContent["appearance"]["avatarFrame"]>["style"]> = {
    free: "minimal", plus: "double", pro: "neon", studio: "holographic",
  };
  const fallbackMotion: Record<EffectTier, NonNullable<NonNullable<ProfileContent["appearance"]["avatarFrame"]>["motion"]>> = {
    free: "none", plus: "pulse", pro: "rotate", studio: "shimmer",
  };
  const frame = next.avatarFrame;
  if (frame) {
    next.avatarFrame = {
      ...frame,
      style: required(frameTiers[frame.style] ?? "studio", tier) ? frame.style : fallbackFrame[tier],
      motion: required(({ none: "free", pulse: "plus", rotate: "pro", shimmer: "studio" } as const)[frame.motion ?? "none"], tier)
        ? frame.motion : fallbackMotion[tier],
      glow: rank[tier] < rank.pro ? Math.min(frame.glow ?? 35, 35) : frame.glow,
    };
  }

  const background = next.backgroundAdjustments;
  if (background) {
    const safe = { ...background };
    if (!required("plus", tier)) {
      safe.brightness = 100;
      safe.contrast = 100;
      safe.saturation = 100;
    }
    if (!required("pro", tier)) {
      delete safe.overlayColor;
      safe.overlayOpacity = 0;
      safe.blur = 0;
    }
    if (!required("studio", tier) && (safe.zoom ?? 100) > 160) safe.zoom = 160;
    next.backgroundAdjustments = safe;
  }

  if (next.linkDesign) {
    const fallbackStyle: Record<EffectTier, NonNullable<ProfileContent["appearance"]["linkDesign"]>[number]["style"]> = {
      free: "solid", plus: "outline", pro: "gradient", studio: "neon",
    };
    next.linkDesign = next.linkDesign.map((link) => ({
      ...link,
      style: required(linkStyleTiers[link.style] ?? "studio", tier) ? link.style : fallbackStyle[tier],
      hover: link.hover === "glow" && !required("pro", tier)
        ? (required("plus", tier) ? "lift" : "none")
        : (link.hover === "lift" || link.hover === "scale" || link.hover === "shine") && !required("plus", tier)
          ? "none" : link.hover,
      borderWidth: rank[tier] < rank.pro && (link.borderWidth ?? 0) > 2 ? 2 : link.borderWidth,
    }));
  }

  const entrance = next.entranceAnimations;
  if (entrance?.enabled) {
    type EntranceAnimation = "none" | "fade" | "rise" | "slide-left" | "slide-right" | "zoom" | "blur" | "flip" | "bounce" | "glitch";
    const fallbackAnimation: Record<EffectTier, EntranceAnimation> = {
      free: "fade", plus: "zoom", pro: "bounce", studio: "glitch",
    };
    const elements = entrance.elements ? Object.fromEntries(
      Object.entries(entrance.elements).map(([key, value]) => [
        key,
        required(animationTiers[value ?? "none"] ?? "studio", tier)
          ? value : fallbackAnimation[tier],
      ]),
    ) as NonNullable<typeof entrance.elements> : undefined;
    next.entranceAnimations = {
      ...entrance,
      ...(elements ? { elements } : {}),
      ...(!required("plus", tier) ? { duration: 700, delay: 0, easing: "ease-out" as const } : {}),
      ...(!required("pro", tier) ? { stagger: 0 } : {}),
    };
  }
  return next;
}

export function portableProfileAppearance(appearance: ProfileContent["appearance"]): ProfileContent["appearance"] {
  const next = { ...appearance };
  delete next.backgroundImage;
  delete next.backgroundVideo;
  delete next.customCursorImage;
  return next;
}
