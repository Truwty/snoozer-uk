import type { ProfileContent } from "./profile";
import type { EffectTier } from "./profile-effects";

const rank: Record<EffectTier, number> = { free: 0, plus: 1, pro: 2, studio: 3 };
const required = (tier: EffectTier, current: EffectTier) => rank[tier] <= rank[current];

const frameTiers: Record<string, EffectTier> = {
  none: "free", minimal: "free", double: "plus", glass: "plus",
  neon: "pro", gradient: "pro", pulse: "pro",
  orbit: "studio", chrome: "studio", holographic: "studio", royal: "studio", cyber: "studio", eclipse: "studio",
};
const animationTiers: Record<string, EffectTier> = {
  none: "free", fade: "free", rise: "plus", "slide-left": "plus", "slide-right": "plus", zoom: "plus",
  blur: "pro", flip: "pro", bounce: "pro", glitch: "studio",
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

export function portableProfileAppearance(appearance: ProfileContent["appearance"]): ProfileContent["appearance"] {
  const next = { ...appearance };
  delete next.backgroundImage;
  delete next.backgroundVideo;
  delete next.customCursorImage;
  return next;
}
