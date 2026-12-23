import test from 'node:test';
import assert from 'node:assert/strict';
import { groupHistoryByMonth, groupSessionSets, historyDuration } from './historyPresentation.js';

test('history months are chronological without mutating paginated records', () => {
  const sessions = [{ id: 'old', startTime: '2026-11-01T12:00:00' }, { id: 'new', startTime: '2026-12-23T12:00:00' }, { id: 'middle', startTime: '2026-12-01T12:00:00' }, { id: 'invalid', startTime: 'invalid' }];
  const groups = groupHistoryByMonth(sessions);
  assert.deepEqual(groups.map((group) => group.sessions.map((session) => session.id)), [['new', 'middle'], ['old'], ['invalid']]);
  assert.equal(sessions[0].id, 'old');
  assert.equal(groupHistoryByMonth([{ id: 'missing', startTime: null }])[0].key, 'unknown');
});
test('session groups preserve exercise identity, set values and completion flags', () => {
  const sets = [{ exerciseId: 'a', exerciseName: 'Press', setNumber: 1, weightKg: 0, completed: true }, { exerciseId: 'b', exerciseName: 'Press', setNumber: 1 }, { exerciseId: 'a', exerciseName: 'Press', setNumber: 2, completed: false }];
  const groups = groupSessionSets(sets);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].sets, [sets[0], sets[2]]);
  assert.equal(groups[0].sets[0].weightKg, 0);
  assert.equal(groups[0].sets[1].completed, false);
});
test('history duration retains minute rounding and handles absent timestamps', () => {
  assert.equal(historyDuration({ startTime: '2026-12-23T10:00:00', endTime: '2026-12-23T10:45:31' }), 46);
  assert.equal(historyDuration({ startTime: '2026-12-23T10:00:00', endTime: '2026-12-23T09:00:00' }), 0);
  assert.equal(historyDuration({ startTime: 'invalid', endTime: 'invalid' }), null);
  assert.equal(historyDuration({ startTime: '2026-12-23T10:00:00' }), null);
});
