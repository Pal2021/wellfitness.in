import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCountdown, secondsUntilReset } from './aiUsage.js';

test('countdown ticks to zero without negative values or a local-midnight assumption', () => {
  const reset = '2026-12-09T00:00:00Z';
  assert.equal(secondsUntilReset(reset, Date.parse('2026-12-08T18:29:59Z')), 19801);
  assert.equal(formatCountdown(19801), '05:30:01');
  assert.equal(formatCountdown(secondsUntilReset(reset, Date.parse('2026-12-08T23:59:59.500Z'))), '00:00:01');
  assert.equal(secondsUntilReset(reset, Date.parse(reset)), 0);
  assert.equal(secondsUntilReset(reset, Date.parse(reset) + 10000), 0);
  assert.equal(formatCountdown(-1), '00:00:00');
});

test('format handles days longer than 24 hours and invalid reset timestamps', () => {
  assert.equal(formatCountdown(25 * 3600), '25:00:00');
  assert.equal(secondsUntilReset('invalid', Date.now()), 0);
});
