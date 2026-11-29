import { expect, it } from "vitest";
import { appearanceTransferLimit, exportAppearance, importAppearance } from "../src/lib/appearance-transfer";

it("round-trips the current appearance format without exporting private profile assets", () => {
  const settings = {
    theme: "daybreak",
    appearance: { density: "airy", corners: "square", layout: "editorial", accent: "mint", entrance: "fade" },
  } as const;
  const profile = { ...settings, bio: "Private draft", sections: [] };
  const backgroundImage = "00000000-0000-4000-8000-000000000011";
  const backgroundVideo = "00000000-0000-4000-8000-000000000012";
  const customCursorImage = "00000000-0000-4000-8000-000000000013";
  const code = exportAppearance({ ...profile, appearance: { ...settings.appearance, backgroundImage, backgroundVideo, customCursorImage } });
  expect(code).toContain('"version":2');
  expect(code).not.toContain(profile.bio);
  expect(code).not.toContain(backgroundImage);
  expect(code).not.toContain(backgroundVideo);
  expect(code).not.toContain(customCursorImage);
  expect(importAppearance(code)).toEqual(settings);
});

it("continues accepting version-one appearance codes without restoring foreign cursor assets", () => {
  const cursor = "00000000-0000-4000-8000-000000000013";
  const code = JSON.stringify({
    version: 1, theme: "daybreak",
    appearance: { density: "airy", corners: "square", layout: "editorial", accent: "mint", customCursorImage: cursor },
  });
  expect(importAppearance(code)).toEqual({
    theme: "daybreak",
    appearance: { density: "airy", corners: "square", layout: "editorial", accent: "mint", entrance: "none" },
  });
});

it("rejects unsupported versions, tokens, private v2 assets, and oversized input", () => {
  const appearance = { density: "airy", corners: "square", layout: "editorial", accent: "mint" };
  for (const payload of [
    { version: 3, theme: "daybreak", appearance },
    { version: 2, theme: "daybreak", appearance: { ...appearance, accent: "raw colour" } },
    { version: 2, theme: "daybreak", appearance: { ...appearance, customCursorImage: "00000000-0000-4000-8000-000000000011" } },
    { version: 2, theme: "daybreak", appearance, links: [] },
  ]) expect(importAppearance(JSON.stringify(payload))).toBeNull();
  expect(importAppearance(" ".repeat(appearanceTransferLimit) + "{}")).toBeNull();
  expect(importAppearance("{")).toBeNull();
});
