"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";

const onboardingInput = z.strictObject({
  profileId: z.uuid(),
  currentStep: z.number().int().min(0).max(4),
  completed: z.boolean(),
  dismissed: z.boolean(),
});

export type OnboardingActionResult =
  | { success: true }
  | { success: false; message: string };

export async function updateMyProfileOnboardingProgress(input: unknown): Promise<OnboardingActionResult> {
  const parsed = onboardingInput.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "That setup progress could not be saved." };
  }

  try {
    const { client } = await requireAccount();
    const { error } = await client.rpc("update_my_profile_onboarding", {
      p_profile: parsed.data.profileId,
      p_current_step: parsed.data.currentStep,
      p_completed: parsed.data.completed,
      p_dismissed: parsed.data.dismissed,
    });

    if (error) {
      return { success: false, message: "Your setup progress could not be saved. Please try again." };
    }

    revalidatePath("/studio");
    return { success: true };
  } catch {
    return { success: false, message: "Your setup progress could not be saved. Please try again." };
  }
}
