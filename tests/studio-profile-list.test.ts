import { describe, expect, it } from "vitest";
import { studioProfileList, studioProfileSummary } from "../src/lib/studio-profile-list";

const firstId = "7c13c3b0-47f4-4b87-9e67-3c7dd8c9d7fa";
const secondId = "4a4f8f37-fce2-4d1f-96f9-e2ed80bc1c91";

describe("owner-scoped Studio profile summaries", () => {
  it("accepts the minimal verified-owner profile list shape", () => {
    expect(studioProfileList.parse([
      { id: firstId, username: "alice", published: true },
      { id: secondId, username: "alice-alt", published: false },
    ])).toEqual([
      { id: firstId, username: "alice", published: true },
      { id: secondId, username: "alice-alt", published: false },
    ]);
  });

  it("rejects malformed identifiers, usernames and publication states", () => {
    expect(studioProfileSummary.safeParse({ id: "not-a-uuid", username: "alice", published: true }).success).toBe(false);
    expect(studioProfileSummary.safeParse({ id: firstId, username: "A!", published: true }).success).toBe(false);
    expect(studioProfileSummary.safeParse({ id: firstId, username: "alice", published: "yes" }).success).toBe(false);
  });

  it("rejects unexpected profile fields instead of passing unreviewed data into navigation", () => {
    expect(studioProfileSummary.safeParse({
      id: firstId,
      username: "alice",
      published: true,
      owner_id: "private-owner-data",
    }).success).toBe(false);
  });

  it("accepts an empty list for accounts that have not claimed a profile", () => {
    expect(studioProfileList.parse([])).toEqual([]);
  });
});
