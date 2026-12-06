import { describe, expect, it } from "vitest";
import { appendUndoSnapshot } from "../src/lib/studio-undo-history";

describe("Studio undo history grouping", () => {
  it("groups rapid typing into one undo snapshot", () => {
    const first = appendUndoSnapshot([], "before typing", 0, 1_000);
    const second = appendUndoSnapshot(first.past, "first character", first.lastEditAt, 1_300);
    const third = appendUndoSnapshot(second.past, "second character", second.lastEditAt, 1_600);

    expect(first.past).toEqual(["before typing"]);
    expect(second.past).toEqual(["before typing"]);
    expect(third.past).toEqual(["before typing"]);
  });

  it("starts a new undo step after the grouping window", () => {
    const first = appendUndoSnapshot([], "original", 0, 1_000);
    const second = appendUndoSnapshot(first.past, "first edit", first.lastEditAt, 1_800);

    expect(second.past).toEqual(["original", "first edit"]);
  });

  it("keeps only the most recent thirty snapshots", () => {
    const previous = Array.from({ length: 35 }, (_, index) => index);
    const result = appendUndoSnapshot(previous, 35, 0, 10_000);

    expect(result.past).toHaveLength(30);
    expect(result.past[0]).toBe(6);
    expect(result.past.at(-1)).toBe(35);
  });

  it("allows a new group to begin after undo resets the edit timestamp", () => {
    const result = appendUndoSnapshot(["original"], "after undo", 0, 2_000);
    expect(result.past).toEqual(["original", "after undo"]);
  });
});
