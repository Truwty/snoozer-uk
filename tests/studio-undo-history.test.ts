import { describe, expect, it } from "vitest";
import { appendUndoSnapshot } from "../src/lib/studio-undo-history";

describe("Studio undo history grouping", () => {
  it("groups rapid typing within the same field into one undo snapshot", () => {
    const first = appendUndoSnapshot([], "before typing", 0, null, 1_000, "bio");
    const second = appendUndoSnapshot(first.past, "first character", first.lastEditAt, first.lastEditKey, 1_300, "bio");
    const third = appendUndoSnapshot(second.past, "second character", second.lastEditAt, second.lastEditKey, 1_600, "bio");

    expect(first.past).toEqual(["before typing"]);
    expect(second.past).toEqual(["before typing"]);
    expect(third.past).toEqual(["before typing"]);
  });

  it("starts a new group when a different field changes", () => {
    const first = appendUndoSnapshot([], "before typing", 0, null, 1_000, "bio");
    const second = appendUndoSnapshot(first.past, "bio typed", first.lastEditAt, first.lastEditKey, 1_200, "bio");
    const third = appendUndoSnapshot(second.past, "before name", second.lastEditAt, second.lastEditKey, 1_300, "display-name");

    expect(third.past).toEqual(["before typing", "before name"]);
    expect(third.lastEditKey).toBe("display-name");
  });

  it("never groups discrete operations, even when they occur quickly", () => {
    const first = appendUndoSnapshot([], "original", 0, null, 1_000, null);
    const second = appendUndoSnapshot(first.past, "after add link", first.lastEditAt, first.lastEditKey, 1_100, null);

    expect(second.past).toEqual(["original", "after add link"]);
    expect(second.lastEditKey).toBeNull();
    expect(second.lastEditAt).toBe(0);
  });

  it("starts a new undo step after the grouping window", () => {
    const first = appendUndoSnapshot([], "original", 0, null, 1_000, "bio");
    const second = appendUndoSnapshot(first.past, "first edit", first.lastEditAt, first.lastEditKey, 1_800, "bio");

    expect(second.past).toEqual(["original", "first edit"]);
  });

  it("keeps only the most recent thirty snapshots", () => {
    const previous = Array.from({ length: 35 }, (_, index) => index);
    const result = appendUndoSnapshot(previous, 35, 0, null, 10_000, null);

    expect(result.past).toHaveLength(30);
    expect(result.past[0]).toBe(6);
    expect(result.past.at(-1)).toBe(35);
  });

  it("allows a new group to begin after undo resets the edit timestamp", () => {
    const result = appendUndoSnapshot(["original"], "after undo", 0, null, 2_000, "bio");
    expect(result.past).toEqual(["original", "after undo"]);
  });
});
