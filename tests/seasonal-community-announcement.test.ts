import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read=(path:string)=>readFile(new URL("../"+path,import.meta.url),"utf8");

describe("Seasonal campaign community announcement integration",()=>{
 it("creates only AAL2-gated drafts through the existing announcement RPC",async()=>{
  const [actions,page,announcementActions]=await Promise.all([
   read("src/app/owner/seasonal-worlds/actions.ts"),
   read("src/app/owner/seasonal-worlds/page.tsx"),
   read("src/app/owner/announcements/actions.ts"),
  ]);
  expect(actions).toContain("createSeasonalCommunityAnnouncementDraft");
  expect(actions).toContain("ownerAal2Client()");
  expect(actions).toContain('client.rpc("owner_community_announcement_save_draft"');
  expect(actions).toContain('p_category: "events"');
  expect(actions).toContain('p_priority: "normal"');
  expect(page).toContain("Discord and Yapper event announcement");
  expect(page).toContain("It is not sent automatically");
  expect(page).toContain("Save community announcement draft (AAL2)");
  expect(announcementActions).toContain("owner_community_announcement_publish_draft");
  expect(announcementActions).toContain('z.enum(["all", "website", "discord", "yapper"])');
 });
});
