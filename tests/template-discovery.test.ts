import { describe, expect, it } from "vitest";
import { profileTemplateStyles } from "../src/lib/profile";
import { findTemplates, getTemplatePage, studioTemplates, templateCategories, templateFilters, templatePalettes, templatePaletteIdForAppearance } from "../src/lib/studio-templates";

describe("first-party template discovery", () => {
  it("ships 144 designs across ten categories and thirty-six visual styles", () => {
    expect(studioTemplates).toHaveLength(144);
    expect(new Set(studioTemplates.map((item) => item.style)).size).toBe(36);
    expect(new Set(studioTemplates.map((item) => item.category)).size).toBe(10);
    expect(new Set(studioTemplates.map((item) => item.id)).size).toBe(144);
    expect(profileTemplateStyles).toHaveLength(36);
    expect(templateCategories).toHaveLength(10);
    expect(templatePalettes.map((palette) => palette.id)).toEqual(["nocturne", "glacier", "parchment", "afterglow"]);
    expect(studioTemplates.every((item) => item.appearance.templateStyle === item.style)).toBe(true);
    expect(studioTemplates.every((item) => templatePaletteIdForAppearance(item.appearance) === item.paletteId)).toBe(true);
    expect(templatePaletteIdForAppearance({ ...studioTemplates[0].appearance, colors: undefined })).toBeNull();
    expect(studioTemplates.every((item) => item.sections.length >= 1 && item.appearance.colors?.background)).toBe(true);
  });
  it("combines case-insensitive word, category, theme and layout filters", () => {
    expect(findTemplates(templateFilters({ q: "  sakura ", category: "anime" }))).toHaveLength(4);
    expect(findTemplates(templateFilters({ category: "minimal" }))).toHaveLength(16);
    expect(findTemplates(templateFilters({ layout: "editorial" })).length).toBeGreaterThan(24);
    expect(findTemplates(templateFilters({ theme: "lagoon" })).length).toBe(36);
    expect(findTemplates(templateFilters({ palette: "nocturne" })).length).toBe(36);
    expect(findTemplates(templateFilters({ palette: "afterglow" })).length).toBe(36);
    expect(findTemplates(templateFilters({}))).toEqual(studioTemplates);
  });
  it("bounds untrusted inputs and handles unknown, repeated and empty filters", () => {
    expect(templateFilters({ q: "x".repeat(1000), theme: "<script>", layout: ["centred", "portfolio"], category: "<script>", palette: "<script>" }))
      .toEqual({ q: "x".repeat(80), theme: "all", layout: "all", category: "all", palette: "all" });
    expect(templateFilters({ q: ["one", "two"] }).q).toBe("");
    expect(findTemplates(templateFilters({ q: "nonexistent-template" }))).toEqual([]);
    expect(findTemplates(templateFilters({ layout: "portfolio" })).length).toBeGreaterThan(0);
  });
  it("clamps gallery pagination to the number of matching templates", () => {
    expect(getTemplatePage("999", 144)).toEqual({ page: 6, pageCount: 6, start: 120 });
    expect(getTemplatePage("0", 144)).toEqual({ page: 1, pageCount: 6, start: 0 });
    expect(getTemplatePage("bad", 0)).toEqual({ page: 1, pageCount: 1, start: 0 });
  });
});
