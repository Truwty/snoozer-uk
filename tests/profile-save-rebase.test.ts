import { describe, expect, it } from "vitest";
import { rebaseProfileContent } from "../src/lib/profile-save-rebase";

describe("Studio save conflict recovery", () => {
  it("keeps remote-only changes and reapplies non-overlapping local edits", () => {
    const base = { display_name: "Original", bio: "Old bio", theme: "midnight" };
    const local = { ...base, display_name: "Local name" };
    const remote = { ...base, bio: "Remote bio" };

    expect(rebaseProfileContent(base, local, remote)).toEqual({
      content: { display_name: "Local name", bio: "Remote bio", theme: "midnight" },
      conflicts: [],
    });
  });

  it("reports a conflict when both editors changed the same field differently", () => {
    const base = { display_name: "Original", bio: "Old bio" };
    const local = { ...base, bio: "Local bio" };
    const remote = { ...base, bio: "Remote bio" };

    expect(rebaseProfileContent(base, local, remote)).toEqual({
      content: remote,
      conflicts: ["bio"],
    });
  });

  it("does not report a conflict when both editors independently made the same change", () => {
    const base = { display_name: "Original", bio: "Old bio" };
    const local = { ...base, display_name: "Same name" };
    const remote = { ...base, display_name: "Same name", bio: "Remote bio" };

    expect(rebaseProfileContent(base, local, remote)).toEqual({
      content: remote,
      conflicts: [],
    });
  });

  it("compares nested objects and arrays structurally when checking changed fields", () => {
    const base = { appearance: { density: "balanced", colors: { text: "#111111" } }, links: [{ url: "https://old.example" }] };
    const local = { appearance: { density: "airy", colors: { text: "#111111" } }, links: [{ url: "https://old.example" }] };
    const remote = { appearance: { density: "balanced", colors: { text: "#111111" } }, links: [{ url: "https://new.example" }] };

    expect(rebaseProfileContent(base, local, remote)).toEqual({
      content: { appearance: local.appearance, links: remote.links },
      conflicts: [],
    });
  });
});
