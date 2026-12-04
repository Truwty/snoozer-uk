import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(new URL("../supabase/migrations/20261204170000_expanded_interactive_widgets_2_0.sql", import.meta.url), "utf8");

describe("expanded widget database migration", () => {
  it("preserves the existing v2 validator and supports v1/v2 payloads", () => {
    expect(migration).toContain("rename to valid_profile_widgets_v2");
    expect(migration).toContain("snoozer.valid_profile_widgets_v2(p_value)");
    expect(migration).toContain("security definer set search_path = ''");
    expect(migration).not.toContain("revoke execute on function snoozer.valid_profile_widgets(jsonb)");
    expect(migration).toContain("revoke execute on function snoozer.valid_profile_widgets_v2(jsonb)");
    expect(migration).toContain("p_value->>'version' in ('1','2')");
  });
  it("validates all twelve widget kinds and exact layout allow-lists", () => {
    for (const kind of ["guestbook", "testimonials", "poll", "faq", "tabs", "updates", "availability", "reactions", "events", "progress", "timeline", "team"]) expect(migration).toContain("'" + kind + "'");
    expect(migration).toContain("jsonb_object_keys(p_value->'layout'->'widths')");
    expect(migration).toContain("jsonb_object_keys(p_value->'layout'->'alignments')");
  });
  it("rebinds widget checks without rewriting historical snapshots", () => {
    expect(migration).not.toMatch(/update\s+snoozer\.(profiles|published_profiles)/i);
    expect(migration).toContain("Historical V1/V2 drafts and publications are intentionally not rewritten.");
    expect(migration).toContain("validate constraint profiles_widgets_check");
    expect(migration).toContain("validate constraint published_profiles_widgets_check");
  });
  it("does not introduce new interaction tables or subscription mutations", () => {
    expect(migration).not.toMatch(/create\s+table/i);
    expect(migration).not.toMatch(/stripe|checkout|subscription|entitlement/i);
    expect(migration).toContain("set default");
  });
});