import { describe, expect, it } from "vitest";
import { canonicalProfileLinkDesignKey, profileDesignerFeaturesAllowed, profileDesignerThemeLimit } from "../src/lib/profile-designer";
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

  it("uses the published theme slot allowances", () => {
    expect(profileDesignerThemeLimit("free")).toBe(1);
    expect(profileDesignerThemeLimit("plus")).toBe(5);
    expect(profileDesignerThemeLimit("pro")).toBe(20);
    expect(profileDesignerThemeLimit("studio")).toBe(50);
  });
});
