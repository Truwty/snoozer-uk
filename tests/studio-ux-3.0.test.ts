import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appendUndoSnapshot } from "../src/lib/studio-undo-history";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const migration = read("../supabase/migrations/20261206192000_profile_onboarding_progress.sql");
const assistant = read("../src/components/studio-setup-assistant.tsx");
const action = read("../src/app/studio/onboarding-actions.ts");
const studio = read("../src/app/studio/page.tsx");
const editor = read("../src/components/editor.tsx");
const hook = read("../src/components/use-draft-editor.ts");

describe("Studio UX 3.0 integration boundaries", () => {
  it("persists onboarding per owner and profile with database-side ownership checks", () => {
    expect(migration).toContain("create table snoozer.profile_onboarding_progress");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("references snoozer.profiles(owner_id, id)");
    expect(migration).toContain("v_owner uuid := auth.uid()");
    expect(migration).toContain("p.owner_id = v_owner");
    expect(migration).toContain("revoke execute on function snoozer.get_my_profile_onboarding");
    expect(migration).toContain("revoke execute on function snoozer.update_my_profile_onboarding");
    expect(migration).toContain("create or replace function public.get_my_profile_onboarding");
    expect(migration).toContain("grant execute on function public.update_my_profile_onboarding");
    expect(migration).toContain("p_current_step not between 0 and 4");
  });

  it("does not create onboarding records for established profiles without saved progress", () => {
    expect(studio).toContain("p_initialise: draft.published_revision === null && draft.revision <= 1");
    expect(studio).toContain("onboardingProgress && <StudioSetupAssistant");
  });

  it("keeps onboarding as a guide around the existing editor and requires explicit publishing", () => {
    expect(assistant).toContain("updateMyProfileOnboardingProgress");
    expect(assistant).toContain("Pause for now");
    expect(assistant).toContain("Resume setup");
    expect(assistant).toContain("Publishing is always your choice");
    expect(assistant).not.toContain("publishMyProfile");
    expect(action).toContain('client.rpc("update_my_profile_onboarding"');
    expect(action).toContain("requireAccount()");
  });

  it("offers the complete theme catalogue and a 4-size device preview", () => {
    expect(editor).toContain("Browse all {studioTemplates.length} designs");
    expect(editor).toContain('href={"/studio/templates?profile="');
    expect(editor).toContain('<option value="tablet">Tablet · 768 px</option>');
    expect(editor).toContain('<option value="phone">Mobile · 375 px</option>');
    expect(editor).toContain('<option value="narrow">Small mobile · 320 px</option>');
  });

  it("groups only consecutive typing in the same field while preserving discrete edits", () => {
    const first = appendUndoSnapshot([], "before", 0, null, 1_000, "display-name");
    const second = appendUndoSnapshot(first.past, "a", first.lastEditAt, first.lastEditKey, 1_300, "display-name");
    const third = appendUndoSnapshot(second.past, "ab", second.lastEditAt, second.lastEditKey, 1_600, "display-name");
    const fourth = appendUndoSnapshot(third.past, "name typed", third.lastEditAt, third.lastEditKey, 1_700, null);

    expect(second.past).toEqual(["before"]);
    expect(third.past).toEqual(["before"]);
    expect(fourth.past).toEqual(["before", "name typed"]);
    expect(hook).toContain("lastSavedAt");
    expect(hook).toContain("appendUndoSnapshot");
    expect(editor).toContain("Live · Up to date");
    expect(editor).toContain("Offline · Draft only");
    expect(editor).toContain("Last saved at");
  });
  it("keeps autosave separate from publishing and keeps save-conflict recovery", () => {
    expect(hook).toContain('commit("draft")');
    expect(hook).toContain("The draft changed again while saving");
    expect(editor).toContain('value="publish">Publish page</button>');
  });

  it("keeps onboarding progress free of billing or plan mutations", () => {
    expect(migration.toLowerCase()).not.toContain("stripe");
    expect(migration.toLowerCase()).not.toContain("plan_versions");
    expect(action).not.toContain("stripe");
    expect(action).not.toContain("billing");
  });
});
