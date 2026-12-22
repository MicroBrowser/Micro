import test from "node:test";
import assert from "node:assert/strict";
import { markdown, splitNote, noteLinks, section, nameOf, snippet } from "../src/browser/noteText.ts";

test("Markdown titles, body text and Windows line endings", () => {
  const body = "- [ ] Read\n\n**bold**";
  assert.deepEqual(splitNote(markdown("Plan", body)), { title: "Plan", body });
  assert.deepEqual(splitNote("# One\r\n\r\nTwo"), { title: "One", body: "Two" });
  assert.equal(nameOf("plain text"), "plain text");
  assert.equal(nameOf(""), "Untitled");
});

test("suggestions and backlinks handle escaped Markdown brackets", () => {
  assert.deepEqual(noteLinks("[[Work]] or \\[\\[More work\\]\\]"), ["Work", "More work"]);
  assert.ok(snippet("# Title\n\n" + "x".repeat(500) + "match", "MATCH").includes("match"));
});

test("recency follows local calendar days across month boundaries", () => {
  const now = new Date(2026, 0, 1, 0, 1);
  assert.equal(section(now.getTime(), now), "Today");
  assert.equal(section(new Date(2025, 11, 31, 23).getTime(), now), "Yesterday");
  assert.equal(section(new Date(2025, 11, 28).getTime(), now), "Previous 7 days");
});
