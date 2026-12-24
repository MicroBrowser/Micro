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

import { children, folderPath, matches, addTags } from "../src/browser/noteOrganization.ts";

test("folders show one level and filter notes within that level", () => {
  const catalog = { folders: { a: { name: "Work", parent: "" }, b: { name: "Plans", parent: "a" } } };
  assert.deepEqual(children(catalog, "").map(([id]) => id), ["a"]);
  assert.deepEqual(children(catalog, "a").map(([id]) => id), ["b"]);
  assert.equal(folderPath(catalog, "b"), "Work / Plans");
  const entry = { folder: "b", status: "Active", tags: addTags([], "Work, #work, Travel") };
  assert.deepEqual(entry.tags, ["Work", "Travel"]);
  assert.equal(matches(entry, "a", "", ""), false);
  assert.equal(matches(entry, "b", "Active", "work"), true);
  assert.equal(matches(entry, "b", "Completed", "work"), false);
  assert.equal(matches(undefined, "", "", ""), true);
});
