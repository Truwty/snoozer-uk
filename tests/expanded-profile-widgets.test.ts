import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultProfileWidgets } from "../src/lib/profile-widgets";

const editor = readFileSync(new URL("../src/components/expanded-profile-widgets-editor.tsx", import.meta.url), "utf8");
const renderer = readFileSync(new URL("../src/components/interactive-profile-widgets.tsx", import.meta.url), "utf8");
const components = readFileSync(new URL("../src/components/expanded-profile-widgets.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/styles.css", import.meta.url), "utf8");

describe("Expanded Interactive Widgets 2.0", () => {
  it("includes all four new editor modules and their item limits", () => {
    for (const label of ["Events & Schedule", "Project Progress", "Milestone Timeline", "Team & Credits"]) expect(editor).toContain(label);
    expect(editor).toContain("value.events.items.length >= 8");
    expect(editor).toContain("value.progress.items.length >= 4");
    expect(editor).toContain("value.timeline.items.length >= 12");
    expect(editor).toContain("value.team.items.length >= 6");
  });
  it("provides five presets, drag ordering and accessible alternatives", () => {
    for (const preset of ["stacked", "split", "grid", "editorial", "compact"]) expect(editor).toContain("value=\"" + preset + "\"");
    expect(editor).toContain("onDragStart"); expect(editor).toContain("onDrop");
    expect(editor).toContain(">Up</button>"); expect(editor).toContain(">Down</button>");
    expect(defaultProfileWidgets.order).toHaveLength(12);
  });
  it("renders the new widget types with responsive layout styles", () => {
    for (const kind of ["events", "progress", "timeline"]) expect(renderer).toContain("kind === \"" + kind + "\"");
    expect(renderer).toContain("<TeamCreditsWidget key={kind}");
    for (const name of ["EventsScheduleWidget", "ProjectProgressWidget", "MilestoneTimelineWidget", "TeamCreditsWidget"]) expect(components).toContain("export function " + name);
    expect(renderer).toContain("data-layout-preset={widgets.layout.preset}");
    expect(styles).toContain(".profile-widgets-v3"); expect(styles).toContain("@media (max-width:700px)");
  });
});