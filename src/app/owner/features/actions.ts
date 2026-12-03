"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/owner/auth";

const keySchema = z.string().trim().regex(/^[a-z][a-z0-9_]{2,79}$/);
const reasonSchema = z.string().trim().min(8).max(500);
const resultUrl = (value: string) => redirect("/owner/features?result=" + value);

export async function createFeatureFlag(form: FormData) {
  const key = keySchema.safeParse(form.get("key"));
  const label = z.string().trim().min(2).max(100).safeParse(form.get("label"));
  const description = z.string().trim().max(500).safeParse(form.get("description"));
  const category = z.enum(["profiles","analytics","widgets","community","platform","other"]).safeParse(form.get("category"));
  const rollout = z.coerce.number().int().min(0).max(100).safeParse(form.get("rollout"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!key.success || !label.success || !description.success || !category.success || !rollout.success || !reason.success) {
    resultUrl("invalid");
  }
  const { client } = await requireOwner();
  const { error } = await client.rpc("owner_feature_flag_create", {
    p_key: key.data, p_label: label.data, p_description: description.data, p_category: category.data,
    p_enabled: form.get("enabled") === "true", p_rollout_percentage: rollout.data, p_reason: reason.data,
  });
  resultUrl(error ? "failed" : "created");
}

export async function updateFeatureFlag(form: FormData) {
  const key = keySchema.safeParse(form.get("key"));
  const rollout = z.coerce.number().int().min(0).max(100).safeParse(form.get("rollout"));
  const reason = reasonSchema.safeParse(form.get("reason"));
  if (!key.success || !rollout.success || !reason.success) resultUrl("invalid");
  const { client } = await requireOwner();
  const { error } = await client.rpc("owner_feature_flag_set", {
    p_key: key.data, p_enabled: form.get("enabled") === "true",
    p_rollout_percentage: rollout.data, p_reason: reason.data,
  });
  resultUrl(error ? "failed" : "updated");
}
