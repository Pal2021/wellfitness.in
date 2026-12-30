import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustRestDeadline, advanceElapsedClock, canFinishSession, createElapsedClock, elapsedSeconds, formatClock, matchesSavedSet, remainingSeconds, trainingVolume, validateSetDraft } from './sessionMetrics.js';
import { displayWeight, metricWeight } from '../../../common/utils/measurements.js';

test('elapsed time uses timestamps across background gaps and freezes at completion', () => {
  const start = '2026-12-23T08:00:00Z';
  assert.equal(elapsedSeconds(start, Date.parse('2026-12-23T08:14:28Z')), 868);
  assert.equal(elapsedSeconds(start, Date.parse('2026-12-23T09:01:02Z')), 3662);
  assert.equal(elapsedSeconds(start, 0, '2026-12-23T08:31:10Z'), 1870);
  assert.equal(elapsedSeconds(null), 0);
  assert.equal(elapsedSeconds('invalid'), 0);
  assert.equal(elapsedSeconds(start, 0), 0);
  assert.equal(formatClock(3662), '1:01:02');
  assert.equal(formatClock(868), '14:28');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(9), '00:09');
  assert.equal(formatClock(60), '01:00');
});

test('elapsed clock includes phone-lock gaps without any interval callbacks', () => {
  const receivedAt = Date.parse('2026-12-31T08:00:00Z');
  const clock = createElapsedClock({ elapsedSeconds: 0, status: 'ACTIVE' }, receivedAt);
  assert.equal(advanceElapsedClock(clock, receivedAt), 0);
  assert.equal(advanceElapsedClock(clock, receivedAt + 2 * 60 * 60 * 1000), 7200);
  assert.equal(advanceElapsedClock(clock, receivedAt + 4 * 60 * 60 * 1000), 10800);
  const resumed = createElapsedClock({ elapsedSeconds: 7200, status: 'ACTIVE' }, receivedAt);
  assert.equal(advanceElapsedClock(resumed, receivedAt + 5000), 7205);
});

test('missing elapsed values fall back to timestamps; completed clocks stay frozen', () => {
  const startTime = '2026-12-31T08:00:00Z';
  const receivedAt = Date.parse('2026-12-31T10:00:00Z');
  for (const elapsed of [null, undefined, '', -1, 'invalid']) {
    assert.equal(advanceElapsedClock(createElapsedClock({ startTime, elapsedSeconds: elapsed }, receivedAt), receivedAt), 7200);
  }
  const completed = createElapsedClock({ startTime, endTime: '2026-12-31T09:30:00Z', status: 'COMPLETED' }, receivedAt);
  assert.equal(advanceElapsedClock(completed, receivedAt + 100000), 5400);
  assert.equal(advanceElapsedClock(null, receivedAt), 0);
});

test('rest uses an absolute deadline, clamps completion and adjusts by 15 seconds', () => {
  const now = 100000;
  assert.equal(remainingSeconds(now + 105000, now), 105);
  assert.equal(remainingSeconds(now + 105000, now + 95000), 10);
  assert.equal(remainingSeconds(now + 105000, now + 200000), 0);
  assert.equal(remainingSeconds(null, now), 0);
  assert.equal(remainingSeconds('bad', now), 0);
  assert.equal(adjustRestDeadline(now + 10000, 15, now), now + 25000);
  assert.equal(adjustRestDeadline(now + 10000, -15, now), now);
});

test('volume retains completed-set weight times repetitions in canonical kg', () => {
  const sets = [{ weightKg: '30.5', reps: 10, completed: true }, { weightKg: 20, reps: 8, completed: true }, { weightKg: 100, reps: 20, completed: false }];
  assert.equal(trainingVolume(sets), 465);
  assert.equal(trainingVolume([]), 0);
  assert.equal(metricWeight(displayWeight(30.5, 'US'), 'US').toFixed(2), '30.50');
});

test('set validation keeps zero-weight sets, positive whole reps and optional RPE', () => {
  assert.deepEqual(validateSetDraft('0', '10', ''), { weight: 0, reps: 10, rpe: null });
  assert.deepEqual(validateSetDraft('27.5', '8', '9'), { weight: 27.5, reps: 8, rpe: 9 });
  for (const values of [['', '10'], [' ', '10'], ['-1', '10'], ['Infinity', '10'], ['30', '0'], ['30', '1.5'], ['30', '10', '11'], ['30', '10', '0'], ['30', '10', '1.5']]) assert.ok(validateSetDraft(...values).error);
});

test('finish guard rejects missing, completed and pending sessions', () => {
  assert.equal(canFinishSession({ id: 'session', status: 'ACTIVE' }, false), true);
  assert.equal(canFinishSession({ id: 'session', status: 'ACTIVE' }, true), false);
  assert.equal(canFinishSession({ id: 'session', status: 'COMPLETED' }, false), false);
  assert.equal(canFinishSession(null, false), false);
});

test('lost-response recovery acknowledges only the same saved payload', () => {
  const request = { exerciseId: 'press', setNumber: 3, weightKg: 30.5, reps: 10, rpe: null };
  const saved = { ...request, weightKg: '30.50', completed: true, id: 'saved' };
  assert.equal(matchesSavedSet(saved, request), true);
  assert.equal(matchesSavedSet({ ...saved, weightKg: 40 }, request), false);
  assert.equal(matchesSavedSet({ ...saved, reps: 12 }, request), false);
  assert.equal(matchesSavedSet({ ...saved, completed: false }, request), false);
});
