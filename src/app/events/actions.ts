"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAccount } from "@/lib/profiles-server";

function finish(result: string): never {
  revalidatePath("/events");
  redirect("/events?result=" + encodeURIComponent(result));
}

export async function recordSeasonalDailyVisit() {
  const { client } = await requireAccount("/events");
  const { data, error } = await client.rpc("record_seasonal_daily_visit");
  if (error) finish("check-in-failed");
  finish(data === true ? "check-in-recorded" : "check-in-already-recorded");
}

export async function claimSeasonalChallenge(form: FormData) {
  const id = z.uuid().safeParse(form.get("challenge_id"));
  if (!id.success) finish("invalid");
  const { client } = await requireAccount("/events");
  const { data, error } = await client.rpc("claim_seasonal_challenge", {
    p_challenge_id: id.data,
  });
  if (error || !data || typeof data !== "object") {
    finish(error?.code === "42501" ? "account-check-failed" : "claim-failed");
  }
  const result = data as { claimed?: unknown; reason?: unknown };
  if (result.claimed === true) finish("challenge-claimed");
  if (result.reason === "already_claimed") finish("already-claimed");
  if (result.reason === "requirements_not_met") finish("challenge-incomplete");
  finish("claim-failed");
}

export async function claimSeasonalDailyReward(form: FormData) {
  const id = z.uuid().safeParse(form.get("daily_reward_id"));
  if (!id.success) finish("invalid");
  const { client } = await requireAccount("/events");
  const { data, error } = await client.rpc("claim_seasonal_daily_reward", {
    p_daily_reward_id: id.data,
  });
  if (error || !data || typeof data !== "object") {
    finish(error?.code === "42501" ? "account-check-failed" : "claim-failed");
  }
  const result = data as { claimed?: unknown; reason?: unknown };
  if (result.claimed === true) finish("daily-claimed");
  if (result.reason === "already_claimed") finish("already-claimed");
  finish("claim-failed");
}
