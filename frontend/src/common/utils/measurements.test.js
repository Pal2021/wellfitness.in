import test from "node:test";
import assert from "node:assert/strict";
import {
  displayWeight,
  metricWeight,
  heightParts,
  formatWeight,
  formatHeight,
} from "./measurements.js";
import {
  initialPreferences,
  planPayload,
  LOCATION_EQUIPMENT,
} from "../../features/onboarding/planningForm.js";

test("US inputs convert to canonical metric values and round only at the API boundary", () => {
  assert.ok(Math.abs(metricWeight(176.3698097479, "US") - 80) < 0.000001);
  const form = {
    ...initialPreferences(),
    age: 30,
    heightCm: (5 * 12 + 10) * 2.54,
    weightKg: metricWeight(176.37, "US"),
    measurementSystem: "US",
  };
  assert.equal(planPayload(form).heightCm, 178);
  assert.equal(planPayload(form).weightKg, 80);
  assert.equal(planPayload(form).measurementSystem, "US");
  assert.deepEqual(heightParts(177.8), { feet: 5, inches: 10 });
  assert.equal(metricWeight("", "US"), "");
});
test("switching display units does not mutate or drift existing canonical measurements", () => {
  const kg = 80.25;
  for (let i = 0; i < 50; i++)
    assert.ok(
      Math.abs(metricWeight(displayWeight(kg, "US"), "US") - kg) < 1e-10,
    );
  assert.match(formatWeight(80, { unitsWeight: "LB" }), /176.4 lb/);
  assert.equal(formatHeight(177.8, { unitsHeight: "IN" }), "5 ft 10 in");
  assert.equal(
    initialPreferences({ unitsWeight: "LB", unitsHeight: "IN" })
      .measurementSystem,
    "US",
  );
  assert.equal(
    initialPreferences(
      { unitsWeight: "KG", unitsHeight: "CM" },
      { measurementSystem: "US" },
    ).measurementSystem,
    "METRIC",
  );
});
test("equipment selections are limited by location without changing the gym catalog", () => {
  assert.equal(LOCATION_EQUIPMENT.GYM.includes("MACHINE"), true);
  assert.equal(LOCATION_EQUIPMENT.HOME.includes("MACHINE"), false);
  assert.equal(LOCATION_EQUIPMENT.OUTDOOR.includes("BARBELL"), false);
});
