import { z } from "zod";
import { profileAppearance, themes, type PublishedProfile } from "./profile";

const transferV1 = z.strictObject({
  version: z.literal(1),
  theme: z.enum(themes),
  // Version one codes could contain a cursor UUID. Accept it for compatibility,
  // but never carry that private asset reference into a newly applied design.
  appearance: profileAppearance.omit({ backgroundImage: true, backgroundVideo: true }),
});
const transferV2 = z.strictObject({
  version: z.literal(2),
  theme: z.enum(themes),
  appearance: profileAppearance.omit({ backgroundImage: true, backgroundVideo: true, customCursorImage: true }),
});
export const appearanceTransferLimit = 2048;
export type AppearanceSettings = Omit<z.output<typeof transferV2>, "version">;

export function exportAppearance(settings: Pick<PublishedProfile, "theme" | "appearance">) {
  const appearance = { ...settings.appearance };
  delete appearance.backgroundImage;
  delete appearance.backgroundVideo;
  delete appearance.customCursorImage;
  return JSON.stringify({ version: 2, theme: settings.theme, appearance });
}

export function importAppearance(input: string): AppearanceSettings | null {
  if (input.length > appearanceTransferLimit) return null;
  try {
    const raw: unknown = JSON.parse(input);
    const legacy = transferV1.safeParse(raw);
    if (legacy.success) {
      const appearance = { ...legacy.data.appearance };
      delete appearance.customCursorImage;
      return { theme: legacy.data.theme, appearance };
    }
    const current = transferV2.safeParse(raw);
    if (current.success) return { theme: current.data.theme, appearance: current.data.appearance };
  } catch {
    return null;
  }
  return null;
}
