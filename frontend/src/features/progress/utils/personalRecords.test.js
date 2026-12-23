import test from 'node:test';
import assert from 'node:assert/strict';
import { recordPresentation } from './personalRecords.js';

test('undated historical records never become Unix epoch dates', () => {
  for (const achievedAt of [null, undefined, '', 'invalid']) {
    const result = recordPresentation({ achievedAt, source: 'HISTORICAL', weightConvention: 'BARBELL_PLATES_ONLY' });
    assert.equal(result.dateLabel, 'Date unknown');
    assert.equal(result.dateTime, undefined);
    assert.equal(result.historical, true);
    assert.match(result.conventionLabel, /bar excluded/);
  }
});
test('live dates and historical bodyweight/convention metadata remain distinct', () => {
  assert.equal(recordPresentation({ achievedAt: '2026-01-20T10:00:00' }).dateTime, '2026-01-20T10:00:00');
  assert.equal(recordPresentation({ achievedAt: '2026-01-20T10:00:00' }).historical, false);
  const bodyweight = recordPresentation({ bodyweight: true, weightConvention: 'BODYWEIGHT', source: 'HISTORICAL' });
  assert.equal(bodyweight.bodyweight, true);
  assert.equal(bodyweight.conventionLabel, 'Bodyweight');
  assert.equal(recordPresentation({ weightConvention: 'DUMBBELL_PER_HAND' }).conventionLabel, 'Per hand');
});
