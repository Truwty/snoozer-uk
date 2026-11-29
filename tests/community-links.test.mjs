import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { HELP_CENTRE_URL } from "../workers/community-links.mjs";

test("both community bots and Discord server setup use the single canonical Help Centre URL", async () => {
  assert.equal(HELP_CENTRE_URL, "https://snoozer.uk/help");
  const paths = [
    "workers/yapper-bot/community-bot.mjs",
    "workers/discord-presence/community-bot.mjs",
    "workers/discord-presence/community-panels.mjs",
    "workers/discord-presence/server-setup.mjs",
  ];
  for (const path of paths) {
    const source = await readFile(new URL("../" + path, import.meta.url), "utf8");
    assert.match(source, /import \{ HELP_CENTRE_URL \} from ["']\.\.\/community-links\.mjs["']/);
    assert.doesNotMatch(source, /https:\/\/help\.snoozer\.uk/i, path + " still contains the retired Help Centre URL");
  }
});
