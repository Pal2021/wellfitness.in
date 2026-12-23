import test from "node:test";
import assert from "node:assert/strict";
import {
  initialPreferences,
  macroCalories,
  planPayload,
  stepError,
  nutritionAutofill,
  missingNutritionInputs,
  nutritionUnavailableMessage,
  EXPERIENCE_GUIDANCE,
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
test("automatic nutrition is server-derived and never replaces manual overrides", () => {
  const calculated = {
    calories: 2100,
    proteinGrams: 150,
    carbsGrams: 240,
    fatGrams: 60,
  };
  assert.deepEqual(
    nutritionAutofill({ nutrition: calculated }, null, false),
    calculated,
  );
  assert.equal(nutritionAutofill({ nutrition: calculated }, null, true), null);
  assert.deepEqual(
    nutritionAutofill({ nutrition: null }, calculated, false),
    calculated,
  );
  assert.equal(
    nutritionAutofill({ nutrition: null }, null, false).calories,
    "",
  );
});
test("missing estimates explain skipped inputs and manual setup without fabricating values", () => {
  const preview = { nutrition: null, assessment: { eligible: true } };
  const form = {
    mode: "SMART",
    specialContext: "NONE_REPORTED",
    metabolicSex: "UNSPECIFIED",
  };
  assert.match(nutritionUnavailableMessage(form, preview), /equation input/);
  assert.match(
    nutritionUnavailableMessage(
      { ...form, specialContext: "UNSPECIFIED" },
      preview,
    ),
    /health screening/,
  );
  assert.match(
    nutritionUnavailableMessage({ ...form, metabolicSex: "MALE" }, preview),
    /supported range/,
  );
  assert.match(
    nutritionUnavailableMessage({ ...form, mode: "MANUAL" }, preview),
    /own targets/,
  );
  assert.ok(EXPERIENCE_GUIDANCE.BEGINNER.frequency.includes("2–3"));
  assert.ok(EXPERIENCE_GUIDANCE.INTERMEDIATE.preference.includes("gradually"));
  assert.ok(EXPERIENCE_GUIDANCE.ADVANCED.frequency.includes("recovery"));
});
test("automatic plans request missing calculation answers without assuming them", () => {
  for (const mode of ["SMART", "AI_ENHANCED"]) {
    const form = { ...initialPreferences(), mode };
    assert.deepEqual(missingNutritionInputs(form), ["specialContext", "metabolicSex"]);
    assert.deepEqual(missingNutritionInputs({ ...form, metabolicSex: "FEMALE" }), ["specialContext"]);
    assert.deepEqual(missingNutritionInputs({ ...form, specialContext: "NONE_REPORTED" }), ["metabolicSex"]);
    assert.deepEqual(missingNutritionInputs({ ...form, specialContext: "NONE_REPORTED", metabolicSex: "MALE" }), []);
    // An equation answer cannot make a specialist-guidance case eligible.
    assert.deepEqual(missingNutritionInputs({ ...form, specialContext: "MEDICAL_GUIDANCE" }), []);
    assert.deepEqual(missingNutritionInputs({ ...form, specialContext: "PREGNANT_OR_BREASTFEEDING" }), []);
  }
  assert.deepEqual(missingNutritionInputs(initialPreferences({}, { mode: "MANUAL" })), []);
});
