import test from "node:test";
import assert from "node:assert/strict";
import { dueSummary, newTask, selectTasks, taskLink } from "../src/browser/tasks.ts";

const day = "2026-12-20";

test("Today includes overdue tasks while the footer counts both separately", () => {
  const today = newTask("Today", null, day);
  const late = newTask("Late", null, "2026-12-19");
  const future = newTask("Future", null, "2026-12-21");
  const done = { ...newTask("Done", null, day), status: "done" };
  const trash = { ...newTask("Trash", null, day), trashed: true };
  const tasks = [today, late, future, done, trash];
  assert.deepEqual(dueSummary(tasks, day), { today: 1, overdue: 1 });
  assert.deepEqual(selectTasks(tasks, "today", day, null, ""), [late, today]);
  assert.deepEqual(selectTasks(tasks, "upcoming", day, null, ""), [future]);
  assert.deepEqual(selectTasks(tasks, "completed", day, null, ""), [done]);
  assert.deepEqual(selectTasks(tasks, "trash", day, null, ""), [trash]);
});

test("search finds tasks across lists and excludes trash", () => {
  const task = { ...newTask("Write copy", "project"), subtasks: [{ id: "sub", title: "Outline", done: false }] };
  const trash = { ...newTask("Discarded Outline"), trashed: true };
  assert.deepEqual(selectTasks([task, trash], "inbox", day, null, "OUTLINE"), [task]);
  assert.deepEqual(selectTasks([task, trash], "all", day, "project", ""), [task]);
});

test("task links are ordinary web addresses", () => {
  assert.equal(taskLink("https://example.org"), "https://example.org/");
  assert.equal(taskLink("javascript:alert(1)"), "");
  assert.equal(taskLink("https://a:b@example.org"), "");
  assert.equal(taskLink("micro://settings"), "");
});

test("blocked tasks remain due and surface before other unfinished work", () => {
  const waiting = { ...newTask("Await review", null, day), status: "blocked" };
  const next = newTask("Publish", null, day);
  const tasks = [next, waiting];
  assert.deepEqual(selectTasks(tasks, "today", day, null, ""), [waiting, next]);
  assert.deepEqual(dueSummary(tasks, day), { today: 2, overdue: 0 });
  assert.deepEqual(selectTasks(tasks, "completed", day, null, ""), []);
  waiting.status = "doing";
  assert.equal(selectTasks(tasks, "inbox", day, null, "").length, 2);
});
