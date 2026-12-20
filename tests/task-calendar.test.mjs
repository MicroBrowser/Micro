import test from "node:test";
import assert from "node:assert/strict";
import { shiftDay, parseClock } from "../src/browser/taskCalendar.ts";
import { newTask, selectTasks } from "../src/browser/tasks.ts";

test("calendar navigation handles short months, leap days and year changes", () => {
  assert.equal(shiftDay("2024-01-31", 0, 1), "2024-02-29");
  assert.equal(shiftDay("2025-03-31", 0, -1), "2025-02-28");
  assert.equal(shiftDay("2025-12-31", 1), "2026-01-01");
  assert.equal(shiftDay("2026-03-07", 7), "2026-03-14");
});

test("due times normalize to a local 24 hour clock", () => {
  assert.equal(parseClock("2:30 PM"), "14:30");
  assert.equal(parseClock("12 am"), "00:00");
  assert.equal(parseClock("12pm"), "12:00");
  assert.equal(parseClock("0930"), "09:30");
  for (const invalid of ["24:00", "23:60", "0 pm", "13 am", "noon"]) {
    assert.equal(parseClock(invalid), null);
  }
});

test("timed tasks sort within a day before tasks without a time", () => {
  const today = "2026-12-21";
  const day = newTask("Any time", null, today);
  const noon = { ...day, time: "12:00" };
  const morning = { ...day, time: "08:00" };
  assert.deepEqual(selectTasks([noon, day, morning], "today", today, null, ""), [morning, noon, day]);
});
