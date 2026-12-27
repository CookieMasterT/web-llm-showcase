import assert from "node:assert/strict";
import test from "node:test";
import { matchPromptSegmentsToMessages } from "../src/utils/promptSegments.js";

const seg = (name, isReplyHeader = false) => ({ name, isReplyHeader });

test("matchPromptSegmentsToMessages attributes a full first-round prefill", () => {
  // messages: [system, user, pendingAssistant], assistantIndex = 2
  const segments = [seg("system"), seg("user"), seg("header", true)];
  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    2,
    segments,
  );
  assert.equal(header.name, "header");
  assert.equal(templateByMessage.get(1).name, "user");
  assert.equal(templateByMessage.get(0).name, "system");
  assert.equal(templateByMessage.size, 2);
});

test("matchPromptSegmentsToMessages attributes a last-round prefill to the newest user turn", () => {
  // messages: [system, user1, assistant1, user2, pendingAssistant], assistantIndex = 4
  const segments = [seg("user2"), seg("header", true)];
  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    4,
    segments,
  );
  assert.equal(header.name, "header");
  assert.equal(templateByMessage.get(3).name, "user2");
  assert.equal(templateByMessage.size, 1);
});

test("matchPromptSegmentsToMessages aligns a full rebuild when the system prompt is empty", () => {
  // No system segment is recorded; messages still include the system message.
  // messages: [system(""), user1, assistant1, user2, pendingAssistant], assistantIndex = 4
  const segments = [
    seg("user1"),
    seg("assistant1"),
    seg("user2"),
    seg("header", true),
  ];
  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    4,
    segments,
  );
  assert.equal(header.name, "header");
  assert.equal(templateByMessage.get(3).name, "user2");
  assert.equal(templateByMessage.get(2).name, "assistant1");
  assert.equal(templateByMessage.get(1).name, "user1");
  assert.equal(templateByMessage.has(0), false);
});

test("matchPromptSegmentsToMessages handles segments without a reply header", () => {
  const segments = [seg("user")];
  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    1,
    segments,
  );
  assert.equal(header, null);
  assert.equal(templateByMessage.get(0).name, "user");
});

test("matchPromptSegmentsToMessages handles empty segments", () => {
  const { header, templateByMessage } = matchPromptSegmentsToMessages(2, []);
  assert.equal(header, null);
  assert.equal(templateByMessage.size, 0);
});

test("matchPromptSegmentsToMessages ignores surplus leading segments", () => {
  // More segments than messages (e.g. a prefix segment): the backward walk
  // simply never reaches the surplus front segments.
  const segments = [seg("prefix"), seg("user"), seg("header", true)];
  const { header, templateByMessage } = matchPromptSegmentsToMessages(
    1,
    segments,
  );
  assert.equal(header.name, "header");
  assert.equal(templateByMessage.get(0).name, "user");
  assert.equal(templateByMessage.size, 1);
});
