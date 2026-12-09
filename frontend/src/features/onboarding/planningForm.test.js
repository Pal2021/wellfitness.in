import test from "node:test";
import assert from "node:assert/strict";
import {
  initialPreferences,
  macroCalories,
  planPayload,
  stepError,
} from "./planningForm.js";
import { getWorkspaceLinks, isSectionActive } from "../../common/navigation.js";

test("existing measurements and changed goals take precedence while other preferences survive", () => {
  const form = initialPreferences(
    { bodyweightKg: 82, heightCm: 180, goal: "GET_STRONGER" },
    {
      age: 30,
      weightKg: 80,
      heightCm: 175,
      goal: "LOSE_WEIGHT",
      sessionMinutes: 60,
    },
  );
  assert.equal(form.weightKg, 82);
  assert.equal(form.goal, "GET_STRONGER");
  assert.equal(form.age, 30);
  assert.equal(form.sessionMinutes, 60);
});
test("optional fields remain omitted and weekday validation catches mismatched days", () => {
  const form = {
    ...initialPreferences(),
    age: 30,
    weightKg: "80.5",
    heightCm: "180",
  };
  assert.equal(planPayload(form).targetWeightKg, null);
  assert.equal(planPayload(form).templateId, null);
  assert.equal(planPayload(form).weightKg, 80.5);
  assert.equal(stepError(3, form), "");
  form.daysPerWeek = 4;
  assert.match(stepError(3, form), /4/);
  assert.equal(
    macroCalories({ proteinGrams: 150, carbsGrams: 240, fatGrams: 60 }),
    2100,
  );
});
test("globally disabled AI replaces only the fourth tab with Progress", () => {
  assert.deepEqual(
    getWorkspaceLinks(false).map((link) => link.path),
    ["/dashboard", "/workout", "/diet", "/progress"],
  );
  assert.equal(getWorkspaceLinks(true)[3].path, "/ai-coach");
  assert.equal(isSectionActive("/progress", "/progress"), true);
});
