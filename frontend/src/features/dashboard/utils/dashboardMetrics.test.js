import test from "node:test";
import assert from "node:assert/strict";
import { progressFor, trainingGoal, normalizeSummaryLayout, moveSummaryCard, optionalSummaryCards, workoutPresentation } from "./dashboardMetrics.js";
import { orderWeekdays } from "../../../common/utils/weekdayOrder.js";

test("ring progress clamps at 100 percent but retains over-target intake", () => {
  assert.deepEqual(progressFor(2400, 2000), { value: 2400, target: 2000, ratio: 1, overTarget: true });
  assert.equal(progressFor(0, 2000).ratio, 0);
});

test("missing targets and unavailable values do not become zero goals", () => {
  assert.deepEqual(progressFor(300, null), { value: 300, target: null, ratio: 0, overTarget: false });
  assert.equal(progressFor(null, 100).value, null);
  assert.equal(progressFor(10, 0).target, null);
});

test("training ring uses a scheduled workout, not an invented duration goal", () => {
  const today = new Date("2026-12-22T12:00:00");
  const sessions = [{ status: "COMPLETED", endTime: "2026-12-22T10:00:00" }];
  assert.deepEqual(trainingGoal({ isRestDay: false }, sessions, today), { value: 1, target: 1, completed: true });
  assert.equal(trainingGoal({ isRestDay: true }, sessions, today).target, null);
  assert.equal(trainingGoal(null, [], today).target, null);
});

test("saved Summary layout is scoped, normalized, and keyboard reorderable", () => {
  assert.deepEqual(normalizeSummaryLayout(null).map(({ id }) => id), optionalSummaryCards);
  const saved = normalizeSummaryLayout([{ id: "recent", visible: false }, { id: "unknown" }, { id: "recent" }]);
  assert.equal(saved[0].id, "recent");
  assert.equal(saved[0].visible, false);
  assert.equal(saved.length, optionalSummaryCards.length);
  assert.equal(moveSummaryCard(saved, "recent", 1)[1].id, "recent");
  assert.equal(moveSummaryCard(saved, "recent", -1), saved);
  const withHiddenCoach = normalizeSummaryLayout([{ id: "coach" }, { id: "nutrition" }, { id: "weekly" }]);
  assert.equal(moveSummaryCard(withHiddenCoach, "nutrition", 1, ["nutrition", "weekly"])[2].id, "nutrition");
});

test("empty plans offer setup while active and empty-session workflows survive", () => {
  const empty = { plan: { exercises: [] }, action: { path: "/workout/log?splitDayId=day", label: "Start workout" } };
  assert.equal(workoutPresentation(empty).path, "/splits");
  assert.equal(empty.action.path, "/workout/log?splitDayId=day");
  assert.equal(workoutPresentation({ ...empty, active: { id: 1 } }).path, empty.action.path);
});

test("calendar presentation orders weekdays without mutating the plan", () => {
  const days = [{ dayOfWeek: "SUN" }, { dayOfWeek: "TUE" }, { dayOfWeek: "MON" }];
  assert.deepEqual(orderWeekdays(days).map((day) => day.dayOfWeek), ["MON", "TUE", "SUN"]);
  assert.equal(days[0].dayOfWeek, "SUN");
});
