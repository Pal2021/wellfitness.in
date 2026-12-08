import test from 'node:test';
import process from 'node:process';
import assert from 'node:assert/strict';
import { aiErrorMessage } from './aiError.js';

test('daily limit reset displays the same instant in India and US local time', () => {
  const error = { response: { data: { error: 'AI_DAILY_LIMIT', message: 'Daily allowance reached.',
    data: { resetAt: '2026-12-09T00:00:00Z' } } } };
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Kolkata';
    const india = aiErrorMessage(error);
    process.env.TZ = 'America/New_York';
    const us = aiErrorMessage(error);
    assert.notEqual(india, us);
    assert.match(india, /5:30/);
    assert.match(us, /7:00|19:00/);
    assert.match(india, /Daily allowance reached/);
    assert.match(us, /Daily allowance reached/);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('output limits and unrelated errors retain their server message', () => {
  assert.equal(aiErrorMessage({ response: { data: { error: 'AI_OUTPUT_LIMIT', message: 'Ask a shorter question.' } } }),
    'Ask a shorter question.');
  assert.equal(aiErrorMessage({}, 'Try again.'), 'Try again.');
  assert.equal(aiErrorMessage({ response: { data: { error: 'AI_DAILY_LIMIT', message: 'Daily limit.', data: { resetAt: 'invalid' } } } }),
    'Daily limit.');
});
