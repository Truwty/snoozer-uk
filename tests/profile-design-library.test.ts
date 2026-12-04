import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { studioTemplates } from "../src/lib/studio-templates";
import { effectPresets } from "../src/lib/profile-effects";

describe("expanded profile design library", () => {
  it("exposes the Library tab and six new first-party avatar frames", async () => {
    const [designer, profile] = await Promise.all([
      readFile(new URL("../src/components/advanced-profile-designer.tsx", import.meta.url), "utf8"),
      readFile(new URL("../src/lib/profile.ts", import.meta.url), "utf8"),
    ]);
    expect(designer).toContain('id: "library", label: "Design library"');
    expect(designer).toContain('id="profile-designer-panel-library"');
    for (const frame of ["laurel", "prism-ring", "signal", "starlight", "shard", "halo"]) {
      expect(profile).toContain('"'+frame+'"');
      expect(designer).toContain('"'+frame+'"');
    }
  });

  it("keeps all five new arrivals in the typed profile contract", async () => {
    const profile = await readFile(new URL("../src/lib/profile.ts", import.meta.url), "utf8");
    for (const animation of ["float", "wipe", "pop", "unfold", "snap"]) {
      expect(profile).toContain('"'+animation+'"');
    }
    expect(profile.match(/"float","wipe","pop","unfold","snap"/g)?.length).toBe(8);
  });

  it("registers six new presets and six template compositions", () => {
    for (const preset of ["field-notes", "soft-focus", "wildflower", "tidal-glass", "silver-screen", "night-orbit"]) {
      expect(effectPresets).toContain(preset);
    }
    expect(studioTemplates).toHaveLength(144);
    for (const style of ["monolith", "signal-path", "contour", "prism-cut", "solstice", "atelier-grid"]) {
      expect(studioTemplates.filter((template) => template.style === style)).toHaveLength(4);
    }
  });

  it("provides six desktop designer tabs and preserves narrower responsive breakpoints", async () => {
    const css = await readFile(new URL("../src/app/studio/studio-design-phase4.css", import.meta.url), "utf8");
    expect(css).toContain("grid-template-columns: repeat(6,minmax(0,1fr));");
    expect(css).toContain("grid-template-columns: repeat(3,minmax(0,1fr));");
    expect(css).toContain("grid-template-columns: repeat(2,minmax(0,1fr));");
  });

  it("does not allocate the generic floating-node layer for CSS-driven backgrounds", async () => {
    const renderer = await readFile(new URL("../src/components/profile-effects.tsx", import.meta.url), "utf8");
    for (const background of ["topographic", "film-grain", "silk-flow", "light-leak"]) {
      expect(renderer).toContain('effects.background !== "' + background + '"');
    }
  });

  it("keeps the new motion and visual effects disabled for reduced-motion visitors", async () => {
    const css = await readFile(new URL("../src/app/styles.css", import.meta.url), "utf8");
    expect(css).toContain('@media (prefers-reduced-motion:reduce), print');
    expect(css).toContain('.profile-card [data-arrive="unfold"]');
    expect(css).toContain('.profile-avatar-frame[data-frame-motion="rotate"]');
    expect(css).toContain('.profile-effects-layer[data-background="silk-flow"]');
    expect(css).toContain('.profile-effects-layer[data-particles="falling-leaves"] b');
  });
});
