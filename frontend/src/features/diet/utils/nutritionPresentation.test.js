import test from 'node:test';
import assert from 'node:assert/strict';
import { mealDistribution, progressPercent } from './nutritionPresentation.js';

test('nutrition progress clamps presentation without changing consumed values', () => {
  assert.equal(progressPercent(2500, 2000), 100);
  assert.equal(progressPercent(500, null), 0);
  assert.equal(progressPercent(0, 2000), 0);
  assert.equal(progressPercent(1000, 2000), 50);
});
test('meal chart groups actual diary values in meal order', () => {
  const entries = [{ mealType: 'LUNCH', calories: 500 }, { mealType: 'BREAKFAST', calories: 250 }, { mealType: 'LUNCH', calories: 200 }];
  assert.deepEqual(mealDistribution(entries).map(({ label, value }) => [label, value]), [['Breakfast', 250], ['Lunch', 700], ['Dinner', 0], ['Snacks', 0]]);
  assert.equal(mealDistribution(entries.filter((_, index) => index !== 0))[1].value, 200);
});
test('missing macros stay missing and zero macros remain known', () => {
  const values = mealDistribution([{ mealType: 'BREAKFAST', calories: 400, proteinGrams: null }, { mealType: 'BREAKFAST', proteinGrams: 0 }, { mealType: 'LUNCH', proteinGrams: 25.5 }], 'proteinGrams');
  assert.deepEqual(values[0], { label: 'Breakfast', value: 0, count: 2, missing: 1 });
  assert.equal(values[1].value, 25.5);
  assert.ok(mealDistribution([]).every((value) => value.count === 0 && value.value === 0));
});
