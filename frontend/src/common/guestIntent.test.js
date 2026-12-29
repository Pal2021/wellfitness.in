import test from 'node:test';
import assert from 'node:assert/strict';
import { finishAuthentication, saveGuestAction, takeGuestAction } from './guestIntent.js';

const storage = new Map();
globalThis.sessionStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
};

test('OAuth login resumes only the fixed linking route and preserves guest intent', () => {
  storage.clear();
  saveGuestAction('food');
  sessionStorage.setItem('wellfitness_oauth_resume', '1');
  let destination;
  finishAuthentication((path) => { destination = path; }, { onboardingComplete: false });
  assert.equal(destination, '/connect/chatgpt');
  assert.equal(sessionStorage.getItem('wellfitness_oauth_resume'), null);
  assert.equal(takeGuestAction().path, '/diet');
});

test('normal onboarding and guest navigation still work without linking', () => {
  storage.clear();
  let destination;
  finishAuthentication((path) => { destination = path; }, { onboardingComplete: false });
  assert.equal(destination, '/onboarding');
  saveGuestAction('workout');
  finishAuthentication((path) => { destination = path; }, { onboardingComplete: true });
  assert.equal(destination, '/workout/log');
});

test('OAuth resume storage cannot supply an external redirect', () => {
  storage.clear();
  sessionStorage.setItem('wellfitness_oauth_resume', 'https://evil.example');
  let destination;
  finishAuthentication((path) => { destination = path; }, { onboardingComplete: true });
  assert.equal(destination, '/dashboard');
});
