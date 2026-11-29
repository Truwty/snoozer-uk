import test from "node:test";
import assert from "node:assert/strict";
import {
  YAPPER_SERVER_LAYOUT, YAPPER_ROLE_LAYOUT, mapYapperRoles, channelPrivacy,
} from "../workers/yapper-bot/layout.mjs";

const id = number => "10000000-0000-4000-8000-" + String(number).padStart(12, "0");

test("the Yapper layout mirrors the full Snoozer structure", () => {
  assert.equal(YAPPER_SERVER_LAYOUT.length, 8);
  assert.equal(YAPPER_SERVER_LAYOUT.reduce((sum, category) => sum + category.channels.length, 0), 42);
  assert.equal(YAPPER_ROLE_LAYOUT.length, 18);
  assert.equal(YAPPER_SERVER_LAYOUT.find(item => item.key === "tickets").channels.length, 0);
  assert.equal(YAPPER_SERVER_LAYOUT.find(item => item.key === "team_hq").channels.length, 8);
});

test("all existing Snoozer roles are mapped by readable role names", () => {
  const definitions = YAPPER_ROLE_LAYOUT.map((role, index) => ({ id: id(index + 1), name: role.name }));
  definitions.push({ id: id(99), name: "Snoozer Bot" });
  const result = mapYapperRoles(definitions);
  assert.deepEqual(result.missing, []);
  assert.equal(Object.keys(result.roleIds).length, 19);
  assert.equal(result.roleIds.admin, id(1));
  assert.equal(result.roleIds.bot, id(99));
});

test("staff and internal channels remain private and restrict posting to mapped roles", () => {
  const roles = Object.fromEntries(YAPPER_ROLE_LAYOUT.map((role, index) => [role.key, id(index + 1)]));
  const botRoles = [id(99)];
  const teamCategory = YAPPER_SERVER_LAYOUT.find(item => item.key === "team_hq");
  const staffChat = teamCategory.channels.find(item => item.key === "staff_chat");
  const internalChannel = YAPPER_SERVER_LAYOUT.find(item => item.key === "internal").channels.find(item => item.key === "bot_logs");
  const team = channelPrivacy(staffChat, roles, botRoles);
  const internal = channelPrivacy(internalChannel, roles, botRoles);
  assert.equal(team.private, true);
  assert.equal(team.read_only, true);
  assert.ok(team.role_ids.includes(roles.moderator));
  assert.ok(team.role_ids.includes(id(99)));
  assert.equal(internal.private, true);
  assert.ok(!internal.role_ids.includes(roles.member));
});

test("community rooms are public while announcement channels are read-only", () => {
  const roles = Object.fromEntries(YAPPER_ROLE_LAYOUT.map((role, index) => [role.key, id(index + 1)]));
  const community = YAPPER_SERVER_LAYOUT.find(item => item.key === "community");
  const general = channelPrivacy(community.channels.find(item => item.key === "general"), roles);
  const announcements = channelPrivacy(YAPPER_SERVER_LAYOUT[0].channels.find(item => item.key === "announcements"), roles);
  assert.equal(general.private, false);
  assert.equal(general.read_only, false);
  assert.equal(announcements.read_only, true);
  assert.ok(announcements.post_role_ids.includes(roles.admin));
});
