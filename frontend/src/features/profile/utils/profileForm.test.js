import test from 'node:test';
import assert from 'node:assert/strict';
import { initialProfileValues, profileChanges } from './profileForm.js';

test('imperial edits send canonical metric values without mutating prior measurements', () => {
  const user = { bodyweightKg: 72.5, heightCm: 175, unitsWeight: 'LB', unitsHeight: 'IN' };
  const draft = { ...initialProfileValues(user), weight: '165', heightFeet: '5', heightInches: '9' };
  assert.deepEqual(profileChanges('weight', draft, user), { bodyweightKg: 74.84 });
  assert.deepEqual(profileChanges('height', draft, user), { heightCm: 175 });
  assert.equal(user.bodyweightKg, 72.5);
});
test('changing display units never sends converted profile or nutrition data', () => {
  const draft = { ...initialProfileValues({ bodyweightKg: 80 }), unitsWeight: 'LB', unitsHeight: 'IN' };
  assert.deepEqual(profileChanges('units', draft, {}), { unitsWeight: 'LB', unitsHeight: 'IN' });
  assert.deepEqual(profileChanges('goal', { goal: 'GET_STRONGER' }, {}), { goal: 'GET_STRONGER' });
});
test('profile validation rejects missing, nonfinite, fractional-day and ambiguous height values', () => {
  for (const weight of ['', 'NaN', 'Infinity', '19', '501'])
    assert.throws(() => profileChanges('weight', { weight }, { unitsWeight: 'KG' }));
  assert.throws(() => profileChanges('training', { experience: 'BEGINNER', daysPerWeek: '2.5' }, {}));
  assert.throws(() => profileChanges('height', { heightFeet: 5, heightInches: 12 }, { unitsHeight: 'IN' }));
  assert.throws(() => profileChanges('height', { heightFeet: '', heightInches: 0 }, { unitsHeight: 'IN' }));
});
test('identity edits trim values and match supported backend photo URL schemes', () => {
  assert.deepEqual(profileChanges('identity', { name: ' Alex ', profilePhotoUrl: ' https://example.invalid/photo.png ' }, {}),
    { name: 'Alex', profilePhotoUrl: 'https://example.invalid/photo.png' });
  assert.throws(() => profileChanges('identity', { name: 'Alex', profilePhotoUrl: 'javascript:alert(1)' }, {}));
  assert.throws(() => profileChanges('identity', { name: ' ', profilePhotoUrl: '' }, {}));
});
test('preferred-time clearing stays supported and unset measurements remain absent', () => {
  assert.deepEqual(profileChanges('reminder', { notificationTime: '' }, {}), { notificationTime: '' });
  assert.throws(() => profileChanges('reminder', { notificationTime: '24:30' }, {}));
  const draft = initialProfileValues({ unitsWeight: 'LB', unitsHeight: 'IN' });
  assert.equal(draft.weight, ''); assert.equal(draft.heightFeet, '');
});
