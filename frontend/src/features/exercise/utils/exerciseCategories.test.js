import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseCategories, readable } from './exerciseCategories.js';

test('category browsing uses catalog classifications and excludes personal exercises', () => {
  const catalog = [{ name: 'A', muscleGroup: 'CHEST' }, { name: 'B', muscleGroup: 'BACK' }, { name: 'C', muscleGroup: 'CHEST' }, { name: 'Personal', userId: 'user', muscleGroup: 'CUSTOM' }, { name: 'Unclassified' }];
  const result = exerciseCategories(catalog);
  assert.deepEqual(result.map(({ key, exercises }) => [key, exercises.length]), [['BACK', 1], ['CHEST', 2]]);
  assert.equal(catalog.length, 5);
  assert.equal(result[1].exercises[0], catalog[0]);
  assert.equal(readable('PULL_UP_BAR'), 'Pull Up Bar');
});
