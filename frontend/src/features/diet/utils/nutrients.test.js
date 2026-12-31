import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nutrientsFromOff, scaleNutrients, combineIngredients } from './nutrients.js';

test('OFF normalized mass conversion ignores original label units and preserves unknown/zero', () => {
  const values = nutrientsFromOff({ 'vitamin-b12_100g': 0.0000024, 'vitamin-b12_unit': 'mcg', sodium_100g: 0.4, fiber_100g: 0, calcium_100g: null }, 150, '12345678');
  assert.equal(values.VITAMIN_B12.amount, 3.6);
  assert.equal(values.SODIUM.amount, 600);
  assert.equal(values.FIBER.amount, 0);
  assert.equal(values.CALCIUM, undefined);
  assert.equal(values.VITAMIN_B12.source, 'DATABASE');
  assert.equal(scaleNutrients(values, 2).VITAMIN_B12.amount, 7.2);
});
test('saved quantities retain decimals, provenance and unknown amounts', () => {
  const values = { IRON: { amount: 2.345, unit: 'mg', source: 'AI_ESTIMATED' }, ZINC: { amount: null, unit: 'mg', source: 'UNKNOWN' } };
  assert.equal(scaleNutrients(values, .5).IRON.amount, 1.1725);
  assert.equal(scaleNutrients(values, .5).IRON.source, 'AI_ESTIMATED');
  assert.equal(scaleNutrients(values, .5).ZINC.amount, null);
});
test('ingredient totals do not pretend missing ingredient nutrition is zero', () => {
  const result = combineIngredients([{ nutrients: { IRON: { amount: 1, source: 'DATABASE' }, ZINC: { amount: 2 } } }, { nutrients: { IRON: { amount: 2, source: 'AI_ESTIMATED' } } }]);
  assert.equal(result.IRON.amount, 3); assert.equal(result.IRON.source, 'AI_ESTIMATED'); assert.equal(result.ZINC, undefined);
});
