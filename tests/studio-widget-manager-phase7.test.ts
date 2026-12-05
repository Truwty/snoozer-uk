import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const widgets = readFileSync(new URL("../src/components/profile-widgets-editor.tsx", import.meta.url), "utf8");
const moderation = readFileSync(new URL("../src/app/studio/widgets/guestbook/page.tsx", import.meta.url), "utf8");
const actions = readFileSync(new URL("../src/app/studio/widgets/guestbook/actions.ts", import.meta.url), "utf8");
const publicWidgets = readFileSync(new URL("../src/components/interactive-profile-widgets.tsx", import.meta.url), "utf8");
const profileCard = readFileSync(new URL("../src/components/profile-card.tsx", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/studio/layout.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/studio/studio-widgets-phase7.css", import.meta.url), "utf8");

describe("Studio 2.0 Phase 7 Widget Manager", () => {
  it("provides accessible, keyboard-operated tabs for the four existing widgets", () => {
    expect(widgets).toContain('role="tablist" aria-label="Widget configuration"');
    expect(widgets).toContain('id={`studio-widget-tab-${kind}`} type="button" role="tab"');
    expect(widgets).toContain('aria-controls={`studio-widget-panel-${kind}`}');
    expect(widgets).toContain('hidden={activeWidget !== "guestbook"}');
    expect(widgets).toContain('hidden={activeWidget !== "testimonials"}');
    expect(widgets).toContain('hidden={activeWidget !== "poll"}');
    expect(widgets).toContain('hidden={activeWidget !== "faq"}');
    expect(widgets).toContain('fieldset disabled={activeWidget !== "guestbook"}');
    expect(widgets).toContain('fieldset disabled={activeWidget !== "testimonials"}');
    expect(widgets).toContain('fieldset disabled={activeWidget !== "poll"}');
    expect(widgets).toContain('fieldset disabled={activeWidget !== "faq"}');
    for (const kind of ["guestbook", "testimonials", "poll", "faq"]) {
      expect(widgets).toContain('id="studio-widget-panel-' + kind + '"');
      expect(widgets).toContain('aria-labelledby="studio-widget-tab-' + kind + '"');
    }
    expect(widgets).toContain('event.key === "ArrowRight"');
    expect(widgets).toContain('event.key === "ArrowLeft"');
    expect(widgets).toContain('event.key === "Home"');
    expect(widgets).toContain('event.key === "End"');
    expect(widgets).toContain('tabIndex={activeWidget === kind ? 0 : -1}');
  });

  it("exposes all eight widget editors and preserves the keyboard tab contract", () => {
    for (const kind of ["tabs", "updates", "availability", "reactions"]) {
      expect(widgets).toContain('id="studio-widget-panel-' + kind + '"');
      expect(widgets).toContain('aria-labelledby="studio-widget-tab-' + kind + '"');
      expect(widgets).toContain('hidden={activeWidget !== "' + kind + '"}');
    }
    expect(widgets).toContain("function updateTabs(");
    expect(widgets).toContain("function updateUpdates(");
    expect(widgets).toContain("function updateAvailability(");
    expect(widgets).toContain("function updateReactions(");
    expect(widgets).toContain("function moveTab(");
    expect(widgets).toContain("function moveUpdate(");
  });
  it("summarises widget readiness and item capacity without inventing public availability", () => {
    expect(widgets).toContain('function readiness(kind: ProfileWidgetKind)');
    expect(widgets).toContain('state: !value.testimonials.enabled ? "off" : ready ? "ready" : "incomplete"');
    expect(widgets).toContain('state: !value.poll.enabled ? "off" : ready ? "ready" : "incomplete"');
    expect(widgets).toContain('state: !value.faq.enabled ? "off" : ready ? "ready" : "incomplete"');
    expect(widgets).toContain('count: items.length + "/6 testimonials"');
    expect(widgets).toContain('count: value.poll.options.length + "/6 choices"');
    expect(widgets).toContain('count: items.length + "/10 questions"');
    expect(widgets).toContain("The Guestbook is hidden while the public profile is at its click-to-enter screen.");
    expect(profileCard).toContain("hideGuestbook={entryExperience && !entered}");
    expect(publicWidgets).toContain("<GuestbookWidget");
    expect(profileCard).toContain("else if (item.type === \"widget\") child = renderWidgets(item.kind)");
    expect(profileCard).toContain("entryExperience && !entered ? null : visibleLayoutIndices.map((layoutIndex, visibleIndex) =>");
    expect(profileCard).toContain('entryExperience && layout.items[layoutIndex]?.type === "links"');
    expect(profileCard).toContain('className="profile-identity-linkbar">{renderLinks()}</div>');
    expect(profileCard).toContain("renderItem(layout.items[layoutIndex], visibleIndex, visibleLayoutIndices.length)");
  });

  it("preserves the existing widget content, poll identity and display ordering contracts", () => {
    expect(widgets).toContain("function updateGuestbook(");
    expect(widgets).toContain("function updateTestimonials(");
    expect(widgets).toContain("function updateFaq(");
    expect(widgets).toContain("function updatePoll(patch: Partial<ProfileWidgets[\"poll\"]>, resetVotes = false)");
    expect(widgets).toContain("...(resetVotes ? { id: newId() } : {})");
    expect(widgets).toContain("function moveWidget(index: number, direction: -1 | 1)");
    expect(widgets).toContain("onChange({ ...value, order: next })");
    expect(widgets).toContain("value.testimonials.items.length >= 6");
    expect(widgets).toContain("value.poll.options.length >= 6");
    expect(widgets).toContain("value.faq.items.length >= 10");
    expect(widgets).toContain("value.guestbook.submissionsOpen");
  });

  it("filters the owner queue by status and sender/message within the latest 100 entries", () => {
    expect(moderation).toContain('client.rpc("owner_guestbook_queue", { p_profile: draft.profile_id, p_limit: 100 })');
    expect(moderation).toContain('const filter = ["pending", "approved", "rejected"].includes(requestedFilter) ? requestedFilter : "all";');
    expect(moderation).toContain('const query = one(params.q).trim().slice(0, 80);');
    expect(moderation).toContain('(entry.displayName + " " + entry.message).toLocaleLowerCase("en-GB").includes(needle)');
    expect(moderation).toContain('name="filter" defaultValue={filter}');
    expect(moderation).toContain('name="q" maxLength={80} defaultValue={query}');
    expect(moderation).toContain('Latest 100 maximum');
    expect(moderation).toContain('role="alert">The Guestbook queue is unavailable.');
    expect(moderation).toContain('No messages match these filters');
  });

  it("keeps the existing owner moderation server actions and profile context", () => {
    expect(moderation).toContain("action={moderateGuestbookEntry}");
    expect(moderation).toContain("action={deleteGuestbookEntry}");
    expect(moderation).toContain('name="profile" value={draft.profile_id}');
    expect(moderation).toContain('studioHref("/studio/widgets", draft.profile_id)');
    expect(moderation).toContain("studioHref(\"/studio/builder\", draft.profile_id)");
    expect(actions).toContain('client.rpc("moderate_guestbook_entry"');
    expect(actions).toContain('client.rpc("delete_guestbook_entry"');
  });

  it("loads responsive, reduced-motion styling after the Phase 6 layer", () => {
    expect(layout.indexOf('import "./studio-widgets-phase7.css"'))
      .toBeGreaterThan(layout.indexOf('import "./studio-links-phase6.css"'));
    expect(styles).toContain(".studio-widget-manager-tabs");
    expect(styles).toContain(".studio-widget-order-card");
    expect(styles).toContain(".studio-widget-notice");
    expect(styles).toContain(".studio-guestbook-filters");
    expect(styles).toContain(".studio-guestbook-stats");
    expect(styles).toContain("@media (max-width: 760px)");
    expect(styles).toContain("@media (max-width: 540px)");
    expect(styles).toContain("prefers-reduced-motion: reduce");
  });
});
