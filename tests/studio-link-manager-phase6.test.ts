import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const editor = readFileSync(new URL("../src/components/editor.tsx", import.meta.url), "utf8");
const compactEditor = editor.replace(/\\s+/g, " ");
const layout = readFileSync(new URL("../src/app/studio/layout.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/studio/studio-links-phase6.css", import.meta.url), "utf8");

describe("Studio 2.0 Phase 6 Link Manager", () => {
  it("summarises link visibility and capacity from the existing draft", () => {
    expect(editor).toContain('const visibleLinkCount = content.links.filter((item) => item.hidden !== true).length;');
    expect(editor).toContain('const hiddenLinkCount = content.links.length - visibleLinkCount;');
    expect(editor).toContain('const remainingLinkSlots = Math.max(0, linkLimit - content.links.length);');
    expect(editor).toContain('aria-label="Link summary"');
    expect(editor).toContain('Based on your current plan');
    expect(editor).toContain('Over your current plan limit');
  });

  it("searches by label, URL and detected provider while retaining original array indices", () => {
    expect(editor).toContain('const filteredLinks = content.links.map((item, index) => ({ item, index })).filter(({ item }) => {');
    expect(editor).toContain('[item.label, item.url, socialProviderForUrl(item.url)?.label ?? ""]');
    expect(editor).toContain('aria-label="Search existing links"');
    expect(editor).toContain('filteredLinks.map(({ item, index })');
    expect(editor).toContain('data-reorder-index={index}');
  });

  it("filters visible and hidden links without changing their saved visibility state", () => {
    expect(editor).toContain('useState<"all" | "visible" | "hidden">("all")');
    expect(editor).toContain('role="group" aria-label="Filter links by visibility"');
    expect(editor).toContain('aria-pressed={linkVisibility === "all"}');
    expect(editor).toContain('aria-pressed={linkVisibility === "visible"}');
    expect(editor).toContain('aria-pressed={linkVisibility === "hidden"}');
    expect(editor).toContain('checked={!item.hidden}');
    expect(editor).toContain('hidden: !event.target.checked');
  });

  it("prevents partial filtered results from changing the full link order", () => {
    expect(editor).toContain('const linkFiltersActive = linkVisibility !== "all" || linkSearchNeedle.length > 0;');
    expect(editor).toContain('!linkFiltersActive && <span className="reorder-handle"');
    expect(editor).toContain('disabled={linkFiltersActive || index === 0}');
    expect(editor).toContain('disabled={linkFiltersActive || index === content.links.length - 1}');
    expect(editor).toContain('Clear search and filters to reorder the complete list.');
    expect(editor).toContain('setLinkSearch(""); setLinkVisibility("all");');
  });

  it("clears active filters before every add-link entry point", () => {
    expect(compactEditor).toContain('const newLink = { label, url: parsed.href, hidden: false, mode: customSocialMode,');
    expect(compactEditor).toContain('setLinkSearch(""); setLinkVisibility("all"); if (uploadedId)');
    expect(compactEditor).toContain('const index = content.links.length; setLinkSearch(""); setLinkVisibility("all"); set("links",');
    expect(compactEditor).toContain('setLinkSearch(""); setLinkVisibility("all"); set("links", [...content.links, { label: "New link"');
    expect(compactEditor).toContain('onAddTrack={(track, revisionOverride) => { let limitReached = false; setLinkSearch("");');
    expect(compactEditor).toContain('onClick={() => { setLinkSearch(""); setLinkVisibility("all"); set("links",');
  });
    it("keeps the existing editor save, quota, custom URL and reorder mechanisms", () => {
    expect(editor).toContain("useDraftEditor(draft)");
    expect(editor).toContain("function move(from: number, to: number)");
    expect(editor).toContain("usePointerReorder(content.links, move)");
    expect(editor).toContain("async function addCustomUrl()");
    expect(editor).toContain("function addSocialProvider(provider: SocialProvider)");
    expect(editor).toContain("content.links.length >= linkLimit");
    expect(editor).toContain("set(\"links\", reordered)");
  });

  it("loads responsive Phase 6 styling after the Phase 5 template layer", () => {
    expect(layout.indexOf('import "./studio-links-phase6.css"'))
      .toBeGreaterThan(layout.indexOf('import "./studio-templates-phase5.css"'));
    expect(styles).toContain(".studio-link-manager-summary");
    expect(styles).toContain(".studio-link-manager-toolbar");
    expect(styles).toContain(".studio-link-visibility-filters");
    expect(styles).toContain("@media (max-width: 760px)");
    expect(styles).toContain("@media (max-width: 480px)");
    expect(styles).toContain(":focus-visible");
  });
});
