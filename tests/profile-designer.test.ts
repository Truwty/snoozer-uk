import { describe, expect, it } from "vitest";
import { canonicalProfileLinkDesignKey, profileDesignerFeaturesAllowed, profileDesignerThemeLimit, resetLockedProfileDesignerOptions } from "../src/lib/profile-designer";
import type { ProfileContent } from "../src/lib/profile";

const base = {
  density: "balanced", corners: "soft", layout: "centred", accent: "theme", entrance: "none",
} as ProfileContent["appearance"];

describe("profile designer entitlement rules", () => {
  it("canonicalises link design keys to match the saved link URL", () => {
    expect(canonicalProfileLinkDesignKey("https://example.com")).toBe("https://example.com/");
    expect(canonicalProfileLinkDesignKey("https://example.com/path")).toBe("https://example.com/path");
    expect(canonicalProfileLinkDesignKey(" /media/audio/track.mp3 ")).toBe("/media/audio/track.mp3");
  });

  it("keeps the basic profile appearance free", () => {
    expect(profileDesignerFeaturesAllowed(base, "free")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "minimal" } }, "free")).toBe(true);
  });

  it("gates avatar frame styles and motion by plan", () => {
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "double" } }, "free")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "double" } }, "plus")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "holographic" } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "holographic" } }, "studio")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "minimal", motion: "shimmer" } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "minimal", glow: 90 } }, "plus")).toBe(false);
  });

  it("gates background controls and keeps ordinary positioning available", () => {
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { zoom: 140, positionX: 25 } }, "free")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { brightness: 120 } }, "free")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { brightness: 120 } }, "plus")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { blur: 5 } }, "plus")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { blur: 5 } }, "pro")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { zoom: 180 } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, backgroundAdjustments: { zoom: 180 } }, "studio")).toBe(true);
  });

  it("gates per-link design tokens", () => {
    const design = [{ url: "https://example.com", style: "glass" as const }];
    expect(profileDesignerFeaturesAllowed({ ...base, linkDesign: design }, "plus")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, linkDesign: design }, "pro")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, linkDesign: [{ url: "https://example.com", style: "solid", hover: "glow" }] }, "plus")).toBe(false);
  });

  it("gates entrance animations and sequencing", () => {
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "fade" } } }, "free")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "rise" } } }, "free")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "glitch" } } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, stagger: 150 } }, "plus")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, stagger: 150 } }, "pro")).toBe(true);
  });

  it("resets only the locked designer options after a plan downgrade", () => {
    const appearance = {
      ...base,
      avatarFrame: { style: "holographic" as const, motion: "shimmer" as const, glow: 90 },
      backgroundAdjustments: { zoom: 220, brightness: 130, blur: 5, overlayColor: "#000000", overlayOpacity: 40, positionX: 25 },
      linkDesign: [
        { url: "https://example.com/", style: "neon" as const, hover: "glow" as const, borderWidth: 5 },
        { url: "https://safe.example/", style: "solid" as const, hover: "none" as const },
      ],
      entranceAnimations: {
        enabled: true, duration: 1200, delay: 250, stagger: 150, easing: "spring" as const,
        elements: { avatar: "glitch" as const, username: "rise" as const },
      },
    };
    const reset = resetLockedProfileDesignerOptions(appearance, "free");
    expect(reset.avatarFrame).toMatchObject({ style: "minimal", motion: "none", glow: 35 });
    expect(reset.backgroundAdjustments).toMatchObject({
      zoom: 160, brightness: 100, contrast: 100, saturation: 100,
      blur: 0, overlayOpacity: 0, positionX: 25,
    });
    expect(reset.backgroundAdjustments?.overlayColor).toBeUndefined();
    expect(reset.linkDesign?.map((item) => item.style)).toEqual(["solid", "solid"]);
    expect(reset.linkDesign?.[0]).toMatchObject({ hover: "none", borderWidth: 2 });
    expect(reset.entranceAnimations).toMatchObject({
      duration: 700, delay: 0, stagger: 0, easing: "ease-out",
      elements: { avatar: "fade", username: "fade" },
    });
    expect(profileDesignerFeaturesAllowed(reset, "free")).toBe(true);
  });

  it("gates the expanded avatar frames and entrance animations at their assigned tiers", () => {
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "laurel" } }, "free")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "laurel" } }, "plus")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "signal" } }, "plus")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "signal" } }, "pro")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "halo" } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, avatarFrame: { style: "halo" } }, "studio")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "float" } } }, "free")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "float" } } }, "plus")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "pop" } } }, "plus")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "pop" } } }, "pro")).toBe(true);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "snap" } } }, "pro")).toBe(false);
    expect(profileDesignerFeaturesAllowed({ ...base, entranceAnimations: { enabled: true, elements: { avatar: "snap" } } }, "studio")).toBe(true);
  });

  it("uses the published theme slot allowances", () => {
    expect(profileDesignerThemeLimit("free")).toBe(1);
    expect(profileDesignerThemeLimit("plus")).toBe(5);
    expect(profileDesignerThemeLimit("pro")).toBe(20);
    expect(profileDesignerThemeLimit("studio")).toBe(50);
  });
});
