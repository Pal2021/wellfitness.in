import test from "node:test";
import assert from "node:assert/strict";
import { workspaceLinks, isSectionActive } from "../navigation.js";
import { trainingState } from "./trainingState.js";

test("four mobile tabs preserve their existing destinations and order", () => {
  assert.deepEqual(
    workspaceLinks.map(({ label, path }) => [label, path]),
    [
      ["Summary", "/dashboard"],
      ["Workout", "/workout"],
      ["Nutrition", "/diet"],
      ["AI Coach", "/ai-coach"],
    ],
  );
});
test("all training routes belong to the workout section", () => {
  for (const path of [
    "/workout",
    "/workout/log",
    "/workout/history",
    "/exercises",
    "/exercises/squat",
    "/splits",
    "/progress",
  ])
    assert.equal(isSectionActive(path, "/workout"), true, path);
  for (const path of [
    "/profile",
    "/diet",
    "/ai-coach",
    "/workouts",
    "/progressive",
  ])
    assert.equal(isSectionActive(path, "/workout"), false, path);
});
test("weight details stay in Summary", () => {
  assert.equal(isSectionActive('/weight', '/dashboard'), true);
  assert.equal(isSectionActive('/weight', '/workout'), false);
});
test("active workout takes priority over rest day or a completed session", () => {
  assert.equal(
    trainingState({
      active: { id: 1 },
      plan: { isRestDay: true },
      completedToday: true,
    }).label,
    "Resume workout",
  );
});
test("training action reflects completed, rest, unscheduled, and new-user states", () => {
  assert.equal(
    trainingState({ completedToday: true }).path,
    "/workout/history",
  );
  assert.equal(
    trainingState({ plan: { isRestDay: true } }).label,
    "View training plan",
  );
  assert.equal(trainingState({ hasSplit: true }).label, "View training plan");
  assert.equal(trainingState({}).label, "Set up training plan");
  assert.equal(
    trainingState({ plan: { dayId: "day 1" } }).path,
    "/workout/log?splitDayId=day%201",
  );
});
